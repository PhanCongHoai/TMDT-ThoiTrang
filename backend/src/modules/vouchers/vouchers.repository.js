const { query, sql, poolPromise } = require('../../config/db');

const CUSTOMER_BASE = `
  FROM dbo.users u
  LEFT JOIN dbo.roles r ON r.id = u.role_id
  OUTER APPLY (
    SELECT COUNT_BIG(*) AS order_count,
           COALESCE(SUM(CASE WHEN o.status = 'COMPLETED' THEN o.total_amount ELSE 0 END), 0) AS total_spent,
           COUNT_BIG(CASE WHEN o.status = 'COMPLETED' THEN 1 END) AS completed_order_count
    FROM dbo.orders o
    WHERE o.user_id = u.id
  ) purchase_stats
  CROSS APPLY (SELECT CASE
    WHEN purchase_stats.total_spent >= 110000000 OR u.vip_tier_floor IN (N'VIP', N'PLATINUM') THEN N'VIP'
    WHEN purchase_stats.total_spent >= 80000000 OR u.vip_tier_floor IN (N'PLATINUM') THEN N'PLATINUM'
    WHEN purchase_stats.total_spent >= 50000000 OR u.vip_tier_floor IN (N'GOLD', N'PLATINUM', N'VIP') THEN N'GOLD'
    WHEN purchase_stats.total_spent >= 20000000 OR u.vip_tier_floor IN (N'SILVER', N'GOLD', N'PLATINUM', N'VIP') THEN N'SILVER'
    ELSE N'STANDARD'
  END AS vip_tier) membership
`;

const CUSTOMER_FIELDS = `
  SELECT u.id, u.full_name, u.email, u.phone, membership.vip_tier,
         purchase_stats.total_spent, purchase_stats.order_count, purchase_stats.completed_order_count,
         COALESCE(u.is_active, 1) AS is_active, u.created_at, r.role_name
`;

function cleanText(value, max = 500) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function jsonOrNull(value) {
  if (!value) return null;
  return JSON.stringify(value);
}

function rowNumber(value) {
  return value === null || value === undefined ? null : Number(value);
}

class VouchersRepository {
  static async listTemplates({ includeInactive = false, page = 1, limit = 50 } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    const statusClause = includeInactive ? '' : `WHERE vt.status = N'ACTIVE' AND vt.is_active = 1
      AND (vt.expiry_date IS NULL OR vt.expiry_date > SYSUTCDATETIME())`;
    const result = await query(`
      SELECT COUNT(*) AS total
      FROM dbo.voucher_templates vt
      ${statusClause};
      SELECT vt.id, vt.name, vt.description, vt.voucher_type, vt.discount_value,
             vt.min_order_amount, vt.max_discount_amount, vt.category_id,
             c.name AS category_name, vt.member_tier, vt.issuance_limit, vt.issued_count,
             CASE WHEN vt.issuance_limit IS NULL THEN NULL ELSE vt.issuance_limit - vt.issued_count END AS remaining_count,
             vt.valid_days, vt.expiry_date, vt.status, vt.is_active, vt.created_at, vt.updated_at
      FROM dbo.voucher_templates vt
      LEFT JOIN dbo.categories c ON c.id = vt.category_id
      ${statusClause}
      ORDER BY vt.created_at DESC, vt.id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `, { offset: (safePage - 1) * safeLimit, limit: safeLimit });
    const total = Number(result.recordsets[0]?.[0]?.total || 0);
    return { items: result.recordsets[1] || [], pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.max(1, Math.ceil(total / safeLimit)) } };
  }

  static async findTemplate(id, transaction = null, lock = false) {
    const request = transaction ? new sql.Request(transaction) : (await poolPromise).request();
    request.input('id', sql.Int, Number(id));
    const result = await request.query(`
      SELECT vt.*, c.name AS category_name
      FROM dbo.voucher_templates vt ${lock ? 'WITH (UPDLOCK, HOLDLOCK)' : ''}
      LEFT JOIN dbo.categories c ON c.id = vt.category_id
      WHERE vt.id = @id
    `);
    return result.recordset[0] || null;
  }

  static async createTemplate(data) {
    const result = await query(`
      INSERT INTO dbo.voucher_templates
        (name, description, voucher_type, discount_value, min_order_amount, max_discount_amount,
         category_id, member_tier, issuance_limit, valid_days, expiry_date, status, is_active, created_by)
      OUTPUT INSERTED.id
      VALUES (@name, @description, @voucherType, @discountValue, @minOrderAmount, @maxDiscountAmount,
              @categoryId, @memberTier, @issuanceLimit, @validDays, @expiryDate, N'ACTIVE', 1, @createdBy)
    `, {
      name: cleanText(data.name, 150),
      description: cleanText(data.description, 1000) || null,
      voucherType: data.voucherType,
      discountValue: Number(data.discountValue || 0),
      minOrderAmount: Number(data.minOrderAmount || 0),
      maxDiscountAmount: data.maxDiscountAmount === null || data.maxDiscountAmount === undefined || data.maxDiscountAmount === '' ? null : Number(data.maxDiscountAmount),
      categoryId: data.categoryId ? Number(data.categoryId) : null,
      memberTier: cleanText(data.memberTier, 30) || null,
      issuanceLimit: data.issuanceLimit === null || data.issuanceLimit === undefined || data.issuanceLimit === '' ? null : Number(data.issuanceLimit),
      validDays: data.validDays === null || data.validDays === undefined || data.validDays === '' ? null : Number(data.validDays),
      expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
      createdBy: Number(data.createdBy)
    });
    return this.findTemplate(result.recordset[0].id);
  }

  static async updateTemplateStatus(id, status) {
    await query(`
      UPDATE dbo.voucher_templates
      SET status = @status, is_active = CASE WHEN @status = N'ACTIVE' THEN 1 ELSE 0 END, updated_at = SYSUTCDATETIME()
      WHERE id = @id
    `, { id: Number(id), status });
    return this.findTemplate(id);
  }

  static buildCustomerFilters(filters = {}, params, { userIds = null, includeInactive = false } = {}) {
    const conditions = ["COALESCE(r.role_name, N'CUSTOMER') = N'CUSTOMER'"];
    if (!includeInactive) conditions.push('COALESCE(u.is_active, 1) = 1');
    if (filters.status === 'LOCKED') conditions.push('COALESCE(u.is_active, 1) = 0');
    if (filters.status === 'ACTIVE') conditions.push('COALESCE(u.is_active, 1) = 1');
    if (filters.search) {
      conditions.push('(u.full_name LIKE @search OR u.email LIKE @search OR u.phone LIKE @search)');
      params.search = `%${cleanText(filters.search, 150)}%`;
    }
    if (filters.memberTier) {
      conditions.push('membership.vip_tier = @memberTier');
      params.memberTier = cleanText(filters.memberTier, 30).toUpperCase();
    }
    if (filters.minTotalSpent !== undefined && filters.minTotalSpent !== '') {
      conditions.push('purchase_stats.total_spent >= @minTotalSpent');
      params.minTotalSpent = Number(filters.minTotalSpent) || 0;
    }
    if (filters.minOrderCount !== undefined && filters.minOrderCount !== '') {
      conditions.push('purchase_stats.completed_order_count >= @minOrderCount');
      params.minOrderCount = Number(filters.minOrderCount) || 0;
    }
    if (filters.registeredFrom) {
      conditions.push('u.created_at >= @registeredFrom');
      params.registeredFrom = new Date(filters.registeredFrom);
    }
    if (filters.registeredTo) {
      conditions.push('u.created_at < DATEADD(day, 1, @registeredTo)');
      params.registeredTo = new Date(filters.registeredTo);
    }

    const segments = [];
    const segment = String(filters.segment || '').toUpperCase();
    if (segment === 'NEW') segments.push('u.created_at >= DATEADD(day, -30, SYSUTCDATETIME())');
    if (segment === 'OLD') segments.push('u.created_at < DATEADD(day, -30, SYSUTCDATETIME())');
    if (segment === 'VIP') segments.push("membership.vip_tier IN (N'GOLD', N'PLATINUM', N'VIP')");
    if (segment === 'NO_PURCHASE') segments.push('purchase_stats.completed_order_count = 0');
    if (segment === 'COMPLETED_ORDER') segments.push('purchase_stats.completed_order_count > 0');
    if (Array.isArray(filters.segments)) {
      for (const raw of filters.segments.map(item => String(item).toUpperCase())) {
        if (raw === 'NEW') segments.push('u.created_at >= DATEADD(day, -30, SYSUTCDATETIME())');
        if (raw === 'OLD') segments.push('u.created_at < DATEADD(day, -30, SYSUTCDATETIME())');
        if (raw === 'VIP') segments.push("membership.vip_tier IN (N'GOLD', N'PLATINUM', N'VIP')");
        if (raw === 'NO_PURCHASE') segments.push('purchase_stats.completed_order_count = 0');
        if (raw === 'COMPLETED_ORDER') segments.push('purchase_stats.completed_order_count > 0');
      }
    }
    if (segments.length) conditions.push(`(${segments.join(String(filters.filterLogic).toUpperCase() === 'OR' ? ' OR ' : ' AND ')})`);
    if (Array.isArray(userIds) && userIds.length) {
      params.userIdsJson = JSON.stringify(userIds.map(Number).filter(id => Number.isInteger(id) && id > 0));
      conditions.push('u.id IN (SELECT TRY_CONVERT(INT, [value]) FROM OPENJSON(@userIdsJson) WHERE TRY_CONVERT(INT, [value]) > 0)');
    }
    return conditions;
  }

  static async findCustomers({ filters = {}, userIds = null, page = 1, limit = 20, includeInactive = false, all = false } = {}) {
    const params = {};
    const conditions = this.buildCustomerFilters(filters, params, { userIds, includeInactive });
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    if (all) {
      const result = await query(`${CUSTOMER_FIELDS} ${CUSTOMER_BASE} ${where} ORDER BY u.id ASC`, params);
      return result.recordset;
    }
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const result = await query(`
      SELECT COUNT(*) AS total ${CUSTOMER_BASE} ${where};
      ${CUSTOMER_FIELDS} ${CUSTOMER_BASE} ${where}
      ORDER BY u.id ASC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `, { ...params, offset: (safePage - 1) * safeLimit, limit: safeLimit });
    const total = Number(result.recordsets[0]?.[0]?.total || 0);
    return { items: result.recordsets[1] || [], pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.max(1, Math.ceil(total / safeLimit)) } };
  }

  static async findDuplicateUsers({ templateId, campaignId, userIds }) {
    if (!userIds?.length) return new Set();
    const result = await query(`
      SELECT DISTINCT user_id
      FROM dbo.customer_vouchers
      WHERE template_id = @templateId
        AND user_id IN (SELECT TRY_CONVERT(INT, [value]) FROM OPENJSON(@userIdsJson))
        AND status IN (N'AVAILABLE', N'RESERVED')
        AND ((@campaignId IS NULL AND campaign_id IS NULL) OR (@campaignId IS NOT NULL AND campaign_id = @campaignId))
    `, { templateId: Number(templateId), campaignId: campaignId ? Number(campaignId) : null, userIdsJson: JSON.stringify(userIds) });
    return new Set(result.recordset.map(row => Number(row.user_id)));
  }

  static async findCampaignClaimedUsers({ campaignId, userIds }) {
    if (!userIds?.length) return new Set();
    const result = await query(`
      SELECT DISTINCT user_id
      FROM dbo.customer_vouchers
      WHERE campaign_id = @campaignId
        AND user_id IN (SELECT TRY_CONVERT(INT, [value]) FROM OPENJSON(@userIdsJson))
    `, { campaignId: Number(campaignId), userIdsJson: JSON.stringify(userIds) });
    return new Set(result.recordset.map(row => Number(row.user_id)));
  }

  static async createBatch({ batchCode, campaignId, templateId, sourceType, idempotencyKey, createdBy, reason, internalNote, notificationTitle, notificationContent, perCustomer, allowRepeat, startsAt, expiresAt, userIds }) {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const existing = await new sql.Request(transaction)
        .input('idempotencyKey', sql.NVarChar(100), idempotencyKey)
        .query('SELECT TOP 1 * FROM dbo.voucher_issuance_batches WITH (UPDLOCK, HOLDLOCK) WHERE idempotency_key = @idempotencyKey');
      if (existing.recordset[0]) {
        await transaction.rollback();
        return existing.recordset[0];
      }
      const insert = await new sql.Request(transaction)
        .input('batchCode', sql.NVarChar(64), batchCode)
        .input('campaignId', sql.Int, campaignId ? Number(campaignId) : null)
        .input('templateId', sql.Int, Number(templateId))
        .input('sourceType', sql.NVarChar(20), sourceType)
        .input('idempotencyKey', sql.NVarChar(100), idempotencyKey)
        .input('createdBy', sql.Int, Number(createdBy))
        .input('reason', sql.NVarChar(500), reason || null)
        .input('internalNote', sql.NVarChar(1000), internalNote || null)
        .input('notificationTitle', sql.NVarChar(200), notificationTitle || null)
        .input('notificationContent', sql.NVarChar(1000), notificationContent || null)
        .input('perCustomer', sql.Int, Number(perCustomer))
        .input('allowRepeat', sql.Bit, allowRepeat ? 1 : 0)
        .input('startsAt', sql.DateTime2, startsAt)
        .input('expiresAt', sql.DateTime2, expiresAt)
        .input('requestedCount', sql.Int, userIds.length)
        .query(`
          INSERT INTO dbo.voucher_issuance_batches
            (batch_code, campaign_id, template_id, source_type, idempotency_key, created_by, reason, internal_note,
             notification_title, notification_content, per_customer, allow_repeat, starts_at, expires_at, requested_count, eligible_count)
          OUTPUT INSERTED.*
          VALUES (@batchCode, @campaignId, @templateId, @sourceType, @idempotencyKey, @createdBy, @reason, @internalNote,
                  @notificationTitle, @notificationContent, @perCustomer, @allowRepeat, @startsAt, @expiresAt, @requestedCount, @requestedCount)
        `);
      const batch = insert.recordset[0];
      await new sql.Request(transaction)
        .input('batchId', sql.BigInt, batch.id)
        .input('usersJson', sql.NVarChar(sql.MAX), JSON.stringify(userIds.map(Number)))
        .query(`
          INSERT INTO dbo.voucher_issuance_recipients (batch_id, user_id)
          SELECT @batchId, TRY_CONVERT(INT, [value])
          FROM OPENJSON(@usersJson)
          WHERE TRY_CONVERT(INT, [value]) IS NOT NULL;
        `);
      await transaction.commit();
      return batch;
    } catch (error) {
      try { await transaction.rollback(); } catch { /* Preserve original error. */ }
      if (error.number === 2601 || error.number === 2627) {
        const existing = await query('SELECT TOP 1 * FROM dbo.voucher_issuance_batches WHERE idempotency_key = @idempotencyKey', { idempotencyKey });
        if (existing.recordset[0]) return existing.recordset[0];
      }
      throw error;
    }
  }

  static async getBatch(batchId) {
    const result = await query(`
      SELECT b.*, t.name AS template_name, c.name AS campaign_name,
             u.full_name AS created_by_name,
             (SELECT COUNT(*) FROM dbo.voucher_issuance_recipients r WHERE r.batch_id = b.id AND r.status = N'ISSUED') AS actual_issued_count
      FROM dbo.voucher_issuance_batches b
      JOIN dbo.voucher_templates t ON t.id = b.template_id
      LEFT JOIN dbo.voucher_campaigns c ON c.id = b.campaign_id
      LEFT JOIN dbo.users u ON u.id = b.created_by
      WHERE b.id = @id
    `, { id: Number(batchId) });
    return result.recordset[0] || null;
  }

  static async findBatchByIdempotency(idempotencyKey) {
    const result = await query('SELECT TOP 1 * FROM dbo.voucher_issuance_batches WHERE idempotency_key = @idempotencyKey', { idempotencyKey });
    return result.recordset[0] || null;
  }

  static async processBatchChunk(batchId, limit = 250) {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    const issuedVoucherIds = [];
    try {
      const batchResult = await new sql.Request(transaction)
        .input('batchId', sql.BigInt, Number(batchId))
        .query('SELECT TOP 1 * FROM dbo.voucher_issuance_batches WITH (UPDLOCK, HOLDLOCK) WHERE id = @batchId');
      const batch = batchResult.recordset[0];
      if (!batch) throw Object.assign(new Error('Không tìm thấy lô phát voucher.'), { statusCode: 404 });
      if (['COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED'].includes(batch.status)) {
        await transaction.rollback();
        return { batch, processed: 0, issuedVoucherIds: [] };
      }
      await new sql.Request(transaction).input('batchId', sql.BigInt, Number(batchId)).query("UPDATE dbo.voucher_issuance_batches SET status = N'PROCESSING' WHERE id = @batchId");
      const templateResult = await new sql.Request(transaction)
        .input('templateId', sql.Int, Number(batch.template_id))
        .query('SELECT TOP 1 * FROM dbo.voucher_templates WITH (UPDLOCK, HOLDLOCK) WHERE id = @templateId');
      const template = templateResult.recordset[0];
      if (!template || template.status !== 'ACTIVE' || !template.is_active || (template.expiry_date && new Date(template.expiry_date) <= new Date())) {
        throw Object.assign(new Error('Mẫu voucher không còn hoạt động hoặc đã hết hạn.'), { statusCode: 409 });
      }
      const recipients = await new sql.Request(transaction)
        .input('batchId', sql.BigInt, Number(batchId))
        .input('limit', sql.Int, Math.min(500, Math.max(1, Number(limit) || 250)))
        .query(`
          SELECT TOP (@limit) r.id, r.user_id, u.full_name, u.email, COALESCE(u.is_active, 1) AS is_active
          FROM dbo.voucher_issuance_recipients r WITH (UPDLOCK, READPAST, ROWLOCK)
          JOIN dbo.users u ON u.id = r.user_id
          WHERE r.batch_id = @batchId AND r.status = N'PENDING'
          ORDER BY r.id ASC
        `);
      let processed = 0;
      let issuedCustomers = 0;
      let failedCustomers = 0;
      let remaining = template.issuance_limit === null ? Number.MAX_SAFE_INTEGER : Math.max(0, Number(template.issuance_limit) - Number(template.issued_count || 0));
      for (const recipient of recipients.recordset) {
        processed += 1;
        if (!recipient.is_active) {
          await this.markRecipient(transaction, recipient.id, 'SKIPPED', null, 'Tài khoản khách hàng đã bị khóa.');
          failedCustomers += 1;
          continue;
        }
        if (!batch.allow_repeat) {
          const duplicate = await new sql.Request(transaction)
            .input('userId', sql.Int, Number(recipient.user_id))
            .input('templateId', sql.Int, Number(batch.template_id))
            .input('campaignId', sql.Int, batch.campaign_id ? Number(batch.campaign_id) : null)
            .query(`
              SELECT TOP 1 id FROM dbo.customer_vouchers WITH (UPDLOCK, HOLDLOCK)
              WHERE user_id = @userId AND template_id = @templateId
                AND status IN (N'AVAILABLE', N'RESERVED')
                AND ((@campaignId IS NULL AND campaign_id IS NULL) OR (@campaignId IS NOT NULL AND campaign_id = @campaignId))
            `);
          if (duplicate.recordset[0]) {
            await this.markRecipient(transaction, recipient.id, 'SKIPPED', null, 'Khách hàng đã có voucher tương tự chưa sử dụng.');
            failedCustomers += 1;
            continue;
          }
        }
        if (remaining < Number(batch.per_customer || 1)) {
          await this.markRecipient(transaction, recipient.id, 'FAILED', null, 'Mẫu voucher đã hết số lượng phát hành.');
          failedCustomers += 1;
          continue;
        }
        let firstVoucherId = null;
        for (let index = 0; index < Number(batch.per_customer || 1); index += 1) {
          const voucherResult = await new sql.Request(transaction)
            .input('userId', sql.Int, Number(recipient.user_id))
            .input('templateId', sql.Int, Number(batch.template_id))
            .input('campaignId', sql.Int, batch.campaign_id ? Number(batch.campaign_id) : null)
            .input('batchId', sql.BigInt, Number(batch.id))
            .input('startsAt', sql.DateTime2, batch.starts_at)
            .input('expiresAt', sql.DateTime2, batch.expires_at)
            .input('sourceType', sql.NVarChar(20), batch.source_type)
            .input('issuedBy', sql.Int, Number(batch.created_by))
            .input('reason', sql.NVarChar(500), batch.reason || null)
            .input('internalNote', sql.NVarChar(1000), batch.internal_note || null)
            .query(`
              INSERT INTO dbo.customer_vouchers
                (user_id, template_id, campaign_id, batch_id, starts_at, expires_at, source_type, issued_by, reason, internal_note)
              OUTPUT INSERTED.id
              VALUES (@userId, @templateId, @campaignId, @batchId, @startsAt, @expiresAt, @sourceType, @issuedBy, @reason, @internalNote)
            `);
          const voucherId = Number(voucherResult.recordset[0].id);
          if (!firstVoucherId) firstVoucherId = voucherId;
          issuedVoucherIds.push({ id: voucherId, userId: Number(recipient.user_id), email: recipient.email, fullName: recipient.full_name });
          await new sql.Request(transaction)
            .input('voucherId', sql.BigInt, voucherId)
            .input('userId', sql.Int, Number(recipient.user_id))
            .input('title', sql.NVarChar(200), batch.notification_title || 'Bạn vừa nhận được voucher AURALIÈ')
            .input('content', sql.NVarChar(1000), batch.notification_content || `Chúc mừng! Voucher của bạn đã được thêm vào Ví ưu đãi và có hiệu lực đến ${new Date(batch.expires_at).toLocaleDateString('vi-VN')}.`)
            .query(`
              INSERT INTO dbo.voucher_notifications (user_id, customer_voucher_id, title, content)
              VALUES (@userId, @voucherId, @title, @content)
            `);
          await new sql.Request(transaction)
            .input('voucherId', sql.BigInt, voucherId)
            .input('batchId', sql.BigInt, Number(batch.id))
            .input('campaignId', sql.Int, batch.campaign_id ? Number(batch.campaign_id) : null)
            .input('actorId', sql.Int, Number(batch.created_by))
            .input('actorName', sql.NVarChar(120), 'Admin')
            .input('toStatus', sql.NVarChar(20), 'AVAILABLE')
            .input('reason', sql.NVarChar(500), batch.reason || 'Phát voucher')
            .query(`
              INSERT INTO dbo.voucher_audit_logs
                (customer_voucher_id, batch_id, campaign_id, action, to_status, actor_id, actor_name, reason)
              VALUES (@voucherId, @batchId, @campaignId, N'ISSUED', @toStatus, @actorId, @actorName, @reason)
            `);
          await new sql.Request(transaction)
            .input('voucherId', sql.BigInt, voucherId)
            .input('userId', sql.Int, Number(recipient.user_id))
            .input('email', sql.NVarChar(150), recipient.email)
            .query(`
              INSERT INTO dbo.voucher_email_deliveries (customer_voucher_id, user_id, email, status)
              VALUES (@voucherId, @userId, @email, N'NOT_CONFIGURED')
            `);
          remaining -= 1;
        }
        await this.markRecipient(transaction, recipient.id, 'ISSUED', firstVoucherId, null);
        issuedCustomers += 1;
      }
      if (issuedCustomers) {
        await new sql.Request(transaction)
          .input('templateId', sql.Int, Number(batch.template_id))
          .input('issued', sql.Int, issuedCustomers * Number(batch.per_customer || 1))
          .query('UPDATE dbo.voucher_templates SET issued_count = issued_count + @issued, updated_at = SYSUTCDATETIME() WHERE id = @templateId');
      }
      const countResult = await new sql.Request(transaction)
        .input('batchId', sql.BigInt, Number(batch.id))
        .query(`
          SELECT
            SUM(CASE WHEN status = N'PENDING' THEN 1 ELSE 0 END) AS pending_count,
            SUM(CASE WHEN status = N'ISSUED' THEN 1 ELSE 0 END) AS success_count,
            SUM(CASE WHEN status IN (N'FAILED', N'SKIPPED') THEN 1 ELSE 0 END) AS failure_count
          FROM dbo.voucher_issuance_recipients WHERE batch_id = @batchId
        `);
      const counts = countResult.recordset[0] || {};
      const pending = Number(counts.pending_count || 0);
      const success = Number(counts.success_count || 0);
      const failures = Number(counts.failure_count || 0);
      const finalStatus = pending > 0 ? 'PROCESSING' : success > 0 && failures > 0 ? 'PARTIAL' : success > 0 ? 'COMPLETED' : 'FAILED';
      await new sql.Request(transaction)
        .input('batchId', sql.BigInt, Number(batch.id))
        .input('status', sql.NVarChar(20), finalStatus)
        .input('success', sql.Int, success)
        .input('failure', sql.Int, failures)
        .query(`UPDATE dbo.voucher_issuance_batches SET status = @status, success_count = @success, failure_count = @failure, processed_at = CASE WHEN @status IN (N'COMPLETED', N'PARTIAL', N'FAILED') THEN SYSUTCDATETIME() ELSE processed_at END WHERE id = @batchId`);
      if (batch.campaign_id && pending === 0) {
        await new sql.Request(transaction)
          .input('campaignId', sql.Int, Number(batch.campaign_id))
          .input('success', sql.Int, success)
          .input('failure', sql.Int, failures)
          .query(`UPDATE dbo.voucher_campaigns SET issued_count = issued_count + @success, failed_count = failed_count + @failure, status = CASE WHEN status IN (N'ACTIVE', N'SCHEDULED') THEN N'COMPLETED' ELSE status END, updated_at = SYSUTCDATETIME() WHERE id = @campaignId`);
      }
      await transaction.commit();
      return { batch: await this.getBatch(batchId), processed, issuedVoucherIds };
    } catch (error) {
      try { await transaction.rollback(); } catch { /* Preserve original error. */ }
      throw error;
    }
  }

  static async markRecipient(transaction, recipientId, status, voucherId, failureReason) {
    return new sql.Request(transaction)
      .input('recipientId', sql.BigInt, Number(recipientId))
      .input('status', sql.NVarChar(20), status)
      .input('voucherId', sql.BigInt, voucherId ? Number(voucherId) : null)
      .input('failureReason', sql.NVarChar(500), failureReason || null)
      .query(`UPDATE dbo.voucher_issuance_recipients SET status = @status, customer_voucher_id = @voucherId, failure_reason = @failureReason, issued_at = CASE WHEN @status = N'ISSUED' THEN SYSUTCDATETIME() ELSE issued_at END WHERE id = @recipientId`);
  }

  static async findWallet(userId, { status = '', page = 1, limit = 20 } = {}) {
    await query(`
      UPDATE dbo.customer_vouchers
      SET status = N'EXPIRED'
      WHERE user_id = @userId AND status = N'AVAILABLE' AND expires_at <= SYSUTCDATETIME()
    `, { userId: Number(userId) });
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    // Voucher của mẫu đã khóa/ngừng hoạt động không được xuất hiện ở phía khách hàng.
    // Bản ghi vẫn giữ nguyên để admin tra cứu lịch sử phát và đối soát.
    const conditions = ['cv.user_id = @userId', 'vt.status = N\'ACTIVE\'', 'vt.is_active = 1'];
    const params = { userId: Number(userId), offset: (safePage - 1) * safeLimit, limit: safeLimit };
    if (status && ['AVAILABLE', 'RESERVED', 'USED', 'EXPIRED', 'REVOKED'].includes(String(status).toUpperCase())) {
      conditions.push('cv.status = @walletStatus');
      params.walletStatus = String(status).toUpperCase();
    }
    const where = conditions.join(' AND ');
    const result = await query(`
      SELECT COUNT(*) AS total
      FROM dbo.customer_vouchers cv
      JOIN dbo.voucher_templates vt ON vt.id = cv.template_id
      WHERE ${where};
      SELECT cv.id, cv.status, cv.received_at, cv.starts_at, cv.expires_at, cv.source_type,
             cv.reason, cv.used_at, cv.revoked_at, cv.revoke_reason,
             vt.name, vt.description, vt.voucher_type, vt.discount_value, vt.min_order_amount,
             vt.max_discount_amount, vt.category_id, c.name AS category_name, vt.member_tier,
             vt.is_active AS template_is_active,
             cam.name AS campaign_name
      FROM dbo.customer_vouchers cv
      JOIN dbo.voucher_templates vt ON vt.id = cv.template_id
      LEFT JOIN dbo.categories c ON c.id = vt.category_id
      LEFT JOIN dbo.voucher_campaigns cam ON cam.id = cv.campaign_id
      WHERE ${where}
      ORDER BY CASE cv.status WHEN N'AVAILABLE' THEN 0 WHEN N'RESERVED' THEN 1 ELSE 2 END, cv.expires_at ASC, cv.id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `, params);
    const total = Number(result.recordsets[0]?.[0]?.total || 0);
    return { items: result.recordsets[1] || [], pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.max(1, Math.ceil(total / safeLimit)) } };
  }

  static async findWalletVoucher(userId, voucherId, transaction = null, lock = false) {
    const request = transaction ? new sql.Request(transaction) : (await poolPromise).request();
    request.input('userId', sql.Int, Number(userId));
    request.input('voucherId', sql.BigInt, Number(voucherId));
    const result = await request.query(`
      SELECT cv.*, vt.name, vt.description, vt.voucher_type, vt.discount_value, vt.min_order_amount,
             vt.max_discount_amount, vt.category_id, vt.member_tier, vt.status AS template_status,
             vt.is_active AS template_is_active,
             membership.vip_tier AS customer_vip_tier
      FROM dbo.customer_vouchers cv ${lock ? 'WITH (UPDLOCK, HOLDLOCK)' : ''}
      JOIN dbo.voucher_templates vt ON vt.id = cv.template_id
      JOIN dbo.users u ON u.id = cv.user_id
      OUTER APPLY (
        SELECT COALESCE(SUM(CASE WHEN o.status = 'COMPLETED' THEN o.total_amount ELSE 0 END), 0) AS total_spent
        FROM dbo.orders o WHERE o.user_id = u.id
      ) spent
      CROSS APPLY (SELECT CASE
        WHEN spent.total_spent >= 110000000 OR u.vip_tier_floor IN (N'VIP', N'PLATINUM') THEN N'VIP'
        WHEN spent.total_spent >= 80000000 OR u.vip_tier_floor IN (N'PLATINUM') THEN N'PLATINUM'
        WHEN spent.total_spent >= 50000000 OR u.vip_tier_floor IN (N'GOLD', N'PLATINUM', N'VIP') THEN N'GOLD'
        WHEN spent.total_spent >= 20000000 OR u.vip_tier_floor IN (N'SILVER', N'GOLD', N'PLATINUM', N'VIP') THEN N'SILVER'
        ELSE N'STANDARD' END AS vip_tier) membership
      WHERE cv.id = @voucherId AND cv.user_id = @userId
    `);
    return result.recordset[0] || null;
  }

  static async reserveForCheckout(transaction, { voucherId, userId, orderCode }) {
    if (!voucherId) return null;
    const result = await new sql.Request(transaction)
      .input('voucherId', sql.BigInt, Number(voucherId))
      .input('userId', sql.Int, Number(userId))
      .input('orderCode', sql.NVarChar(50), orderCode)
      .query(`
        UPDATE cv WITH (UPDLOCK, ROWLOCK)
        SET status = N'RESERVED', reserved_order_code = @orderCode,
            reserved_until = DATEADD(minute, 15, SYSUTCDATETIME())
        OUTPUT INSERTED.id, INSERTED.status
        FROM dbo.customer_vouchers cv
        JOIN dbo.voucher_templates vt ON vt.id = cv.template_id
        WHERE cv.id = @voucherId AND cv.user_id = @userId
          AND (cv.status = N'AVAILABLE' OR (cv.status = N'RESERVED' AND cv.reserved_order_code = @orderCode))
          AND cv.starts_at <= SYSUTCDATETIME() AND cv.expires_at > SYSUTCDATETIME()
          AND vt.status = N'ACTIVE' AND vt.is_active = 1
      `);
    if (!result.recordset[0]) throw Object.assign(new Error('Voucher không còn khả dụng hoặc không thuộc tài khoản này.'), { statusCode: 409 });
    return result.recordset[0];
  }

  static async consumeForOrder(transaction, { voucherId, userId, orderId, orderCode }) {
    if (!voucherId) return;
    const result = await new sql.Request(transaction)
      .input('voucherId', sql.BigInt, Number(voucherId))
      .input('userId', sql.Int, Number(userId))
      .input('orderId', sql.Int, Number(orderId))
      .input('orderCode', sql.NVarChar(50), orderCode)
      .query(`
        UPDATE dbo.customer_vouchers
        SET status = N'USED', used_order_id = @orderId, used_at = SYSUTCDATETIME(), reserved_until = NULL
        WHERE id = @voucherId AND user_id = @userId
          AND status = N'RESERVED' AND reserved_order_code = @orderCode
      `);
    if (!result.rowsAffected[0]) throw Object.assign(new Error('Không thể xác nhận việc sử dụng voucher cho đơn hàng.'), { statusCode: 409 });
    await new sql.Request(transaction)
      .input('voucherId', sql.BigInt, Number(voucherId))
      .input('orderId', sql.Int, Number(orderId))
      .query(`
        INSERT INTO dbo.voucher_audit_logs (customer_voucher_id, action, from_status, to_status, reason, metadata_json)
        VALUES (@voucherId, N'USED', N'RESERVED', N'USED', N'Gắn vào đơn hàng', CONCAT(N'{"orderId":', @orderId, N'}'))
      `);
  }

  static async releaseReservation(transaction, { voucherId, orderCode }) {
    if (!voucherId) return;
    await new sql.Request(transaction)
      .input('voucherId', sql.BigInt, Number(voucherId))
      .input('orderCode', sql.NVarChar(50), orderCode)
      .query(`
        UPDATE dbo.customer_vouchers
        SET status = N'AVAILABLE', reserved_order_code = NULL, reserved_until = NULL
        WHERE id = @voucherId AND status = N'RESERVED' AND reserved_order_code = @orderCode
      `);
  }

  static async revoke(voucherId, actor) {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const rowResult = await new sql.Request(transaction)
        .input('voucherId', sql.BigInt, Number(voucherId))
        .query('SELECT TOP 1 * FROM dbo.customer_vouchers WITH (UPDLOCK, HOLDLOCK) WHERE id = @voucherId');
      const voucher = rowResult.recordset[0];
      if (!voucher) throw Object.assign(new Error('Không tìm thấy voucher khách hàng.'), { statusCode: 404 });
      if (voucher.status !== 'AVAILABLE') throw Object.assign(new Error('Chỉ được thu hồi voucher chưa sử dụng và chưa giữ cho đơn hàng.'), { statusCode: 409 });
      const result = await new sql.Request(transaction)
        .input('voucherId', sql.BigInt, Number(voucherId))
        .input('actorId', sql.Int, Number(actor.id))
        .input('actorName', sql.NVarChar(120), actor.fullName || actor.email || `Admin #${actor.id}`)
        .input('reason', sql.NVarChar(500), cleanText(actor.reason, 500) || 'Admin thu hồi voucher')
        .query(`
          UPDATE dbo.customer_vouchers
          SET status = N'REVOKED', revoked_by = @actorId, revoked_at = SYSUTCDATETIME(), revoke_reason = @reason
          OUTPUT INSERTED.*
          WHERE id = @voucherId AND status = N'AVAILABLE'
        `);
      if (!result.recordset[0]) throw Object.assign(new Error('Voucher vừa được xử lý bởi yêu cầu khác.'), { statusCode: 409 });
      await new sql.Request(transaction)
        .input('voucherId', sql.BigInt, Number(voucherId))
        .input('userId', sql.Int, Number(voucher.user_id))
        .input('title', sql.NVarChar(200), 'Voucher đã được thu hồi')
        .input('content', sql.NVarChar(1000), 'Một voucher trong Ví ưu đãi của bạn đã được thu hồi bởi AURALIÈ.')
        .query('INSERT INTO dbo.voucher_notifications (user_id, customer_voucher_id, notification_type, title, content) VALUES (@userId, @voucherId, N\'VOUCHER_REVOKED\', @title, @content)');
      await new sql.Request(transaction)
        .input('voucherId', sql.BigInt, Number(voucherId))
        .input('actorId', sql.Int, Number(actor.id))
        .input('actorName', sql.NVarChar(120), actor.fullName || actor.email || `Admin #${actor.id}`)
        .input('reason', sql.NVarChar(500), cleanText(actor.reason, 500) || 'Admin thu hồi voucher')
        .query(`INSERT INTO dbo.voucher_audit_logs (customer_voucher_id, action, from_status, to_status, actor_id, actor_name, reason) VALUES (@voucherId, N'REVOKED', N'AVAILABLE', N'REVOKED', @actorId, @actorName, @reason)`);
      await transaction.commit();
      return result.recordset[0];
    } catch (error) {
      try { await transaction.rollback(); } catch { /* Preserve original error. */ }
      throw error;
    }
  }

  static async listNotifications(userId, { unreadOnly = false, page = 1, limit = 20 } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const unread = unreadOnly ? ' AND vn.is_read = 0' : '';
    const visibleVoucher = `
      vn.user_id = @userId
      AND (
        vn.customer_voucher_id IS NULL
        OR (vt.status = N'ACTIVE' AND vt.is_active = 1)
      )`;
    const result = await query(`
      SELECT COUNT(*) AS total
      FROM dbo.voucher_notifications vn
      LEFT JOIN dbo.customer_vouchers cv ON cv.id = vn.customer_voucher_id
      LEFT JOIN dbo.voucher_templates vt ON vt.id = cv.template_id
      WHERE ${visibleVoucher}${unread};
      SELECT vn.id, vn.customer_voucher_id, vn.notification_type, vn.title, vn.content, vn.is_read, vn.read_at, vn.created_at
      FROM dbo.voucher_notifications vn
      LEFT JOIN dbo.customer_vouchers cv ON cv.id = vn.customer_voucher_id
      LEFT JOIN dbo.voucher_templates vt ON vt.id = cv.template_id
      WHERE ${visibleVoucher}${unread}
      ORDER BY vn.created_at DESC, vn.id DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, { userId: Number(userId), offset: (safePage - 1) * safeLimit, limit: safeLimit });
    const total = Number(result.recordsets[0]?.[0]?.total || 0);
    return { items: result.recordsets[1] || [], pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.max(1, Math.ceil(total / safeLimit)) } };
  }

  static async markNotificationRead(userId, notificationId) {
    const result = await query(`UPDATE dbo.voucher_notifications SET is_read = 1, read_at = SYSUTCDATETIME() WHERE id = @notificationId AND user_id = @userId`, { notificationId: Number(notificationId), userId: Number(userId) });
    return result.rowsAffected[0] > 0;
  }

  static async getHistory({ page = 1, limit = 20, search = '', status = '', campaignId = '', templateId = '', from = '', to = '' } = {}) {
    const conditions = [];
    const params = {};
    if (search) { conditions.push('(u.full_name LIKE @search OR u.email LIKE @search OR b.batch_code LIKE @search OR c.name LIKE @search OR t.name LIKE @search)'); params.search = `%${cleanText(search, 150)}%`; }
    if (status) { conditions.push('r.status = @status'); params.status = cleanText(status, 20).toUpperCase(); }
    if (campaignId) { conditions.push('b.campaign_id = @campaignId'); params.campaignId = Number(campaignId); }
    if (templateId) { conditions.push('b.template_id = @templateId'); params.templateId = Number(templateId); }
    if (from) { conditions.push('COALESCE(cv.received_at, r.created_at) >= @from'); params.from = new Date(from); }
    if (to) { conditions.push('COALESCE(cv.received_at, r.created_at) < DATEADD(day, 1, @to)'); params.to = new Date(to); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const base = `FROM dbo.voucher_issuance_recipients r JOIN dbo.voucher_issuance_batches b ON b.id = r.batch_id JOIN dbo.voucher_templates t ON t.id = b.template_id LEFT JOIN dbo.voucher_campaigns c ON c.id = b.campaign_id JOIN dbo.users u ON u.id = r.user_id LEFT JOIN dbo.customer_vouchers cv ON cv.id = r.customer_voucher_id ${where}`;
    const result = await query(`
      SELECT COUNT(*) AS total ${base};
      SELECT r.id, r.status, r.failure_reason, r.issued_at, b.batch_code, b.source_type,
             b.reason, b.created_at AS batch_created_at, t.name AS template_name,
             c.name AS campaign_name, u.id AS user_id, u.full_name, u.email,
             cv.id AS customer_voucher_id, cv.status AS voucher_status, cv.expires_at
      ${base}
      ORDER BY COALESCE(cv.received_at, r.created_at) DESC, r.id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, { ...params, offset: (safePage - 1) * safeLimit, limit: safeLimit });
    const total = Number(result.recordsets[0]?.[0]?.total || 0);
    return { items: result.recordsets[1] || [], pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.max(1, Math.ceil(total / safeLimit)) } };
  }

  static async getStats() {
    const result = await query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.voucher_templates WHERE status = N'ACTIVE' AND is_active = 1) AS active_templates,
        (SELECT COUNT(*) FROM dbo.voucher_campaigns WHERE status IN (N'DRAFT', N'SCHEDULED', N'ACTIVE', N'PAUSED')) AS active_campaigns,
        (SELECT COUNT(*) FROM dbo.customer_vouchers WHERE status = N'AVAILABLE') AS available_vouchers,
        (SELECT COUNT(*) FROM dbo.customer_vouchers WHERE status = N'USED') AS used_vouchers,
        (SELECT COUNT(*) FROM dbo.customer_vouchers WHERE CAST(received_at AS date) = CAST(SYSUTCDATETIME() AS date)) AS issued_today,
        (SELECT COUNT(*) FROM dbo.voucher_issuance_recipients WHERE status IN (N'FAILED', N'SKIPPED')) AS failed_issuances
    `);
    return result.recordset[0] || {};
  }

  static async listCampaigns({ page = 1, limit = 20, status = '', search = '' } = {}) {
    const conditions = [];
    const params = {};
    if (status) { conditions.push('c.status = @status'); params.status = cleanText(status, 20).toUpperCase(); }
    if (search) { conditions.push('(c.name LIKE @search OR c.campaign_code LIKE @search)'); params.search = `%${cleanText(search, 150)}%`; }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const result = await query(`
      SELECT COUNT(*) AS total FROM dbo.voucher_campaigns c ${where};
      SELECT c.*,
             CASE WHEN c.issuance_mode = N'FIRST_COME'
                  THEN COALESCE(c.max_recipients, c.total_target_count)
                  ELSE c.total_target_count
             END AS display_target_count,
             (SELECT COUNT(*) FROM dbo.voucher_issuance_batches b WHERE b.campaign_id = c.id) AS batch_count,
             t.name AS template_name, u.full_name AS created_by_name
      FROM dbo.voucher_campaigns c JOIN dbo.voucher_templates t ON t.id = c.template_id
      LEFT JOIN dbo.users u ON u.id = c.created_by ${where}
      ORDER BY c.created_at DESC, c.id DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, { ...params, offset: (safePage - 1) * safeLimit, limit: safeLimit });
    const total = Number(result.recordsets[0]?.[0]?.total || 0);
    return { items: result.recordsets[1] || [], pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.max(1, Math.ceil(total / safeLimit)) } };
  }

  static async findCampaign(id) {
    const result = await query(`
      SELECT c.*, t.name AS template_name, t.voucher_type, t.discount_value,
             t.issuance_limit, t.issued_count AS template_issued_count,
             t.status AS template_status, t.is_active AS template_is_active, t.expiry_date AS template_expiry_date,
             u.full_name AS created_by_name
      FROM dbo.voucher_campaigns c JOIN dbo.voucher_templates t ON t.id = c.template_id
      LEFT JOIN dbo.users u ON u.id = c.created_by WHERE c.id = @id
    `, { id: Number(id) });
    return result.recordset[0] || null;
  }

  static async getCampaignIssuanceSummary(id) {
    const result = await query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.voucher_issuance_batches WHERE campaign_id = @id) AS batch_count,
        (SELECT COUNT(*) FROM dbo.customer_vouchers WHERE campaign_id = @id) AS voucher_count
    `, { id: Number(id) });
    return result.recordset[0] || { batch_count: 0, voucher_count: 0 };
  }

  static async listFirstComeCampaigns() {
    const result = await query(`
      SELECT c.id, c.campaign_code, c.name, c.description, c.template_id,
             c.issuance_mode, c.target_rules_json, c.filter_logic, c.max_recipients, c.per_customer,
             c.claim_starts_at, c.claim_ends_at, c.valid_days, c.use_expiry_date,
             c.status, c.issued_count, c.failed_count,
             t.name AS template_name, t.description AS template_description,
             t.voucher_type, t.discount_value, t.min_order_amount,
             t.max_discount_amount, t.member_tier,
             t.issuance_limit, t.issued_count AS template_issued_count,
             CASE WHEN t.issuance_limit IS NULL THEN NULL ELSE t.issuance_limit - t.issued_count END AS template_remaining_count
      FROM dbo.voucher_campaigns c
      JOIN dbo.voucher_templates t ON t.id = c.template_id
      WHERE c.issuance_mode = N'FIRST_COME'
        AND c.status IN (N'ACTIVE', N'SCHEDULED')
        AND t.status = N'ACTIVE' AND t.is_active = 1
        AND (t.expiry_date IS NULL OR t.expiry_date > SYSUTCDATETIME())
      ORDER BY CASE WHEN c.claim_starts_at IS NULL THEN 0 ELSE 1 END, c.claim_starts_at, c.id
    `);
    return result.recordset || [];
  }

  static async claimFirstComeCampaign({ campaignId, userId }) {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    const reject = (message, statusCode = 409) => { throw Object.assign(new Error(message), { statusCode }); };
    const issuedVoucherIds = [];
    try {
      const campaignResult = await new sql.Request(transaction)
        .input('campaignId', sql.Int, Number(campaignId))
        .query(`
          SELECT TOP 1 c.*, t.name AS template_name, t.voucher_type, t.discount_value,
                 t.issuance_limit, t.issued_count AS template_issued_count,
                 t.valid_days AS template_valid_days, t.expiry_date AS template_expiry_date,
                 t.status AS template_status, t.is_active AS template_is_active
          FROM dbo.voucher_campaigns c WITH (UPDLOCK, HOLDLOCK)
          JOIN dbo.voucher_templates t ON t.id = c.template_id
          WHERE c.id = @campaignId
        `);
      const campaign = campaignResult.recordset[0];
      if (!campaign) reject('Không tìm thấy chiến dịch voucher.', 404);
      if (campaign.issuance_mode !== 'FIRST_COME') reject('Chiến dịch này không sử dụng hình thức nhận trước được trước.', 409);
      if (campaign.status !== 'ACTIVE') reject(campaign.status === 'SCHEDULED' ? 'Chiến dịch chưa bắt đầu mở nhận voucher.' : 'Chiến dịch không còn mở nhận voucher.');

      const now = new Date();
      if (campaign.claim_starts_at && new Date(campaign.claim_starts_at) > now) reject('Chiến dịch chưa bắt đầu mở nhận voucher.');
      if (campaign.claim_ends_at && new Date(campaign.claim_ends_at) <= now) {
        await new sql.Request(transaction).input('campaignId', sql.Int, Number(campaignId)).query(`UPDATE dbo.voucher_campaigns SET status = N'COMPLETED', updated_at = SYSUTCDATETIME() WHERE id = @campaignId`);
        reject('Chiến dịch đã kết thúc thời gian nhận voucher.');
      }
      if (!campaign.max_recipients || Number(campaign.max_recipients) <= 0) reject('Chiến dịch chưa cấu hình số lượng voucher tối đa.');
      if (campaign.template_status !== 'ACTIVE' || !campaign.template_is_active || (campaign.template_expiry_date && new Date(campaign.template_expiry_date) <= now)) reject('Mẫu voucher không còn hoạt động hoặc đã hết hạn.');

      const duplicate = await new sql.Request(transaction)
        .input('campaignId', sql.Int, Number(campaignId))
        .input('userId', sql.Int, Number(userId))
        .query(`
          SELECT TOP 1 id FROM dbo.customer_vouchers WITH (UPDLOCK, HOLDLOCK)
          WHERE campaign_id = @campaignId AND user_id = @userId
        `);
      if (duplicate.recordset[0]) reject('Bạn đã nhận voucher từ chiến dịch này rồi.');

      const claimedResult = await new sql.Request(transaction)
        .input('campaignId', sql.Int, Number(campaignId))
        .query(`SELECT COUNT(DISTINCT user_id) AS claimed_count FROM dbo.customer_vouchers WITH (UPDLOCK, HOLDLOCK) WHERE campaign_id = @campaignId`);
      const claimedCount = Number(claimedResult.recordset[0]?.claimed_count || 0);
      if (claimedCount >= Number(campaign.max_recipients)) {
        await new sql.Request(transaction).input('campaignId', sql.Int, Number(campaignId)).query(`UPDATE dbo.voucher_campaigns SET status = N'COMPLETED', updated_at = SYSUTCDATETIME() WHERE id = @campaignId`);
        reject('Voucher đã được nhận hết.');
      }

      const perCustomer = Math.max(1, Number(campaign.per_customer || 1));
      const remainingTemplate = campaign.issuance_limit === null ? Number.MAX_SAFE_INTEGER : Math.max(0, Number(campaign.issuance_limit) - Number(campaign.template_issued_count || 0));
      if (remainingTemplate < perCustomer) {
        await new sql.Request(transaction).input('campaignId', sql.Int, Number(campaignId)).query(`UPDATE dbo.voucher_campaigns SET status = N'COMPLETED', updated_at = SYSUTCDATETIME() WHERE id = @campaignId`);
        reject('Voucher của chiến dịch đã được nhận hết.');
      }

      const startsAt = campaign.claim_starts_at && new Date(campaign.claim_starts_at) <= now ? new Date(campaign.claim_starts_at) : now;
      let expiresAt = campaign.use_expiry_date ? new Date(campaign.use_expiry_date) : new Date(startsAt.getTime() + Number(campaign.valid_days || campaign.template_valid_days || 30) * 86400000);
      if (campaign.template_expiry_date && expiresAt > new Date(campaign.template_expiry_date)) expiresAt = new Date(campaign.template_expiry_date);
      if (expiresAt <= startsAt) reject('Thời hạn voucher của chiến dịch không hợp lệ.');

      const batchResult = await new sql.Request(transaction)
        .input('batchCode', sql.NVarChar(64), `FC-${Number(campaign.id)}-${Number(userId)}-${Date.now()}`)
        .input('campaignId', sql.Int, Number(campaign.id))
        .input('templateId', sql.Int, Number(campaign.template_id))
        .input('idempotencyKey', sql.NVarChar(100), `claim:${Number(campaign.id)}:${Number(userId)}`)
        .input('createdBy', sql.Int, Number(campaign.created_by))
        .input('reason', sql.NVarChar(500), `Khách hàng tự nhận theo chiến dịch: ${campaign.name}`)
        .input('internalNote', sql.NVarChar(1000), campaign.description || null)
        .input('notificationTitle', sql.NVarChar(200), 'Bạn vừa nhận được voucher AURALIÈ')
        .input('notificationContent', sql.NVarChar(1000), `Bạn đã nhận thành công ưu đãi từ chiến dịch ${campaign.name}. Voucher đã được thêm vào Ví ưu đãi.`)
        .input('perCustomer', sql.Int, perCustomer)
        .input('startsAt', sql.DateTime2, startsAt)
        .input('expiresAt', sql.DateTime2, expiresAt)
        .query(`
          INSERT INTO dbo.voucher_issuance_batches
            (batch_code, campaign_id, template_id, source_type, idempotency_key, created_by, reason, internal_note,
             notification_title, notification_content, per_customer, allow_repeat, starts_at, expires_at,
             status, requested_count, eligible_count, success_count, failure_count, processed_at)
          OUTPUT INSERTED.*
          VALUES (@batchCode, @campaignId, @templateId, N'CAMPAIGN', @idempotencyKey, @createdBy, @reason, @internalNote,
                  @notificationTitle, @notificationContent, @perCustomer, 0, @startsAt, @expiresAt,
                  N'PROCESSING', 1, 1, 0, 0, NULL)
        `);
      const batch = batchResult.recordset[0];
      const recipientResult = await new sql.Request(transaction)
        .input('batchId', sql.BigInt, Number(batch.id))
        .input('userId', sql.Int, Number(userId))
        .query(`INSERT INTO dbo.voucher_issuance_recipients (batch_id, user_id) OUTPUT INSERTED.id VALUES (@batchId, @userId)`);
      const recipientId = Number(recipientResult.recordset[0].id);

      for (let index = 0; index < perCustomer; index += 1) {
        const voucherResult = await new sql.Request(transaction)
          .input('userId', sql.Int, Number(userId))
          .input('templateId', sql.Int, Number(campaign.template_id))
          .input('campaignId', sql.Int, Number(campaign.id))
          .input('batchId', sql.BigInt, Number(batch.id))
          .input('startsAt', sql.DateTime2, startsAt)
          .input('expiresAt', sql.DateTime2, expiresAt)
          .input('issuedBy', sql.Int, Number(campaign.created_by))
          .input('reason', sql.NVarChar(500), `Khách hàng tự nhận theo chiến dịch: ${campaign.name}`)
          .input('internalNote', sql.NVarChar(1000), campaign.description || null)
          .query(`
            INSERT INTO dbo.customer_vouchers
              (user_id, template_id, campaign_id, batch_id, starts_at, expires_at, source_type, issued_by, reason, internal_note)
            OUTPUT INSERTED.id
            VALUES (@userId, @templateId, @campaignId, @batchId, @startsAt, @expiresAt, N'CAMPAIGN', @issuedBy, @reason, @internalNote)
          `);
        const voucherId = Number(voucherResult.recordset[0].id);
        issuedVoucherIds.push({ id: voucherId, userId: Number(userId) });
        await new sql.Request(transaction)
          .input('userId', sql.Int, Number(userId))
          .input('voucherId', sql.BigInt, voucherId)
          .input('title', sql.NVarChar(200), 'Bạn vừa nhận được voucher AURALIÈ')
          .input('content', sql.NVarChar(1000), `Bạn đã nhận thành công ưu đãi từ chiến dịch ${campaign.name}. Voucher đã được thêm vào Ví ưu đãi.`)
          .query(`INSERT INTO dbo.voucher_notifications (user_id, customer_voucher_id, title, content) VALUES (@userId, @voucherId, @title, @content)`);
        await new sql.Request(transaction)
          .input('voucherId', sql.BigInt, voucherId)
          .input('batchId', sql.BigInt, Number(batch.id))
          .input('campaignId', sql.Int, Number(campaign.id))
          .input('actorId', sql.Int, Number(campaign.created_by))
          .input('toStatus', sql.NVarChar(20), 'AVAILABLE')
          .input('reason', sql.NVarChar(500), `Khách hàng tự nhận theo chiến dịch: ${campaign.name}`)
          .query(`INSERT INTO dbo.voucher_audit_logs (customer_voucher_id, batch_id, campaign_id, action, to_status, actor_id, actor_name, reason) VALUES (@voucherId, @batchId, @campaignId, N'ISSUED', @toStatus, @actorId, N'First come', @reason)`);
        const userResult = await new sql.Request(transaction).input('userId', sql.Int, Number(userId)).query('SELECT TOP 1 email, full_name FROM dbo.users WHERE id = @userId');
        const user = userResult.recordset[0] || {};
        issuedVoucherIds[issuedVoucherIds.length - 1].email = user.email || '';
        issuedVoucherIds[issuedVoucherIds.length - 1].fullName = user.full_name || '';
        await new sql.Request(transaction)
          .input('voucherId', sql.BigInt, voucherId)
          .input('userId', sql.Int, Number(userId))
          .input('email', sql.NVarChar(150), user.email || '')
          .query(`INSERT INTO dbo.voucher_email_deliveries (customer_voucher_id, user_id, email, status) VALUES (@voucherId, @userId, @email, N'NOT_CONFIGURED')`);
      }

      await new sql.Request(transaction)
        .input('templateId', sql.Int, Number(campaign.template_id))
        .input('issued', sql.Int, perCustomer)
        .query('UPDATE dbo.voucher_templates SET issued_count = issued_count + @issued, updated_at = SYSUTCDATETIME() WHERE id = @templateId');
      const nextClaimedCount = claimedCount + 1;
      await new sql.Request(transaction)
        .input('campaignId', sql.Int, Number(campaign.id))
        .input('issuedCount', sql.Int, nextClaimedCount)
        .query(`UPDATE dbo.voucher_campaigns SET issued_count = @issuedCount, total_target_count = COALESCE(max_recipients, @issuedCount), status = CASE WHEN max_recipients IS NOT NULL AND @issuedCount >= max_recipients THEN N'COMPLETED' ELSE status END, updated_at = SYSUTCDATETIME() WHERE id = @campaignId`);
      await new sql.Request(transaction)
        .input('batchId', sql.BigInt, Number(batch.id))
        .input('recipientId', sql.BigInt, recipientId)
          .input('voucherId', sql.BigInt, issuedVoucherIds[0].id)
        .query(`UPDATE dbo.voucher_issuance_recipients SET status = N'ISSUED', customer_voucher_id = @voucherId, issued_at = SYSUTCDATETIME() WHERE id = @recipientId; UPDATE dbo.voucher_issuance_batches SET status = N'COMPLETED', success_count = 1, processed_at = SYSUTCDATETIME() WHERE id = @batchId`);
      await transaction.commit();
      return { batchId: Number(batch.id), issuedVoucherIds };
    } catch (error) {
      try { await transaction.rollback(); } catch { /* Preserve original error. */ }
      throw error;
    }
  }

  static async createCampaign(data) {
    const result = await query(`
      INSERT INTO dbo.voucher_campaigns
         (campaign_code, name, description, template_id, issuance_mode, target_rules_json, filter_logic,
          max_recipients, per_customer, allow_repeat, claim_starts_at, claim_ends_at, valid_days, use_expiry_date,
          status, total_target_count, created_by)
      OUTPUT INSERTED.id
      VALUES (@campaignCode, @name, @description, @templateId, @issuanceMode, @rules, @filterLogic,
               @maxRecipients, @perCustomer, @allowRepeat, @claimStartsAt, @claimEndsAt, @validDays, @useExpiryDate,
               CASE WHEN @claimStartsAt IS NOT NULL AND @claimStartsAt > SYSUTCDATETIME() THEN N'SCHEDULED' ELSE N'ACTIVE' END,
               CASE WHEN @issuanceMode = N'FIRST_COME' THEN COALESCE(@maxRecipients, 0) ELSE 0 END, @createdBy)
    `, {
      campaignCode: cleanText(data.campaignCode, 50), name: cleanText(data.name, 180), description: cleanText(data.description, 1500) || null,
      templateId: Number(data.templateId), issuanceMode: String(data.issuanceMode || 'CAMPAIGN').toUpperCase(), rules: jsonOrNull(data.targetRules || {}), filterLogic: String(data.filterLogic || 'AND').toUpperCase(),
      maxRecipients: data.maxRecipients === null || data.maxRecipients === undefined || data.maxRecipients === '' ? null : Number(data.maxRecipients), perCustomer: Number(data.perCustomer || 1), allowRepeat: data.allowRepeat ? 1 : 0,
      claimStartsAt: data.claimStartsAt ? new Date(data.claimStartsAt) : null, claimEndsAt: data.claimEndsAt ? new Date(data.claimEndsAt) : null,
      validDays: data.validDays ? Number(data.validDays) : null, useExpiryDate: data.useExpiryDate ? new Date(data.useExpiryDate) : null, createdBy: Number(data.createdBy)
    });
    return this.findCampaign(result.recordset[0].id);
  }

  static async updateCampaign(id, data) {
    await query(`
      UPDATE dbo.voucher_campaigns
      SET campaign_code = @campaignCode,
          name = @name,
          description = @description,
          template_id = @templateId,
          issuance_mode = @issuanceMode,
          target_rules_json = @rules,
          filter_logic = @filterLogic,
          max_recipients = @maxRecipients,
           total_target_count = CASE WHEN @issuanceMode = N'FIRST_COME' THEN COALESCE(@maxRecipients, 0) ELSE total_target_count END,
          per_customer = @perCustomer,
          allow_repeat = @allowRepeat,
          claim_starts_at = @claimStartsAt,
          claim_ends_at = @claimEndsAt,
          valid_days = @validDays,
          use_expiry_date = @useExpiryDate,
          status = @status,
          updated_at = SYSUTCDATETIME()
      WHERE id = @id
    `, {
      id: Number(id), campaignCode: cleanText(data.campaignCode, 50), name: cleanText(data.name, 180), description: cleanText(data.description, 1500) || null,
      templateId: Number(data.templateId), issuanceMode: String(data.issuanceMode || 'CAMPAIGN').toUpperCase(), rules: jsonOrNull(data.targetRules || {}), filterLogic: String(data.filterLogic || 'AND').toUpperCase(),
      maxRecipients: data.maxRecipients === null || data.maxRecipients === undefined || data.maxRecipients === '' ? null : Number(data.maxRecipients), perCustomer: Number(data.perCustomer || 1), allowRepeat: data.allowRepeat ? 1 : 0,
      claimStartsAt: data.claimStartsAt ? new Date(data.claimStartsAt) : null, claimEndsAt: data.claimEndsAt ? new Date(data.claimEndsAt) : null,
      status: String(data.status || 'ACTIVE').toUpperCase(),
      validDays: data.validDays === null || data.validDays === undefined || data.validDays === '' ? null : Number(data.validDays), useExpiryDate: data.useExpiryDate ? new Date(data.useExpiryDate) : null
    });
    return this.findCampaign(id);
  }

  static async deleteCampaign(id) {
    await query('DELETE FROM dbo.voucher_campaigns WHERE id = @id', { id: Number(id) });
    return true;
  }

  static async updateCampaignStatus(id, status) {
    await query(`UPDATE dbo.voucher_campaigns SET status = @status, updated_at = SYSUTCDATETIME() WHERE id = @id`, { id: Number(id), status });
    return this.findCampaign(id);
  }
}

module.exports = VouchersRepository;

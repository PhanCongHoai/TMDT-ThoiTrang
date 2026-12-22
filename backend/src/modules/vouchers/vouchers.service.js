const { randomUUID } = require('crypto');
const VouchersRepository = require('./vouchers.repository');
const OrderRepository = require('../orders/orders.repository');
const { createSmtpTransport, escapeHtml } = require('../../utils/mailer');
const logger = require('../../utils/logger');

// Chỉ cho phép tạo mẫu voucher mới theo hai nghiệp vụ đang dùng:
// giảm phần trăm toàn đơn hoặc giảm một số tiền cố định.
const VOUCHER_TYPES = new Set(['PERCENT', 'FIXED']);
const TIER_RANK = { STANDARD: 0, SILVER: 1, GOLD: 2, PLATINUM: 3, VIP: 4 };
const SQL_INT_MAX = 2147483647;

function error(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function isoDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw error('Thời gian voucher không hợp lệ.');
  return date;
}

function optionalDate(value, label) {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw error(`${label} không hợp lệ.`);
  return date;
}

function ensureDateRange({ startsAt, expiresAt, validDays, template }) {
  const start = startsAt ? isoDate(startsAt) : new Date();
  let end;
  if (expiresAt) end = isoDate(expiresAt);
  else {
    const days = Number(validDays || template.valid_days || 30);
    if (!Number.isInteger(days) || days <= 0 || days > 3650) throw error('Thời hạn voucher phải từ 1 đến 3650 ngày.');
    end = new Date(start.getTime() + days * 86400000);
  }
  if (end <= start) throw error('Ngày hết hạn phải sau ngày bắt đầu.');
  if (template.expiry_date && end > new Date(template.expiry_date)) end.setTime(new Date(template.expiry_date).getTime());
  if (end <= start) throw error('Thời hạn phát hành vượt quá ngày hết hạn của mẫu voucher.');
  return { startsAt: start, expiresAt: end };
}

function validateTemplateInput(input) {
  const name = String(input.name || '').trim();
  const voucherType = String(input.voucherType || '').trim().toUpperCase();
  const discountValue = Number(input.discountValue || 0);
  const minOrderAmount = input.minOrderAmount === '' || input.minOrderAmount === null || input.minOrderAmount === undefined ? 0 : Number(input.minOrderAmount);
  const maxDiscountAmount = input.maxDiscountAmount === '' || input.maxDiscountAmount === null || input.maxDiscountAmount === undefined ? null : Number(input.maxDiscountAmount);
  const issuanceLimit = input.issuanceLimit === '' || input.issuanceLimit === null || input.issuanceLimit === undefined ? null : Number(input.issuanceLimit);
  const validDays = input.validDays === '' || input.validDays === null || input.validDays === undefined ? null : Number(input.validDays);
  if (!name || name.length > 150) throw error('Tên mẫu voucher bắt buộc và tối đa 150 ký tự.');
  if (!VOUCHER_TYPES.has(voucherType)) throw error('Loại voucher không được hỗ trợ.');
  if (!Number.isFinite(discountValue) || discountValue <= 0 || voucherType === 'PERCENT' && discountValue > 100) {
    throw error('Giá trị giảm không hợp lệ.');
  }
  if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) throw error('Giá trị đơn tối thiểu không hợp lệ.');
  if (maxDiscountAmount !== null && (!Number.isFinite(maxDiscountAmount) || maxDiscountAmount < 0)) throw error('Mức giảm tối đa không hợp lệ.');
  if (issuanceLimit !== null && (!Number.isSafeInteger(issuanceLimit) || issuanceLimit <= 0 || issuanceLimit > SQL_INT_MAX)) throw error('Số lượng voucher không hợp lệ.');
  if (validDays !== null && (!Number.isInteger(validDays) || validDays <= 0 || validDays > 3650)) throw error('Số ngày sử dụng phải từ 1 đến 3650 ngày.');
  if (['CATEGORY_PERCENT'].includes(voucherType) && (!Number.isInteger(Number(input.categoryId)) || Number(input.categoryId) <= 0)) throw error('Voucher theo danh mục phải có danh mục áp dụng.');
  if (voucherType === 'MEMBER_PERCENT' && !Object.prototype.hasOwnProperty.call(TIER_RANK, String(input.memberTier || '').trim().toUpperCase())) throw error('Cấp độ thành viên không hợp lệ.');
  if (input.expiryDate !== '' && input.expiryDate !== null && input.expiryDate !== undefined) {
    const expiryDate = optionalDate(input.expiryDate, 'Ngày hết hạn mẫu');
    if (expiryDate <= new Date()) throw error('Ngày hết hạn mẫu phải ở tương lai.');
  }
}

function calculateDiscount(voucher, items, subtotal) {
  const minOrder = Number(voucher.min_order_amount || 0);
  if (subtotal < minOrder) throw error(`Đơn hàng phải từ ${minOrder.toLocaleString('vi-VN')} ₫ để sử dụng voucher này.`);
  let basis = subtotal;
  if (voucher.voucher_type === 'CATEGORY_PERCENT') {
    basis = items.filter(item => Number(item.category_id) === Number(voucher.category_id)).reduce((sum, item) => sum + Number(item.price) * Number(item.quantity || 1), 0);
    if (basis <= 0) throw error('Voucher này không áp dụng cho sản phẩm trong giỏ hàng.');
  }
  let discountAmount = 0;
  if (voucher.voucher_type === 'PERCENT' || voucher.voucher_type === 'CATEGORY_PERCENT' || voucher.voucher_type === 'MEMBER_PERCENT') {
    discountAmount = Math.round((basis * Number(voucher.discount_value || 0)) / 100);
  } else if (voucher.voucher_type === 'FIXED') {
    discountAmount = Number(voucher.discount_value || 0);
  }
  if (voucher.max_discount_amount !== null && voucher.max_discount_amount !== undefined) discountAmount = Math.min(discountAmount, Number(voucher.max_discount_amount));
  return { discountAmount: Math.max(0, Math.min(subtotal, discountAmount)), freeShipping: voucher.voucher_type === 'FREE_SHIPPING' };
}

function ensureCustomerTier(voucher) {
  if (voucher.voucher_type !== 'MEMBER_PERCENT' || !voucher.member_tier) return;
  const required = TIER_RANK[String(voucher.member_tier).toUpperCase()] ?? 0;
  const actual = TIER_RANK[String(voucher.customer_vip_tier || 'STANDARD').toUpperCase()] ?? 0;
  if (actual < required) throw error('Tài khoản chưa đạt cấp độ thành viên để sử dụng voucher này.');
}

function prepareCampaignInput(input, template, previousStart = null) {
  if (template.status !== 'ACTIVE' || !template.is_active || (template.expiry_date && new Date(template.expiry_date) <= new Date())) throw error('Mẫu voucher đang bị khóa hoặc đã hết hạn.', 409);
  const issuanceMode = String(input.issuanceMode || 'CAMPAIGN').trim().toUpperCase();
  if (!['CAMPAIGN', 'FIRST_COME'].includes(issuanceMode)) throw error('Hình thức phát voucher không hợp lệ.');
  const name = String(input.name || '').trim();
  if (!name || name.length > 180) throw error('Tên chiến dịch bắt buộc và tối đa 180 ký tự.');
  const perCustomer = Number(input.perCustomer || 1);
  if (!Number.isInteger(perCustomer) || perCustomer < 1 || perCustomer > 20) throw error('Số voucher mỗi khách phải từ 1 đến 20.');
  const maxRecipients = input.maxRecipients === '' || input.maxRecipients === null || input.maxRecipients === undefined ? null : Number(input.maxRecipients);
  if (maxRecipients !== null && (!Number.isSafeInteger(maxRecipients) || maxRecipients < 1 || maxRecipients > SQL_INT_MAX)) throw error('Số khách tối đa nhận phải là số nguyên từ 1 đến 2.147.483.647.');
  if (issuanceMode === 'FIRST_COME' && maxRecipients === null) throw error('Chiến dịch nhận trước được trước phải có số khách tối đa nhận.');
  const validDays = input.validDays === '' || input.validDays === null || input.validDays === undefined ? null : Number(input.validDays);
  if (validDays !== null && (!Number.isInteger(validDays) || validDays <= 0 || validDays > 3650)) throw error('Số ngày sử dụng của chiến dịch phải từ 1 đến 3650 ngày.');
  const claimStartsAt = optionalDate(input.claimStartsAt, 'Thời gian bắt đầu nhận');
  const claimEndsAt = optionalDate(input.claimEndsAt, 'Thời gian kết thúc nhận');
  const useExpiryDate = optionalDate(input.useExpiryDate, 'Hạn dùng voucher');
  const now = new Date();
  if (claimStartsAt && claimStartsAt < now && (!previousStart || claimStartsAt.getTime() !== new Date(previousStart).getTime())) {
    throw error('Thời gian bắt đầu nhận không được ở quá khứ.');
  }
  if (claimStartsAt && claimEndsAt && claimEndsAt <= claimStartsAt) throw error('Thời gian kết thúc nhận phải sau thời gian bắt đầu.');
  if (useExpiryDate && claimStartsAt && useExpiryDate <= claimStartsAt) throw error('Hạn dùng voucher phải sau thời gian bắt đầu nhận.');
  if (claimEndsAt && claimEndsAt <= now) throw error('Thời gian kết thúc nhận phải ở tương lai.');
  if (useExpiryDate && useExpiryDate <= now) throw error('Hạn dùng voucher phải ở tương lai.');
  if (template.expiry_date) {
    const templateExpiry = new Date(template.expiry_date);
    if (claimStartsAt && claimStartsAt >= templateExpiry) throw error('Thời gian bắt đầu nhận phải trước hạn của mẫu voucher.');
    if (claimEndsAt && claimEndsAt > templateExpiry) throw error('Thời gian kết thúc nhận không được sau hạn của mẫu voucher.');
    if (useExpiryDate && useExpiryDate > templateExpiry) throw error('Hạn dùng voucher không được sau hạn của mẫu voucher.');
  }
  const remainingTemplate = template.issuance_limit === null ? null : Math.max(0, Number(template.issuance_limit) - Number(template.issued_count || 0));
  if (remainingTemplate !== null && remainingTemplate < perCustomer) throw error(`Mẫu voucher chỉ còn ${remainingTemplate} voucher, không đủ cho cấu hình ${perCustomer} voucher/khách.`);
  if (remainingTemplate !== null && maxRecipients !== null && maxRecipients * perCustomer > remainingTemplate) {
    throw error(`Mẫu voucher chỉ còn ${remainingTemplate} voucher nhưng chiến dịch cần ${maxRecipients * perCustomer}. Hãy giảm số khách tối đa nhận hoặc voucher/khách.`);
  }
  const filterLogic = String(input.filterLogic || 'AND').trim().toUpperCase();
  if (!['AND', 'OR'].includes(filterLogic)) throw error('Logic bộ lọc khách hàng không hợp lệ.');
  const rawTargetRules = input.targetRules && typeof input.targetRules === 'object' && !Array.isArray(input.targetRules) ? input.targetRules : {};
  const targetRules = { ...rawTargetRules, filterLogic };
  const code = String(input.campaignCode || `CMP-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`).trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,50}$/.test(code)) throw error('Mã chiến dịch chỉ được chứa chữ, số, gạch ngang hoặc gạch dưới.');
  return { ...input, issuanceMode, targetRules, maxRecipients, perCustomer, validDays, claimStartsAt, claimEndsAt, useExpiryDate, filterLogic, allowRepeat: issuanceMode === 'FIRST_COME' ? false : input.allowRepeat, campaignCode: code };
}

class VouchersService {
  static async listTemplates(query) { return VouchersRepository.listTemplates(query); }

  static async createTemplate(input, actor) {
    validateTemplateInput(input);
    return VouchersRepository.createTemplate({ ...input, createdBy: actor.id });
  }

  static async updateTemplateStatus(id, status) {
    const normalized = String(status || '').toUpperCase();
    if (!['ACTIVE', 'LOCKED', 'EXPIRED'].includes(normalized)) throw error('Trạng thái mẫu voucher không hợp lệ.');
    const template = await VouchersRepository.findTemplate(id);
    if (!template) throw error('Không tìm thấy mẫu voucher.', 404);
    if (normalized === 'ACTIVE') {
      if (template.expiry_date && new Date(template.expiry_date) <= new Date()) throw error('Không thể kích hoạt mẫu voucher đã hết hạn.', 409);
      if (template.issuance_limit !== null && Number(template.issued_count || 0) >= Number(template.issuance_limit)) throw error('Không thể kích hoạt mẫu voucher đã hết số lượng voucher.', 409);
    }
    return VouchersRepository.updateTemplateStatus(id, normalized);
  }

  static async listCustomers(params) { return VouchersRepository.findCustomers(params); }

  static async preview({ templateId, userIds = [], filters = {}, perCustomer = 1, campaignId = null, allowRepeat = false }) {
    const template = await VouchersRepository.findTemplate(templateId);
    if (!template) throw error('Không tìm thấy mẫu voucher.', 404);
    if (template.status !== 'ACTIVE' || !template.is_active || (template.expiry_date && new Date(template.expiry_date) <= new Date())) throw error('Mẫu voucher đã hết hạn hoặc đang bị khóa.', 409);
    const quantity = Number(perCustomer);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw error('Số voucher mỗi khách phải từ 1 đến 20.');
    const requestedIds = [...new Set((Array.isArray(userIds) ? userIds : [])
      .map(Number)
      .filter(id => Number.isSafeInteger(id) && id > 0))];
    const isManualSelection = requestedIds.length > 0 && !campaignId;
    const candidates = await VouchersRepository.findCustomers({
      filters,
      userIds: requestedIds.length ? requestedIds : null,
      all: true,
      // Manual preview must retain locked selected customers so the admin can
      // see exactly why they were rejected instead of silently losing them.
      includeInactive: isManualSelection
    });
    const ids = requestedIds.length ? requestedIds : candidates.map(row => Number(row.id));
    const duplicates = allowRepeat ? new Set() : await VouchersRepository.findDuplicateUsers({ templateId, campaignId, userIds: ids });
    const remaining = template.issuance_limit === null ? Number.MAX_SAFE_INTEGER : Math.max(0, Number(template.issuance_limit) - Number(template.issued_count || 0));
    const eligible = [];
    const skipped = [];
    for (const customer of candidates) {
      const failedConditions = [];
      if (!Number(customer.is_active)) failedConditions.push('Tài khoản khách hàng đang bị khóa hoặc không hoạt động.');
      if (duplicates.has(Number(customer.id))) failedConditions.push('Đã có voucher tương tự chưa sử dụng.');
      if (eligible.length * quantity >= remaining) failedConditions.push('Mẫu voucher đã hết số lượng phát hành.');
      if (failedConditions.length) {
        skipped.push({
          ...customer,
          failedConditions,
          reason: `Không thỏa điều kiện: ${failedConditions.join(' ')}`
        });
        continue;
      }
      eligible.push(customer);
    }
    if (isManualSelection) {
      const foundIds = new Set(candidates.map(row => Number(row.id)));
      for (const id of requestedIds.filter(value => !foundIds.has(value))) {
        skipped.push({
          id,
          full_name: `Khách hàng #${id}`,
          failedConditions: ['Không tìm thấy tài khoản khách hàng hợp lệ hoặc tài khoản không thuộc nhóm CUSTOMER.'],
          reason: 'Không thỏa điều kiện: Không tìm thấy tài khoản khách hàng hợp lệ hoặc tài khoản không thuộc nhóm CUSTOMER.'
        });
      }
    }
    return {
      template,
      selectedCount: requestedIds.length ? requestedIds.length : ids.length,
      eligibleCount: eligible.length,
      skippedCount: skipped.length,
      voucherCount: eligible.length * quantity,
      remainingCount: template.issuance_limit === null ? null : remaining,
      eligible,
      skipped
    };
  }

  static async issueManual(input, actor) {
    const idempotencyKey = String(input.idempotencyKey || '').trim();
    if (!idempotencyKey || idempotencyKey.length > 100) throw error('Thiếu idempotency key cho yêu cầu phát voucher.');
    const existingBatch = await VouchersRepository.findBatchByIdempotency(idempotencyKey);
    if (existingBatch) return this.executeBatch(existingBatch.id);
    const preview = await this.preview(input);
    if (!preview.eligible.length) throw error('Không có khách hàng đủ điều kiện để phát voucher.');
    const dates = ensureDateRange({ ...input, template: preview.template });
    const batch = await VouchersRepository.createBatch({
      batchCode: `VB-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      campaignId: null, templateId: input.templateId, sourceType: 'MANUAL', idempotencyKey, createdBy: actor.id,
      reason: String(input.reason || '').trim().slice(0, 500) || 'Admin tặng voucher riêng',
      internalNote: String(input.internalNote || '').trim().slice(0, 1000) || null,
      notificationTitle: String(input.notificationTitle || '').trim().slice(0, 200) || 'Bạn vừa nhận được voucher AURALIÈ',
      notificationContent: String(input.notificationContent || '').trim().slice(0, 1000) || 'Voucher đã được thêm vào Ví ưu đãi của bạn.',
      perCustomer: Number(input.perCustomer || 1), allowRepeat: Boolean(input.allowRepeat), startsAt: dates.startsAt, expiresAt: dates.expiresAt,
      userIds: preview.eligible.map(row => Number(row.id))
    });
    const result = await this.executeBatch(batch.id);
    return {
      ...result,
      preview: {
        selectedCount: preview.selectedCount,
        eligibleCount: preview.eligibleCount,
        skippedCount: preview.skippedCount,
        voucherCount: preview.voucherCount,
        skipped: preview.skipped
      }
    };
  }

  static async executeBatch(batchId) {
    let batch = await VouchersRepository.getBatch(batchId);
    if (!batch) throw error('Không tìm thấy lô phát voucher.', 404);
    if (!['COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED'].includes(batch.status)) {
      let guard = 0;
      while (guard < 100) {
        guard += 1;
        const chunk = await VouchersRepository.processBatchChunk(batchId, 250);
        batch = chunk.batch;
        if (!['PROCESSING'].includes(batch.status)) {
          await this.dispatchEmails(chunk.issuedVoucherIds);
          break;
        }
        await this.dispatchEmails(chunk.issuedVoucherIds);
      }
      batch = await VouchersRepository.getBatch(batchId);
    }
    return { batch };
  }

  static async dispatchEmails(issuedVouchers = []) {
    if (!issuedVouchers.length) return;
    if (String(process.env.VOUCHER_EMAIL_DISABLED || '').toLowerCase() === 'true') return;
    const smtp = createSmtpTransport();
    if (!smtp) return;
    for (const voucher of issuedVouchers) {
      try {
        await smtp.transport.sendMail({
          from: smtp.from,
          to: voucher.email,
          subject: 'Bạn vừa nhận được voucher từ AURALIÈ',
          html: `<p>Xin chào ${escapeHtml(voucher.fullName)},</p><p>AURALIÈ vừa thêm một voucher vào Ví ưu đãi của bạn.</p><p>Vui lòng đăng nhập để xem điều kiện và thời hạn sử dụng.</p>`
        });
        await require('../../config/db').query(`UPDATE dbo.voucher_email_deliveries SET status = N'SENT', attempts = attempts + 1, sent_at = SYSUTCDATETIME(), last_error = NULL WHERE customer_voucher_id = @voucherId`, { voucherId: voucher.id });
      } catch (emailError) {
        logger.error(`[Voucher Email] Không gửi được voucher #${voucher.id}: ${emailError.message}`);
        await require('../../config/db').query(`UPDATE dbo.voucher_email_deliveries SET status = N'FAILED', attempts = attempts + 1, last_error = @lastError WHERE customer_voucher_id = @voucherId`, { voucherId: voucher.id, lastError: String(emailError.message).slice(0, 1000) }).catch(() => {});
      }
    }
  }

  static async createCampaign(input, actor) {
    const template = await VouchersRepository.findTemplate(input.templateId);
    if (!template) throw error('Không tìm thấy mẫu voucher.', 404);
    const normalized = prepareCampaignInput(input, template);
    const campaign = await VouchersRepository.createCampaign({ ...normalized, createdBy: actor.id });
    return campaign;
  }

  static async updateCampaign(id, input) {
    const campaign = await VouchersRepository.findCampaign(id);
    if (!campaign) throw error('Không tìm thấy chiến dịch.', 404);
    if (['COMPLETED', 'CANCELLED'].includes(campaign.status)) throw error('Chỉ được sửa chiến dịch chưa phát và chưa kết thúc.', 409);
    const issuance = await VouchersRepository.getCampaignIssuanceSummary(id);
    if (Number(campaign.issued_count || 0) > 0 || Number(issuance.batch_count || 0) > 0 || Number(issuance.voucher_count || 0) > 0) throw error('Chiến dịch đã phát hoặc đã có batch xử lý, không thể sửa.', 409);
    const templateId = Object.prototype.hasOwnProperty.call(input, 'templateId') ? input.templateId : campaign.template_id;
    const template = await VouchersRepository.findTemplate(templateId);
    if (!template) throw error('Không tìm thấy mẫu voucher.', 404);
    let currentRules = {};
    try { currentRules = campaign.target_rules_json ? JSON.parse(campaign.target_rules_json) : {}; } catch { currentRules = {}; }
    const has = key => Object.prototype.hasOwnProperty.call(input, key);
    const merged = {
      ...input,
      templateId,
      name: has('name') ? input.name : campaign.name,
      campaignCode: has('campaignCode') ? input.campaignCode : campaign.campaign_code,
      issuanceMode: has('issuanceMode') ? input.issuanceMode : campaign.issuance_mode,
      targetRules: has('targetRules') ? input.targetRules : currentRules,
      filterLogic: has('filterLogic') ? input.filterLogic : campaign.filter_logic,
      maxRecipients: has('maxRecipients') ? input.maxRecipients : campaign.max_recipients,
      perCustomer: has('perCustomer') ? input.perCustomer : campaign.per_customer,
      allowRepeat: has('allowRepeat') ? input.allowRepeat : campaign.allow_repeat,
      claimStartsAt: has('claimStartsAt') ? input.claimStartsAt : campaign.claim_starts_at,
      claimEndsAt: has('claimEndsAt') ? input.claimEndsAt : campaign.claim_ends_at,
      validDays: has('validDays') ? input.validDays : campaign.valid_days,
      useExpiryDate: has('useExpiryDate') ? input.useExpiryDate : campaign.use_expiry_date,
      description: has('description') ? input.description : campaign.description
    };
    const normalized = prepareCampaignInput(merged, template, campaign.claim_starts_at);
    const status = ['DRAFT', 'PAUSED'].includes(campaign.status)
      ? campaign.status
      : normalized.claimStartsAt && normalized.claimStartsAt > new Date() ? 'SCHEDULED' : 'ACTIVE';
    return VouchersRepository.updateCampaign(id, { ...normalized, status });
  }

  static async deleteCampaign(id) {
    const campaign = await VouchersRepository.findCampaign(id);
    if (!campaign) throw error('Không tìm thấy chiến dịch.', 404);
    if (['COMPLETED', 'CANCELLED'].includes(campaign.status)) throw error('Chiến dịch đã kết thúc, không thể xóa.', 409);
    const issuance = await VouchersRepository.getCampaignIssuanceSummary(id);
    if (Number(campaign.issued_count || 0) > 0 || Number(issuance.batch_count || 0) > 0 || Number(issuance.voucher_count || 0)) throw error('Chiến dịch đã phát hoặc đã có batch xử lý, không thể xóa.', 409);
    await VouchersRepository.deleteCampaign(id);
    return { id: Number(id), deleted: true };
  }

  static async executeCampaign(campaignId, actor) {
    const campaign = await VouchersRepository.findCampaign(campaignId);
    if (!campaign) throw error('Không tìm thấy chiến dịch.', 404);
    if (campaign.issuance_mode === 'FIRST_COME') throw error('Chiến dịch này dùng cơ chế khách hàng tự nhận, không thể phát trước theo danh sách.', 409);
    if (!['ACTIVE', 'SCHEDULED'].includes(campaign.status)) throw error(`Chiến dịch đang ở trạng thái ${campaign.status}, không thể phát.`, 409);
    const now = new Date();
    if (campaign.claim_starts_at && new Date(campaign.claim_starts_at) > now) throw error('Chiến dịch chưa đến thời gian bắt đầu phát voucher.', 409);
    if (campaign.claim_ends_at && new Date(campaign.claim_ends_at) <= now) throw error('Chiến dịch đã hết thời gian phát voucher.', 409);
    const parsedRules = campaign.target_rules_json ? JSON.parse(campaign.target_rules_json) : {};
    const rules = { ...parsedRules, filterLogic: campaign.filter_logic || parsedRules.filterLogic || 'AND' };
    const preview = await this.preview({ templateId: campaign.template_id, filters: rules, perCustomer: campaign.per_customer, campaignId, allowRepeat: Boolean(campaign.allow_repeat) });
    const selected = campaign.max_recipients ? preview.eligible.slice(0, Number(campaign.max_recipients)) : preview.eligible;
    if (!selected.length) throw error('Chiến dịch không có khách hàng đủ điều kiện để phát.');
    const dates = ensureDateRange({ startsAt: campaign.claim_starts_at || new Date(), expiresAt: campaign.use_expiry_date, validDays: campaign.valid_days, template: preview.template });
    const batch = await VouchersRepository.createBatch({
      batchCode: `VC-${campaign.campaign_code}-${Date.now()}`, campaignId, templateId: campaign.template_id, sourceType: 'CAMPAIGN',
      idempotencyKey: `campaign:${campaignId}`, createdBy: actor.id, reason: `Phát theo chiến dịch: ${campaign.name}`,
      internalNote: campaign.description, notificationTitle: 'Ưu đãi riêng từ chiến dịch AURALIÈ',
      notificationContent: `Bạn vừa nhận được ưu đãi từ chiến dịch ${campaign.name}. Voucher đã có trong Ví ưu đãi.`,
      perCustomer: campaign.per_customer, allowRepeat: Boolean(campaign.allow_repeat), startsAt: dates.startsAt, expiresAt: dates.expiresAt,
      userIds: selected.map(row => Number(row.id))
    });
    await require('../../config/db').query(`UPDATE dbo.voucher_campaigns SET total_target_count = @target, eligible_count = @eligible, updated_at = SYSUTCDATETIME() WHERE id = @id`, { id: Number(campaignId), target: selected.length, eligible: selected.length });
    return this.executeBatch(batch.id);
  }

  static async listFirstComeCampaigns(userId) {
    const campaigns = await VouchersRepository.listFirstComeCampaigns();
    const items = [];
    for (const campaign of campaigns) {
      const parsedRules = campaign.target_rules_json ? JSON.parse(campaign.target_rules_json) : {};
      const rules = { ...parsedRules, filterLogic: campaign.filter_logic || parsedRules.filterLogic || 'AND' };
      const candidates = await VouchersRepository.findCustomers({ filters: rules, userIds: [userId], all: true, includeInactive: false });
      const duplicateUsers = await VouchersRepository.findCampaignClaimedUsers({ campaignId: campaign.id, userIds: [userId] });
      const now = Date.now();
      const startsAt = campaign.claim_starts_at ? new Date(campaign.claim_starts_at).getTime() : 0;
      const endsAt = campaign.claim_ends_at ? new Date(campaign.claim_ends_at).getTime() : null;
      const remainingRecipients = Math.max(0, Number(campaign.max_recipients || 0) - Number(campaign.issued_count || 0));
      const templateRemaining = campaign.template_remaining_count === null ? Number.MAX_SAFE_INTEGER : Math.max(0, Number(campaign.template_remaining_count || 0));
      const eligible = candidates.length > 0;
      const alreadyClaimed = duplicateUsers.has(Number(userId));
      const upcoming = campaign.status === 'SCHEDULED' || startsAt > now;
      const ended = endsAt !== null && endsAt <= now;
      const soldOut = remainingRecipients <= 0 || templateRemaining < Number(campaign.per_customer || 1);
      let reason = '';
      if (alreadyClaimed) reason = 'Bạn đã nhận voucher từ chiến dịch này.';
      else if (!eligible) reason = 'Tài khoản chưa thuộc nhóm khách hàng áp dụng.';
      else if (upcoming) reason = 'Chiến dịch chưa bắt đầu mở nhận.';
      else if (ended) reason = 'Chiến dịch đã kết thúc.';
      else if (soldOut) reason = 'Voucher đã được nhận hết.';
      items.push({
        id: Number(campaign.id), campaignCode: campaign.campaign_code, name: campaign.name,
        description: campaign.description || campaign.template_description || '', templateName: campaign.template_name,
        voucherType: campaign.voucher_type, discountValue: Number(campaign.discount_value || 0),
        minOrderAmount: Number(campaign.min_order_amount || 0), maxDiscountAmount: campaign.max_discount_amount,
        memberTier: campaign.member_tier, perCustomer: Number(campaign.per_customer || 1),
        claimStartsAt: campaign.claim_starts_at, claimEndsAt: campaign.claim_ends_at,
        expiresAt: campaign.use_expiry_date, status: campaign.status,
        remainingRecipients, remainingVouchers: Math.min(templateRemaining, remainingRecipients * Number(campaign.per_customer || 1)),
        canClaim: eligible && !alreadyClaimed && !upcoming && !ended && !soldOut && campaign.status === 'ACTIVE',
        claimState: alreadyClaimed ? 'CLAIMED' : soldOut ? 'SOLD_OUT' : upcoming ? 'UPCOMING' : eligible ? 'AVAILABLE' : 'NOT_ELIGIBLE',
        reason
      });
    }
    return { items };
  }

  static async claimFirstComeCampaign(campaignId, userId) {
    const campaign = await VouchersRepository.findCampaign(campaignId);
    if (!campaign) throw error('Không tìm thấy chiến dịch voucher.', 404);
    if (campaign.issuance_mode !== 'FIRST_COME') throw error('Chiến dịch này không mở nhận voucher trực tiếp.', 409);
    const parsedRules = campaign.target_rules_json ? JSON.parse(campaign.target_rules_json) : {};
    const rules = { ...parsedRules, filterLogic: campaign.filter_logic || parsedRules.filterLogic || 'AND' };
    const candidates = await VouchersRepository.findCustomers({ filters: rules, userIds: [userId], all: true, includeInactive: false });
    if (!candidates.length) throw error('Tài khoản của bạn không thuộc nhóm khách hàng áp dụng.', 403);
    const result = await VouchersRepository.claimFirstComeCampaign({ campaignId: Number(campaignId), userId: Number(userId) });
    await this.dispatchEmails(result.issuedVoucherIds);
    return { campaignId: Number(campaignId), claimed: true, batch: await VouchersRepository.getBatch(result.batchId) };
  }

  static async listCampaigns(params) { return VouchersRepository.listCampaigns(params); }
  static async findCampaign(id) { return VouchersRepository.findCampaign(id); }
  static async updateCampaignStatus(id, status) {
    const normalized = String(status || '').toUpperCase();
    if (!['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'CANCELLED'].includes(normalized)) throw error('Trạng thái chiến dịch không hợp lệ.');
    const campaign = await VouchersRepository.findCampaign(id);
    if (!campaign) throw error('Không tìm thấy chiến dịch.', 404);
    if (campaign.status === 'CANCELLED' && ['ACTIVE', 'SCHEDULED'].includes(normalized)) throw error('Chiến dịch đã hủy không thể mở lại.', 409);
    if (['ACTIVE', 'SCHEDULED'].includes(normalized)) {
      const now = new Date();
      if (campaign.template_status !== 'ACTIVE' || !campaign.template_is_active || (campaign.template_expiry_date && new Date(campaign.template_expiry_date) <= now)) throw error('Mẫu voucher không còn hoạt động hoặc đã hết hạn.', 409);
      if (campaign.claim_ends_at && new Date(campaign.claim_ends_at) <= now) throw error('Chiến dịch đã hết thời gian nhận voucher.', 409);
      const remainingTemplate = campaign.issuance_limit === null ? null : Math.max(0, Number(campaign.issuance_limit) - Number(campaign.template_issued_count || 0));
      const remainingRecipients = campaign.max_recipients === null ? null : Math.max(0, Number(campaign.max_recipients) - Number(campaign.issued_count || 0));
      const required = (remainingRecipients === null ? 1 : remainingRecipients) * Number(campaign.per_customer || 1);
      if (remainingTemplate !== null && remainingTemplate < required) throw error(`Mẫu voucher chỉ còn ${remainingTemplate} voucher, không đủ để mở lại chiến dịch.`, 409);
    }
    return VouchersRepository.updateCampaignStatus(id, normalized);
  }
  static async getBatch(id) { return VouchersRepository.getBatch(id); }
  static async getHistory(params) { return VouchersRepository.getHistory(params); }
  static async getStats() { return VouchersRepository.getStats(); }
  static async revoke(id, actor, reason) { return VouchersRepository.revoke(id, { ...actor, reason }); }
  static async getWallet(userId, params) { return VouchersRepository.findWallet(userId, params); }

  static async validateVoucher(userId, voucherId, { items = [], subtotal = 0 } = {}) {
    const voucher = await VouchersRepository.findWalletVoucher(userId, voucherId);
    if (!voucher) throw error('Không tìm thấy voucher trong Ví ưu đãi.', 404);
    if (voucher.status !== 'AVAILABLE') throw error('Voucher không còn ở trạng thái có thể sử dụng.');
    const now = Date.now();
    if (new Date(voucher.starts_at).getTime() > now || new Date(voucher.expires_at).getTime() <= now) throw error('Voucher chưa đến thời gian sử dụng hoặc đã hết hạn.');
    if (voucher.template_status !== 'ACTIVE' || !voucher.template_is_active) throw error('Mẫu voucher đã bị khóa.');
    ensureCustomerTier(voucher);
    const rawItems = Array.isArray(items) ? items : [];
    const normalizedItems = [];
    for (const item of rawItems) {
      const resolved = await OrderRepository.resolveItemDetails({
        variantId: item.variantId ?? item.variant_id,
        productId: item.productId ?? item.product_id ?? item.id,
        size: item.size,
        color: item.color,
        name: item.name
      });
      if (!resolved) throw error('Một sản phẩm trong giỏ không còn tồn tại để kiểm tra voucher.');
      normalizedItems.push({ category_id: resolved.category_id, price: Number(resolved.variant_price), quantity: Number(item.quantity || item.qty || 1) });
    }
    const validatedSubtotal = normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const result = calculateDiscount(voucher, normalizedItems, validatedSubtotal);
    return { voucherId: Number(voucher.id), name: voucher.name, discountAmount: result.discountAmount, freeShipping: result.freeShipping, subtotal: validatedSubtotal, expiresAt: voucher.expires_at };
  }

  static async getNotifications(userId, params) { return VouchersRepository.listNotifications(userId, params); }
  static async markNotificationRead(userId, id) { return VouchersRepository.markNotificationRead(userId, id); }
  static calculateDiscount(voucher, items, subtotal) { ensureCustomerTier(voucher); return calculateDiscount(voucher, items, subtotal); }
}

module.exports = { VouchersService, VOUCHER_TYPES, calculateDiscount };

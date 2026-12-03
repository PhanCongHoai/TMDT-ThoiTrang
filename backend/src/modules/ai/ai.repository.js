const { query } = require('../../config/db');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');

function parseMetadata(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try { return JSON.parse(raw); }
  catch { return null; }
}

class AiChatRepository {
  static async findOrCreateSession({ sessionCode, userId = null, channel = 'WEB_WIDGET', reopenIfFound = false }) {
    const cleanCode = typeof sessionCode === 'string' && sessionCode.trim()
      ? sessionCode.trim().slice(0, 64)
      : `SESS-AI-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const existing = await query(
      `SELECT id, session_code, user_id, channel, status
       FROM ai_chat_sessions
       WHERE session_code = @sessionCode`,
      { sessionCode: cleanCode }
    );

    if (existing.recordset.length > 0) {
      const session = existing.recordset[0];
      const ownerMismatch = session.user_id && userId && Number(session.user_id) !== Number(userId);
      const guestTryingUserSession = session.user_id && !userId;

      if (!ownerMismatch && !guestTryingUserSession) {
        if (userId && !session.user_id) {
          await query(
            `UPDATE ai_chat_sessions SET user_id = @userId, updated_at = SYSDATETIME() WHERE id = @id`,
            { id: session.id, userId }
          );
          session.user_id = userId;
        }
        if (session.status !== 'CLOSED') return session;
        if (reopenIfFound) {
          await query(
            `UPDATE ai_chat_sessions SET status = N'ACTIVE', updated_at = SYSDATETIME() WHERE id = @id`,
            { id: session.id }
          );
          session.status = 'ACTIVE';
          return session;
        }
      }
    }

    const finalCode = existing.recordset.length > 0
      ? `SESS-AI-${Date.now()}-${Math.floor(Math.random() * 1000)}`
      : cleanCode;

    const inserted = await query(`
      INSERT INTO ai_chat_sessions (session_code, user_id, channel, status, created_at, updated_at)
      OUTPUT INSERTED.id, INSERTED.session_code, INSERTED.user_id, INSERTED.channel, INSERTED.status
      VALUES (@sessionCode, @userId, @channel, N'ACTIVE', SYSDATETIME(), SYSDATETIME())
    `, {
      sessionCode: finalCode,
      userId: userId || null,
      channel
    });
    return inserted.recordset[0];
  }

  static async saveMessage({
    sessionId,
    senderType,
    messageText,
    attachmentType = 'NONE',
    attachmentUrl = null,
    intentDetected = 'GENERAL_QUERY',
    metadata = null
  }) {
    const metadataJson = metadata ? JSON.stringify(metadata) : null;
    await query(`
      INSERT INTO ai_chat_messages (session_id, sender_type, message_text, attachment_type, attachment_url, intent_detected, metadata_json, created_at)
      VALUES (@sessionId, @senderType, @messageText, @attachmentType, @attachmentUrl, @intentDetected, @metadataJson, SYSDATETIME());
      UPDATE ai_chat_sessions SET updated_at = SYSDATETIME() WHERE id = @sessionId;
    `, {
      sessionId,
      senderType,
      messageText: messageText || '',
      attachmentType,
      attachmentUrl: attachmentUrl || null,
      intentDetected,
      metadataJson
    });
  }

  static async getHistory(sessionCode, { userId = null, limit = 50, includeClosed = false } = {}) {
    let sessRes;
    if (sessionCode) {
      sessRes = await query(
        `SELECT id, session_code, user_id, status, created_at, updated_at
         FROM ai_chat_sessions
         WHERE session_code = @sessionCode ${includeClosed ? '' : "AND status <> N'CLOSED'"}`,
        { sessionCode }
      );
    } else if (userId) {
      sessRes = await query(
        `SELECT TOP 1 id, session_code, user_id, status, created_at, updated_at
         FROM ai_chat_sessions
         WHERE user_id = @userId AND status <> N'CLOSED'
         ORDER BY updated_at DESC, id DESC`,
        { userId }
      );
    } else {
      return { session: null, messages: [] };
    }

    const session = sessRes.recordset[0];
    if (!session) return { session: null, messages: [] };
    if (session.user_id && userId && Number(session.user_id) !== Number(userId)) {
      return { session: null, messages: [] };
    }
    if (session.user_id && !userId) {
      return { session: null, messages: [] };
    }

    const msgRes = await query(`
      SELECT id, sender_type, message_text, attachment_type, attachment_url, intent_detected, metadata_json, created_at
      FROM (
        SELECT TOP (@limit) id, sender_type, message_text, attachment_type, attachment_url, intent_detected, metadata_json, created_at
        FROM ai_chat_messages
        WHERE session_id = @sessionId
        ORDER BY id DESC
      ) recent
      ORDER BY id ASC
    `, { sessionId: session.id, limit });

    const messages = msgRes.recordset.map(({ metadata_json, ...msg }) => ({
      ...msg,
      metadata: parseMetadata(metadata_json)
    }));

    return { session, messages };
  }

  static async listSessions({ userId = null, sessionCodes = [], page = 1, limit = 10, returnMeta = false } = {}) {
    const pg = parsePagination({ page, limit }, 10, 100);
    if (userId) {
      const countRes = await query(`
        SELECT COUNT(*) AS total
        FROM ai_chat_sessions s
        WHERE s.user_id = @userId
          AND EXISTS (SELECT 1 FROM ai_chat_messages m WHERE m.session_id = s.id)
      `, { userId });
      const total = Number(countRes.recordset[0]?.total || 0);
      const res = await query(`
        SELECT
          s.id, s.session_code, s.status, s.channel, s.created_at, s.updated_at,
          (SELECT COUNT(*) FROM ai_chat_messages m WHERE m.session_id = s.id) AS message_count,
          (SELECT TOP 1 m.message_text FROM ai_chat_messages m WHERE m.session_id = s.id AND m.sender_type = N'USER' ORDER BY m.id ASC) AS first_question,
          (SELECT TOP 1 m.message_text FROM ai_chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC) AS last_message
        FROM ai_chat_sessions s
        WHERE s.user_id = @userId
          AND EXISTS (SELECT 1 FROM ai_chat_messages m WHERE m.session_id = s.id)
        ORDER BY s.updated_at DESC, s.id DESC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `, { userId, offset: pg.offset, limit: pg.limit });
      return returnMeta ? { items: res.recordset, pagination: buildPaginationMeta(total, pg.page, pg.limit) } : res.recordset;
    }

    const cleanCodes = Array.isArray(sessionCodes)
      ? sessionCodes.map(c => String(c || '').trim()).filter(Boolean).slice(0, 20)
      : [];
    if (cleanCodes.length === 0) {
      return returnMeta ? { items: [], pagination: buildPaginationMeta(0, pg.page, pg.limit) } : [];
    }

    const params = { offset: pg.offset, limit: pg.limit };
    const codePlaceholders = cleanCodes.map((c, idx) => {
      params[`code${idx}`] = c.slice(0, 64);
      return `@code${idx}`;
    }).join(',');

    const countRes = await query(`
      SELECT COUNT(*) AS total
      FROM ai_chat_sessions s
      WHERE s.user_id IS NULL
        AND s.session_code IN (${codePlaceholders})
        AND EXISTS (SELECT 1 FROM ai_chat_messages m WHERE m.session_id = s.id)
    `, params);
    const total = Number(countRes.recordset[0]?.total || 0);

    const res = await query(`
      SELECT
        s.id, s.session_code, s.status, s.channel, s.created_at, s.updated_at,
        (SELECT COUNT(*) FROM ai_chat_messages m WHERE m.session_id = s.id) AS message_count,
        (SELECT TOP 1 m.message_text FROM ai_chat_messages m WHERE m.session_id = s.id AND m.sender_type = N'USER' ORDER BY m.id ASC) AS first_question,
        (SELECT TOP 1 m.message_text FROM ai_chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC) AS last_message
      FROM ai_chat_sessions s
      WHERE s.user_id IS NULL
        AND s.session_code IN (${codePlaceholders})
        AND EXISTS (SELECT 1 FROM ai_chat_messages m WHERE m.session_id = s.id)
      ORDER BY s.updated_at DESC, s.id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, params);
    return returnMeta ? { items: res.recordset, pagination: buildPaginationMeta(total, pg.page, pg.limit) } : res.recordset;
  }

  static async closeSession(sessionCode, { userId = null, permanent = false } = {}) {
    const sessRes = await query(
      `SELECT id, user_id FROM ai_chat_sessions WHERE session_code = @sessionCode`,
      { sessionCode }
    );
    const session = sessRes.recordset[0];
    if (!session) return false;
    if (session.user_id && (!userId || Number(session.user_id) !== Number(userId))) return false;

    if (permanent) {
      await query(`DELETE FROM ai_chat_sessions WHERE id = @id`, { id: session.id });
    } else {
      await query(
        `UPDATE ai_chat_sessions SET status = N'CLOSED', updated_at = SYSDATETIME() WHERE id = @id`,
        { id: session.id }
      );
    }
    return true;
  }

  static async findMatchingProducts({ keywords = [], categorySlugs = [], limit = 3 } = {}) {
    const conditions = [
      'p.is_active = 1',
      'COALESCE(c.is_active, 1) = 1',
      'COALESCE(stock.stock_quantity, 0) > 0'
    ];
    const params = { limit };

    if (categorySlugs.length > 0) {
      conditions.push(`c.slug IN (${categorySlugs.map((_, i) => `@cat${i}`).join(',')})`);
      categorySlugs.forEach((slug, i) => { params[`cat${i}`] = slug; });
    }

    if (keywords.length > 0) {
      const kwChecks = keywords.map((_, i) => `(p.name LIKE @kw${i} OR p.description LIKE @kw${i} OR p.material LIKE @kw${i} OR p.fit LIKE @kw${i})`);
      conditions.push(`(${kwChecks.join(' OR ')})`);
      keywords.forEach((kw, i) => { params[`kw${i}`] = `%${kw}%`; });
    }

    const res = await query(`
      SELECT TOP (@limit)
        p.id, p.name, p.base_price AS price, p.material, p.fit,
        c.name AS category, c.slug AS catSlug,
        COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
        COALESCE(stock.stock_quantity, 0) AS stock_quantity
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      OUTER APPLY (SELECT SUM(pv.stock_quantity) AS stock_quantity FROM product_variants pv WHERE pv.product_id = p.id) stock
      LEFT JOIN (
        SELECT product_id, image_url, ROW_NUMBER() OVER(PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
        FROM product_images
      ) img ON p.id = img.product_id AND img.rn = 1
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.id DESC
    `, params);
    return res.recordset;
  }

  static async findBestSellers(limit = 3) {
    const res = await query(`
      SELECT TOP (@limit)
        p.id, p.name, p.base_price AS price, p.material, p.fit,
        c.name AS category, c.slug AS catSlug,
        COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
        COALESCE(sales.sold_units, 0) AS sold_units
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      OUTER APPLY (SELECT SUM(pv.stock_quantity) AS stock_quantity FROM product_variants pv WHERE pv.product_id = p.id) stock
      OUTER APPLY (
        SELECT SUM(CONVERT(bigint, oi.quantity)) AS sold_units
        FROM order_items oi
        JOIN product_variants pv ON pv.id = oi.variant_id
        JOIN orders o ON o.id = oi.order_id
        WHERE pv.product_id = p.id AND o.status = 'COMPLETED'
      ) sales
      LEFT JOIN (
        SELECT product_id, image_url, ROW_NUMBER() OVER(PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
        FROM product_images
      ) img ON p.id = img.product_id AND img.rn = 1
      WHERE p.is_active = 1 AND COALESCE(c.is_active, 1) = 1 AND COALESCE(stock.stock_quantity, 0) > 0
      ORDER BY COALESCE(sales.sold_units, 0) DESC, p.id ASC
    `, { limit });
    return res.recordset;
  }

  static async findActiveCoupons(limit = 4) {
    const res = await query(`
      SELECT TOP (@limit) code, discount_type, discount_value, min_order_amount, max_discount_amount, expiry_date
      FROM coupons
      WHERE is_active = 1
        AND UPPER(code) NOT LIKE 'TEST%'
        AND (expiry_date IS NULL OR expiry_date >= SYSDATETIME())
        AND (usage_limit IS NULL OR used_count < usage_limit)
      ORDER BY discount_value DESC, id ASC
    `, { limit });
    return res.recordset;
  }

  static async findUserRecentOrders(userId, orderCode = null) {
    if (!userId) return [];
    const params = { userId };
    let codeFilter = '';
    if (orderCode) {
      codeFilter = 'AND UPPER(o.order_code) = @orderCode';
      params.orderCode = orderCode.toUpperCase();
    }
    const res = await query(`
      SELECT TOP 3 o.order_code, o.status, o.payment_status, o.payment_method, o.total_amount, o.created_at
      FROM orders o
      WHERE o.user_id = @userId ${codeFilter}
      ORDER BY o.created_at DESC
    `, params);
    return res.recordset;
  }

  static async findUserSummary(userId) {
    if (!userId) return null;
    const { membershipJoin } = require('../users/membership');
    const res = await query(`
      SELECT u.id, u.full_name, membership.vip_tier, u.vip_points, spent.total_spent
      FROM users u
      ${membershipJoin}
      WHERE u.id = @userId
    `, { userId });
    return res.recordset[0] || null;
  }
}

module.exports = AiChatRepository;

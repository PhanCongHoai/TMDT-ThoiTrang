const { query } = require('../../config/db');
const { randomUUID } = require('node:crypto');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const { safeHistoryMessage } = require('./ai.voucher-policy');

// Get the intent and metadata so the preview follows the same rules as chat history.
const lastMessageSql = `OUTER APPLY (
  SELECT TOP 1 m.message_text AS last_message, m.intent_detected AS last_intent,
    m.sender_type AS last_sender, m.metadata_json AS last_metadata
  FROM ai_chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC
) latest`;

function sessionPreview({ last_sender, last_intent, last_metadata, last_message, ...session }) {
  const preview = safeHistoryMessage({
    sender_type: last_sender, intent_detected: last_intent,
    metadata: parseMetadata(last_metadata), message_text: last_message
  });
  return { ...session, last_message: preview.message_text };
}

function parseMetadata(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try { return JSON.parse(raw); }
  catch { return null; }
}

class AiChatRepository {
  static async findOrCreateSession({ sessionCode, userId = null, channel = 'WEB_WIDGET', reopenIfFound = false }) {
    const cleanCode = typeof sessionCode === 'string' && sessionCode.trim()
      ? sessionCode.trim().slice(0, 64)
      : `SESS-AI-${randomUUID()}`;

    const existing = await query(
      `SELECT id, session_code, user_id, channel, status
       FROM ai_chat_sessions
       WHERE session_code = @sessionCode`,
      { sessionCode: cleanCode }
    );

    if (existing.recordset.length > 0) {
      const session = existing.recordset[0];
      if (Number(session.user_id) === Number(userId)) {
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
      ? `SESS-AI-${randomUUID()}`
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

  static async getConversationState(sessionId, userId) {
    const result = await query(`
      SELECT TOP 1 m.metadata_json
      FROM ai_chat_messages m
      JOIN ai_chat_sessions s ON s.id = m.session_id
      WHERE m.session_id = @sessionId AND m.sender_type = N'AI_BOT'
        AND ((s.user_id IS NULL AND @userId IS NULL) OR s.user_id = @userId)
      ORDER BY m.id DESC
    `, { sessionId, userId: userId || null });
    return parseMetadata(result.recordset[0]?.metadata_json)?.conversationState || null;
  }

  static async saveMessage({
    sessionId,
    senderType,
    messageText,
    attachmentType = 'NONE',
    attachmentUrl = null,
    intentDetected = 'GENERAL_CONVERSATION',
    metadata = null
  }) {
    const metadataJson = metadata ? JSON.stringify(metadata) : null;
    const result = await query(`
      INSERT INTO ai_chat_messages (session_id, sender_type, message_text, attachment_type, attachment_url, intent_detected, metadata_json, created_at)
      OUTPUT INSERTED.id AS message_id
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
    return Number(result.recordset?.[0]?.message_id || 0) || null;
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
    if (Number(session.user_id) !== Number(userId)) {
      return { session: null, messages: [] };
    }

    const msgRes = await query(`
      SELECT id, sender_type, message_text, attachment_type, attachment_url, intent_detected, metadata_json,
             feedback_status, feedback_note, feedback_at, created_at
      FROM (
        SELECT TOP (@limit) id, sender_type, message_text, attachment_type, attachment_url, intent_detected, metadata_json,
               feedback_status, feedback_note, feedback_at, created_at
        FROM ai_chat_messages
        WHERE session_id = @sessionId
        ORDER BY id DESC
      ) recent
      ORDER BY id ASC
    `, { sessionId: session.id, limit });

    const messages = msgRes.recordset.map(({ metadata_json, ...msg }) => {
      const metadata = parseMetadata(metadata_json);
      if (metadata) delete metadata.conversationState;
      return safeHistoryMessage({ ...msg, metadata });
    });

    return { session, messages };
  }

  static async saveFeedback({ messageId, feedback, note = null, sessionCode, userId = null }) {
    const result = await query(`
      UPDATE m
      SET feedback_status = @feedback,
          feedback_note = @note,
          feedback_at = SYSUTCDATETIME()
      OUTPUT INSERTED.id AS message_id, INSERTED.feedback_status AS feedback_status,
             INSERTED.feedback_note AS feedback_note, INSERTED.feedback_at AS feedback_at
      FROM ai_chat_messages m
      JOIN ai_chat_sessions s ON s.id = m.session_id
      WHERE m.id = @messageId
        AND m.sender_type = N'AI_BOT'
        AND s.session_code = @sessionCode
        AND ((s.user_id IS NULL AND @userId IS NULL) OR s.user_id = @userId)
    `, {
      messageId,
      feedback,
      note: note || null,
      sessionCode,
      userId: userId || null
    });

    if (!result.recordset?.length) {
      const error = new Error('Không tìm thấy câu trả lời AI hoặc phiên trò chuyện không thuộc tài khoản này.');
      error.statusCode = 404;
      throw error;
    }
    return result.recordset[0];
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
          latest.last_message, latest.last_intent, latest.last_sender, latest.last_metadata
        FROM ai_chat_sessions s ${lastMessageSql}
        WHERE s.user_id = @userId
          AND EXISTS (SELECT 1 FROM ai_chat_messages m WHERE m.session_id = s.id)
        ORDER BY s.updated_at DESC, s.id DESC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `, { userId, offset: pg.offset, limit: pg.limit });
      const items = res.recordset.map(sessionPreview);
      return returnMeta ? { items, pagination: buildPaginationMeta(total, pg.page, pg.limit) } : items;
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
        latest.last_message, latest.last_intent, latest.last_sender, latest.last_metadata
      FROM ai_chat_sessions s ${lastMessageSql}
      WHERE s.user_id IS NULL
        AND s.session_code IN (${codePlaceholders})
        AND EXISTS (SELECT 1 FROM ai_chat_messages m WHERE m.session_id = s.id)
      ORDER BY s.updated_at DESC, s.id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, params);
    const items = res.recordset.map(sessionPreview);
    return returnMeta ? { items, pagination: buildPaginationMeta(total, pg.page, pg.limit) } : items;
  }

  static async closeSession(sessionCode, { userId = null, permanent = false } = {}) {
    const sessRes = await query(
      `SELECT id, user_id FROM ai_chat_sessions WHERE session_code = @sessionCode`,
      { sessionCode }
    );
    const session = sessRes.recordset[0];
    if (!session) return false;
    if (Number(session.user_id) !== Number(userId)) return false;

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

  static async findMatchingProducts({ keywords = [], categorySlugs = [], searchTerm = null, minPrice = null, maxPrice = null, color = null, size = null, userId = null, limit = 3 } = {}) {
    const conditions = [
      'p.is_active = 1',
      'COALESCE(c.is_active, 1) = 1',
      'COALESCE(stock.stock_quantity, 0) > 0'
    ];
    const params = { limit, color: color ? '%' + color + '%' : null, size };
    if (userId) {
      params.userId = userId;
      conditions.push(`EXISTS (
        SELECT 1 FROM wishlists w JOIN products liked ON liked.id = w.product_id
        WHERE w.user_id = @userId AND liked.category_id = p.category_id
      )`);
    }

    const cleanSearchTerm = typeof searchTerm === 'string' ? searchTerm.trim().slice(0, 120) : '';
    const numericMinPrice = minPrice !== undefined && minPrice !== null && minPrice !== ''
      && Number.isFinite(Number(minPrice)) && Number(minPrice) >= 0 ? Number(minPrice) : null;
    const numericMaxPrice = maxPrice !== undefined && maxPrice !== null && maxPrice !== ''
      && Number.isFinite(Number(maxPrice)) && Number(maxPrice) >= 0 ? Number(maxPrice) : null;
    if (cleanSearchTerm) {
      conditions.push('(p.name LIKE @searchTerm OR p.slug LIKE @searchTerm OR p.description LIKE @searchTerm)');
      params.searchTerm = `%${cleanSearchTerm}%`;
    }
    if (numericMinPrice !== null) {
      conditions.push('price.product_price >= @minPrice');
      params.minPrice = numericMinPrice;
    }
    if (numericMaxPrice !== null) {
      conditions.push('price.product_price <= @maxPrice');
      params.maxPrice = numericMaxPrice;
    }

    if (categorySlugs.length > 0) {
      conditions.push(`c.slug IN (${categorySlugs.map((_, i) => `@cat${i}`).join(',')})`);
      categorySlugs.forEach((slug, i) => { params[`cat${i}`] = slug; });
    }

    if (keywords.length > 0) {
      const kwChecks = keywords.map((_, i) => `(p.name LIKE @kw${i} OR p.description LIKE @kw${i} OR p.material LIKE @kw${i} OR p.fit LIKE @kw${i} OR EXISTS (SELECT 1 FROM product_variants pv_keyword WHERE pv_keyword.product_id = p.id AND pv_keyword.color LIKE @kw${i}))`);
      conditions.push(`(${kwChecks.join(' OR ')})`);
      keywords.forEach((kw, i) => { params[`kw${i}`] = `%${kw}%`; });
    }

    const res = await query(`
      SELECT TOP (@limit)
        p.id, p.name, price.product_price AS price, p.material, p.fit,
        price.matched_color, price.matched_size,
        c.name AS category, c.slug AS catSlug,
        COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
        COALESCE(stock.stock_quantity, 0) AS stock_quantity
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      OUTER APPLY (SELECT SUM(pv.stock_quantity) AS stock_quantity FROM product_variants pv WHERE pv.product_id = p.id) stock
      CROSS APPLY (
        SELECT TOP 1 pv.variant_price AS product_price, pv.color AS matched_color, pv.size AS matched_size
        FROM product_variants pv
        WHERE pv.product_id = p.id AND pv.stock_quantity > 0
          AND (@color IS NULL OR pv.color LIKE @color) AND (@size IS NULL OR pv.size = @size)
          AND (@floorPrice IS NULL OR pv.variant_price >= @floorPrice)
        ORDER BY pv.variant_price, pv.id
      ) price
      LEFT JOIN (
        SELECT product_id, image_url, ROW_NUMBER() OVER(PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
        FROM product_images
      ) img ON p.id = img.product_id AND img.rn = 1
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.id DESC
    `, { ...params, floorPrice: numericMinPrice });
    return res.recordset;
  }

  static async findProductDetails({ productId = null, searchTerm = null, searchTerms = [], limit = 3 } = {}) {
    const numericProductId = Number.isSafeInteger(Number(productId)) && Number(productId) > 0
      ? Number(productId)
      : null;
    const cleanSearchTerms = [
      ...(Array.isArray(searchTerms) ? searchTerms : []),
      ...(typeof searchTerm === 'string' ? [searchTerm] : [])
    ]
      .map(term => String(term || '').trim().slice(0, 120))
      .filter(Boolean)
      .filter((term, index, all) => all.indexOf(term) === index)
      .slice(0, 5);
    const searchPredicates = cleanSearchTerms.length
      ? cleanSearchTerms.map((_, index) => `(p.name LIKE @searchTerm${index} OR p.slug LIKE @searchTerm${index} OR p.description LIKE @searchTerm${index})`).join(' OR ')
      : '1 = 0';
    const searchParams = Object.fromEntries(cleanSearchTerms.map((term, index) => [`searchTerm${index}`, `%${term}%`]));
    const res = await query(`
      SELECT TOP (@limit)
        p.id, p.name, p.slug, p.description, price.product_price AS price,
        p.material, p.fit, p.lining, p.hardware, p.origin,
        c.name AS category, c.slug AS category_slug,
        COALESCE(stock.stock_quantity, 0) AS stock_quantity,
        sizes.available_sizes,
        colors.available_colors,
        COALESCE(img.image_url, 'assets/card_1.jpg') AS img
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      OUTER APPLY (
        SELECT SUM(pv.stock_quantity) AS stock_quantity
        FROM product_variants pv
        WHERE pv.product_id = p.id
      ) stock
      OUTER APPLY (
        SELECT MIN(pv.variant_price) AS product_price
        FROM product_variants pv
        WHERE pv.product_id = p.id
      ) price
      OUTER APPLY (
        SELECT TOP 1 image_url
        FROM product_images
        WHERE product_id = p.id
        ORDER BY is_thumbnail DESC, id ASC
      ) img
      OUTER APPLY (
        SELECT STRING_AGG(CONVERT(nvarchar(max), values_by_size.size), N', ') AS available_sizes
        FROM (SELECT DISTINCT size FROM product_variants WHERE product_id = p.id AND stock_quantity > 0) values_by_size
      ) sizes
      OUTER APPLY (
        SELECT STRING_AGG(CONVERT(nvarchar(max), values_by_color.color), N', ') AS available_colors
        FROM (SELECT DISTINCT color FROM product_variants WHERE product_id = p.id AND stock_quantity > 0) values_by_color
      ) colors
      WHERE p.is_active = 1
        AND COALESCE(c.is_active, 1) = 1
        AND (@productId IS NOT NULL AND p.id = @productId
             OR @productId IS NULL AND (${searchPredicates}))
      ORDER BY CASE WHEN @productId IS NOT NULL AND p.id = @productId THEN 0 ELSE 1 END, p.id DESC
    `, {
      productId: numericProductId,
      ...searchParams,
      limit
    });

    return res.recordset;
  }

  static async findProductAvailability({ productId = null, searchTerm = null, size = null, color = null, category = null, minPrice = null, maxPrice = null, limit = 5 } = {}) {
    const numericProductId = Number.isSafeInteger(Number(productId)) && Number(productId) > 0
      ? Number(productId)
      : null;
    const cleanSearchTerm = typeof searchTerm === 'string' ? searchTerm.trim().slice(0, 120) : '';
    const cleanSize = typeof size === 'string' && size.trim() ? size.trim().slice(0, 20) : null;
    const cleanColor = typeof color === 'string' && color.trim() ? color.trim().slice(0, 100) : null;
    const res = await query(`
      SELECT TOP (@limit)
        p.id AS product_id, p.name, p.slug,
        pv.id AS variant_id, pv.sku, pv.size, pv.color, pv.variant_price AS price, c.slug AS catSlug,
        (SELECT TOP 1 image_url FROM product_images WHERE product_id = p.id ORDER BY is_thumbnail DESC, id) AS img,
        pv.stock_quantity,
        CASE WHEN pv.stock_quantity > 0 THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS in_stock
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.is_active = 1
        AND COALESCE(c.is_active, 1) = 1
        AND (@productId IS NULL OR p.id = @productId)
        AND (@category IS NULL OR c.slug = @category)
        AND (@minPrice IS NULL OR pv.variant_price >= @minPrice)
        AND (@maxPrice IS NULL OR pv.variant_price <= @maxPrice)
        AND (@searchTerm IS NULL OR p.name LIKE @searchTerm OR p.slug LIKE @searchTerm)
        AND (@size IS NULL OR pv.size = @size)
        AND (@color IS NULL OR pv.color LIKE @color)
      ORDER BY CASE WHEN pv.stock_quantity > 0 THEN 0 ELSE 1 END, p.id, pv.id
    `, {
      productId: numericProductId,
      category, minPrice, maxPrice,
      searchTerm: cleanSearchTerm ? `%${cleanSearchTerm}%` : null,
      size: cleanSize,
      color: cleanColor ? `%${cleanColor}%` : null,
      limit
    });
    return res.recordset;
  }

  static async findBestSellers(limit = 3, categorySlug = null) {
    const res = await query(`
      SELECT TOP (@limit)
        p.id, p.name, COALESCE(price.product_price, 0) AS price, p.material, p.fit,
        c.name AS category, c.slug AS catSlug,
        COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
        COALESCE(stock.stock_quantity, 0) AS stock_quantity,
        COALESCE(sales.sold_units, 0) AS sold_units
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      OUTER APPLY (SELECT SUM(pv.stock_quantity) AS stock_quantity FROM product_variants pv WHERE pv.product_id = p.id) stock
      OUTER APPLY (SELECT MIN(pv.variant_price) AS product_price FROM product_variants pv WHERE pv.product_id = p.id) price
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
      WHERE p.is_active = 1 AND COALESCE(c.is_active, 1) = 1
        AND (@categorySlug IS NULL OR c.slug = @categorySlug)
        AND COALESCE(stock.stock_quantity, 0) > 0
        AND sales.sold_units > 0
      ORDER BY COALESCE(sales.sold_units, 0) DESC, p.id ASC
    `, { limit, categorySlug: categorySlug || null });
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

  static async findUserOrderDetails(userId, orderCode = null) {
    const cleanCode = typeof orderCode === 'string' && orderCode.trim()
      ? orderCode.trim().slice(0, 64).toUpperCase()
      : null;
    const res = await query(`
      SELECT TOP 30
        o.order_code, o.status, o.payment_status, o.payment_method,
        o.total_amount, o.discount_amount, o.shipping_fee, o.created_at,
        oi.product_name, oi.quantity, oi.price, oi.size, oi.color, oi.sku
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE o.user_id = @userId
        AND (@orderCode IS NULL OR UPPER(o.order_code) = @orderCode)
      ORDER BY o.created_at DESC, oi.id ASC
    `, { userId, orderCode: cleanCode });

    const grouped = new Map();
    for (const row of res.recordset) {
      if (!grouped.has(row.order_code)) {
        grouped.set(row.order_code, {
          order_code: row.order_code,
          status: row.status,
          payment_status: row.payment_status,
          payment_method: row.payment_method,
          total_amount: row.total_amount,
          discount_amount: row.discount_amount,
          shipping_fee: row.shipping_fee,
          created_at: row.created_at,
          items: []
        });
      }
      if (row.product_name) {
        grouped.get(row.order_code).items.push({
          product_name: row.product_name,
          quantity: row.quantity,
          price: row.price,
          size: row.size,
          color: row.color,
          sku: row.sku
        });
      }
    }
    return [...grouped.values()].slice(0, 3);
  }

  static async findUserSummary(userId) {
    if (!userId) return null;
    const { membershipJoin } = require('../users/membership');
    const res = await query(`
      SELECT membership.vip_tier, u.vip_points
      FROM users u
      ${membershipJoin}
      WHERE u.id = @userId
    `, { userId });
    return res.recordset[0] || null;
  }
}

module.exports = AiChatRepository;

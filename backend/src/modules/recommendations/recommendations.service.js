const { query } = require('../../config/db');
const { productBadgeJoin } = require('../products/product-badges');

const EVENT_WEIGHTS = Object.freeze({
  product_view: 1,
  product_click: 2,
  product_image_view: 1.25,
  product_variant_select: 2.5,
  add_to_cart: 4,
  wishlist_add: 4,
  product_share: 2.5,
  purchase: 6
});

const INTERACTION_WEIGHTS = Object.freeze({
  PRODUCT_VIEW: 1,
  PRODUCT_CLICK: 2,
  PRODUCT_IMAGE_VIEW: 1.25,
  PRODUCT_VARIANT_SELECT: 2.5,
  ADD_TO_CART: 4,
  WISHLIST_ADD: 4,
  PRODUCT_SHARE: 2.5
});

function recommendationError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parseOptionalPositiveInt(value, fieldName) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw recommendationError(`${fieldName} không hợp lệ`, 400);
  }
  return parsed;
}

function cleanIdentity(value, maxLength = 100) {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim();
  return text ? text.slice(0, maxLength) : null;
}

function sqlNumberList(values) {
  const safeValues = [...new Set(values.map(Number).filter(value => Number.isSafeInteger(value) && value > 0))];
  return safeValues.length ? safeValues.join(',') : '0';
}

function sqlStringList(values) {
  const safeValues = [...new Set(values.map(value => String(value).trim()).filter(Boolean))];
  return safeValues.length
    ? safeValues.map(value => `'${value.replace(/'/g, "''")}'`).join(',')
    : "N''";
}

function decayFor(timestamp) {
  const time = timestamp ? new Date(timestamp).getTime() : Date.now();
  if (!Number.isFinite(time)) return 0.5;
  const ageDays = Math.max(0, (Date.now() - time) / 86400000);
  return Math.max(0.35, Math.exp(-ageDays / 90));
}

class RecommendationService {
  /**
   * Hybrid recommendation engine:
   * - session/account behavior from user_events and product_interactions;
   * - wishlist and non-cancelled order history for authenticated users;
   * - content similarity by category/material/tag/price;
   * - popularity fallback from completed sales, ratings and recency.
   *
   * This is an explainable production baseline. It intentionally does not claim
   * to be a trained collaborative-filtering model.
   */
  static async getRecommendations({
    userId = null,
    sessionId = null,
    anonymousId = null,
    limit = 6,
    productId = null
  } = {}) {
    const safeLimit = Math.max(1, Math.min(20, Number(limit) || 6));
    const targetUserId = parseOptionalPositiveInt(userId, 'userId');
    const targetProductId = parseOptionalPositiveInt(productId, 'productId');
    const targetSessionId = cleanIdentity(sessionId);
    const targetAnonymousId = cleanIdentity(anonymousId);

    if (targetProductId) {
      const product = await query(`
        SELECT TOP 1 id
        FROM products
        WHERE id = @productId AND is_active = 1
      `, { productId: targetProductId });
      if (!product.recordset.length) {
        throw recommendationError('Không tìm thấy sản phẩm để tạo gợi ý tương tự', 404);
      }
    }

    const signals = await this.collectContextSignals({
      userId: targetUserId,
      sessionId: targetSessionId,
      anonymousId: targetAnonymousId,
      productId: targetProductId
    });
    const contextProductIds = [...signals.entries()]
      .sort((a, b) => b[1].score - a[1].score || b[1].lastInteraction - a[1].lastInteraction)
      .slice(0, 6)
      .map(([id]) => id);
    const collaborativeScores = contextProductIds.length
      ? await this.collectCollaborativeScores(contextProductIds)
      : new Map();

    let recommendedProducts = [];
    let isPersonalized = false;

    if (contextProductIds.length > 0) {
      const contextInfo = await query(`
        SELECT p.id, p.category_id, price.product_price, badge.tag, p.material, p.fit
        FROM products p
        ${productBadgeJoin}
        OUTER APPLY (SELECT MIN(pv.variant_price) AS product_price FROM product_variants pv WHERE pv.product_id = p.id) price
        WHERE p.id IN (${sqlNumberList(contextProductIds)})
      `);

      if (contextInfo.recordset.length > 0) {
        const categoryIds = [...new Set(contextInfo.recordset.map(row => Number(row.category_id)).filter(Number.isInteger))];
        const materials = contextInfo.recordset.map(row => row.material).filter(Boolean);
        const tags = contextInfo.recordset.map(row => row.tag).filter(Boolean);
        const prices = contextInfo.recordset.map(row => Number(row.product_price)).filter(Number.isFinite);
        const averagePrice = prices.length ? prices.reduce((sum, price) => sum + price, 0) / prices.length : 0;
        const categoryList = sqlNumberList(categoryIds);
        const materialList = sqlStringList(materials);
        const tagList = sqlStringList(tags);
        const excludedList = sqlNumberList(contextProductIds);
        const priceBand = averagePrice > 0 ? averagePrice * 0.4 : 0;
        const candidateLimit = Math.min(200, Math.max(safeLimit * 3, 20));

        const contentResult = await query(`
          SELECT TOP ${candidateLimit}
            p.id,
            p.name,
            p.slug,
            p.description,
            COALESCE(price.product_price, 0) AS price,
            badge.tag,
            p.material,
            p.fit,
            p.lining,
            p.hardware,
            p.origin,
            COALESCE(stock.stock_quantity, 0) AS stock_quantity,
            c.name AS category,
            c.slug AS catSlug,
            COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
            COALESCE(AVG(CAST(r.rating AS FLOAT)), 0) AS rating,
            COUNT(r.id) AS reviewCount,
            COALESCE(sales.sold_units, 0) AS sold_units,
            (
              CASE WHEN p.category_id IN (${categoryList}) THEN 40 ELSE 0 END +
              CASE WHEN p.material IN (${materialList}) THEN 30 ELSE 0 END +
              CASE WHEN badge.tag IN (${tagList}) THEN 15 ELSE 0 END +
              CASE WHEN ${averagePrice} > 0 AND ABS(price.product_price - ${averagePrice}) <= ${priceBand} THEN 15 ELSE 5 END
            ) AS similarity_score
          FROM products p
          ${productBadgeJoin}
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
          LEFT JOIN categories c ON p.category_id = c.id
          LEFT JOIN (
            SELECT product_id, image_url,
              ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
            FROM product_images
          ) img ON p.id = img.product_id AND img.rn = 1
          LEFT JOIN product_reviews r ON p.id = r.product_id
          WHERE p.is_active = 1
            AND COALESCE(c.is_active, 1) = 1
            AND p.id NOT IN (${excludedList})
            AND COALESCE(stock.stock_quantity, 0) > 0
          GROUP BY
            p.id, p.name, p.slug, p.description, price.product_price, badge.tag,
            p.material, p.fit, p.lining, p.hardware, p.origin, p.created_at,
            stock.stock_quantity, c.name, c.slug, img.image_url, p.category_id,
            sales.sold_units
          ORDER BY similarity_score DESC, sold_units DESC, rating DESC, p.created_at DESC
        `);

        recommendedProducts = contentResult.recordset
          .map(item => {
            const collaborativeScore = Number(collaborativeScores.get(Number(item.id)) || 0);
            return {
              ...item,
              collaborativeScore,
              hybridScore: Number(item.similarity_score || 0) + (collaborativeScore * 2),
              recommendationReason: collaborativeScore > 0
                ? 'Đồng điệu với sản phẩm bạn quan tâm và được nhóm khách có hành vi tương tự lựa chọn'
                : 'Phù hợp với sản phẩm, chất liệu và khoảng giá bạn vừa quan tâm',
              isPersonalized: true
            };
          })
          .sort((left, right) => right.hybridScore - left.hybridScore);
        isPersonalized = recommendedProducts.length > 0;
      }
    }

    // Cold-start or insufficient content candidates: complete the list with
    // explainable popularity ranking from real completed order data.
    if (recommendedProducts.length < safeLimit) {
      const needed = safeLimit - recommendedProducts.length;
      const alreadyIds = [...contextProductIds, ...recommendedProducts.map(item => item.id)];
      const excludeClause = alreadyIds.length ? `AND p.id NOT IN (${sqlNumberList(alreadyIds)})` : '';
      const popResult = await query(`
        SELECT TOP ${needed}
          p.id,
          p.name,
          p.slug,
          p.description,
          COALESCE(price.product_price, 0) AS price,
          badge.tag,
          p.material,
          p.fit,
          p.lining,
          p.hardware,
          p.origin,
          COALESCE(stock.stock_quantity, 0) AS stock_quantity,
          c.name AS category,
          c.slug AS catSlug,
          COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
          COALESCE(AVG(CAST(r.rating AS FLOAT)), 0) AS rating,
          COUNT(r.id) AS reviewCount,
          COALESCE(sales.sold_units, 0) AS sold_units
        FROM products p
        ${productBadgeJoin}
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
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN (
          SELECT product_id, image_url,
            ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
          FROM product_images
        ) img ON p.id = img.product_id AND img.rn = 1
        LEFT JOIN product_reviews r ON p.id = r.product_id
        WHERE p.is_active = 1
          AND COALESCE(c.is_active, 1) = 1
          AND COALESCE(stock.stock_quantity, 0) > 0
          ${excludeClause}
        GROUP BY
          p.id, p.name, p.slug, p.description, price.product_price, badge.tag,
          p.material, p.fit, p.lining, p.hardware, p.origin, p.created_at,
          stock.stock_quantity, c.name, c.slug, img.image_url, sales.sold_units
        ORDER BY sold_units DESC, rating DESC, p.created_at DESC
      `);

      const popularItems = popResult.recordset.map(item => ({
        ...item,
        recommendationReason: isPersonalized
          ? 'Được bổ sung từ các thiết kế đang được yêu thích và còn hàng'
          : 'Thiết kế đang được yêu thích và còn hàng tại AURALIE',
        isPersonalized: false
      }));
      recommendedProducts = [...recommendedProducts, ...popularItems];
    }

    return {
      items: recommendedProducts.slice(0, safeLimit),
      total: Math.min(recommendedProducts.length, safeLimit),
      mode: isPersonalized ? 'PERSONALIZED_HYBRID' : 'POPULARITY_TRENDING',
      contextProductCount: contextProductIds.length,
      signalTypes: [...new Set(contextProductIds.flatMap(id => [...(signals.get(id)?.sources || [])]))]
    };
  }

  static async collectContextSignals({ userId, sessionId, anonymousId, productId }) {
    const signals = new Map();
    const addSignal = (rawProductId, rawWeight, timestamp, source) => {
      const id = Number(rawProductId);
      const weight = Number(rawWeight);
      if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(weight) || weight <= 0) return;
      const current = signals.get(id) || { score: 0, lastInteraction: 0, sources: new Set() };
      current.score = Math.min(24, current.score + (weight * decayFor(timestamp)));
      current.lastInteraction = Math.max(current.lastInteraction, new Date(timestamp || 0).getTime() || 0);
      current.sources.add(source);
      signals.set(id, current);
    };

    if (productId) {
      addSignal(productId, 10, new Date(), 'product_detail');
      return signals;
    }

    if (!userId && !sessionId && !anonymousId) return signals;

    const identityWhere = `
      (@userId IS NOT NULL AND user_id = @userId)
      OR (@sessionId IS NOT NULL AND session_id = @sessionId)
      OR (@anonymousId IS NOT NULL AND anonymous_id = @anonymousId)
    `;
    const params = { userId: userId || null, sessionId: sessionId || null, anonymousId: anonymousId || null };
    const [events, interactions, wishlists, orders] = await Promise.all([
      query(`
        SELECT TOP 60 product_id, event_name, event_timestamp
        FROM user_events
        WHERE product_id IS NOT NULL
          AND event_timestamp >= DATEADD(day, -180, SYSUTCDATETIME())
          AND (${identityWhere})
        ORDER BY event_timestamp DESC
      `, params),
      query(`
        SELECT TOP 60 product_id, interaction_type, created_at
        FROM product_interactions
        WHERE product_id IS NOT NULL
          AND created_at >= DATEADD(day, -180, SYSUTCDATETIME())
          AND (${identityWhere})
        ORDER BY created_at DESC
      `, params),
      userId ? query(`
        SELECT TOP 30 product_id, created_at
        FROM wishlists
        WHERE user_id = @userId
        ORDER BY created_at DESC
      `, { userId }) : Promise.resolve({ recordset: [] }),
      userId ? query(`
        SELECT TOP 30 pv.product_id, MAX(o.created_at) AS created_at
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN product_variants pv ON pv.id = oi.variant_id
        WHERE o.user_id = @userId
          AND COALESCE(o.status, '') <> 'CANCELLED'
        GROUP BY pv.product_id
        ORDER BY MAX(o.created_at) DESC
      `, { userId }) : Promise.resolve({ recordset: [] })
    ]);

    for (const row of events.recordset) {
      addSignal(row.product_id, EVENT_WEIGHTS[String(row.event_name).toLowerCase()] || 1, row.event_timestamp, 'event');
    }
    for (const row of interactions.recordset) {
      addSignal(row.product_id, INTERACTION_WEIGHTS[String(row.interaction_type).toUpperCase()] || 1, row.created_at, 'interaction');
    }
    for (const row of wishlists.recordset) {
      addSignal(row.product_id, 4, row.created_at, 'wishlist');
    }
    for (const row of orders.recordset) {
      addSignal(row.product_id, 6, row.created_at, 'purchase');
    }

    return signals;
  }

  static async collectCollaborativeScores(contextProductIds) {
    const contextList = sqlNumberList(contextProductIds);
    const result = await query(`
      WITH context_actors AS (
        SELECT DISTINCT
          CASE
            WHEN user_id IS NOT NULL THEN CONCAT('u:', CONVERT(varchar(20), user_id))
            ELSE CONCAT('a:', anonymous_id)
          END AS actor_key
        FROM user_events
        WHERE product_id IN (${contextList})
          AND event_timestamp >= DATEADD(day, -180, SYSUTCDATETIME())
      ), candidate_events AS (
        SELECT
          e.product_id,
          CASE
            WHEN e.user_id IS NOT NULL THEN CONCAT('u:', CONVERT(varchar(20), e.user_id))
            ELSE CONCAT('a:', e.anonymous_id)
          END AS actor_key,
          CASE LOWER(e.event_name)
            WHEN 'purchase' THEN 6.0
            WHEN 'add_to_cart' THEN 4.0
            WHEN 'wishlist_add' THEN 4.0
            WHEN 'product_variant_select' THEN 2.5
            WHEN 'product_click' THEN 2.0
            WHEN 'product_share' THEN 2.0
            ELSE 1.0
          END AS event_weight
        FROM user_events e
        JOIN context_actors ca ON ca.actor_key = CASE
          WHEN e.user_id IS NOT NULL THEN CONCAT('u:', CONVERT(varchar(20), e.user_id))
          ELSE CONCAT('a:', e.anonymous_id)
        END
        WHERE e.product_id IS NOT NULL
          AND e.product_id NOT IN (${contextList})
          AND e.event_timestamp >= DATEADD(day, -180, SYSUTCDATETIME())
      )
      SELECT TOP 100
        product_id,
        SUM(event_weight) AS collaborative_score,
        COUNT(DISTINCT actor_key) AS peer_count
      FROM candidate_events
      GROUP BY product_id
      ORDER BY collaborative_score DESC, peer_count DESC
    `);
    return new Map(result.recordset.map(row => [
      Number(row.product_id),
      Number(row.collaborative_score || 0)
    ]));
  }
}

module.exports = RecommendationService;

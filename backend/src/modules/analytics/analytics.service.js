const { query } = require('../../config/db');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const { vietnamDateKey, vietnamIso } = require('../../utils/time');

function parseDateBoundary(dateStr, isEnd = false) {
  const clean = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const err = new Error('Định dạng ngày lọc không hợp lệ (cần YYYY-MM-DD).');
    err.statusCode = 400;
    throw err;
  }
  const iso = `${clean}T${isEnd ? '23:59:59.999' : '00:00:00.000'}+07:00`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    const err = new Error('Ngày lọc không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  return parsed;
}

function resolveAnalyticsWindow({ range, days, from, to } = {}) {
  if (from || to) {
    const now = new Date();
    const untilUtc = to ? parseDateBoundary(to, true) : now;
    const sinceUtc = from
      ? parseDateBoundary(from, false)
      : new Date(untilUtc.getTime() - 30 * 24 * 3600 * 1000);
    if (sinceUtc > untilUtc) {
      const err = new Error('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      err.statusCode = 400;
      throw err;
    }
    const diffHours = (untilUtc.getTime() - sinceUtc.getTime()) / 3600000;
    return {
      range: 'custom',
      label: `${from || '...'} → ${to || 'hôm nay'}`,
      sinceUtc,
      untilUtc,
      granularity: diffHours <= 48 ? 'hour' : 'day'
    };
  }

  const now = new Date();
  const cleanRange = String(range || '').toLowerCase();
  if (cleanRange === '15m') {
    return { range: '15m', label: '15 phút qua', sinceUtc: new Date(now.getTime() - 15 * 60 * 1000), untilUtc: now, granularity: 'minute5' };
  }
  if (cleanRange === '1h') {
    return { range: '1h', label: '1 giờ qua', sinceUtc: new Date(now.getTime() - 60 * 60 * 1000), untilUtc: now, granularity: 'minute10' };
  }
  if (cleanRange === 'today') {
    const vnNow = new Date(now.getTime() + 7 * 3600 * 1000);
    const vnDate = vnNow.toISOString().slice(0, 10);
    return { range: 'today', label: 'Hôm nay', sinceUtc: new Date(`${vnDate}T00:00:00+07:00`), untilUtc: now, granularity: 'hour' };
  }
  if (cleanRange === '7d') {
    return { range: '7d', label: '7 ngày qua', sinceUtc: new Date(now.getTime() - 7 * 24 * 3600 * 1000), untilUtc: now, granularity: 'day' };
  }
  if (cleanRange === '90d') {
    return { range: '90d', label: '90 ngày qua', sinceUtc: new Date(now.getTime() - 90 * 24 * 3600 * 1000), untilUtc: now, granularity: 'day' };
  }
  const parsedRangeDays = /^(\d+)d$/.test(cleanRange) ? Number(RegExp.$1) : null;
  const numDays = Math.min(365, Math.max(1, Number(days) || parsedRangeDays || 30));
  return {
    range: cleanRange || `${numDays}d`,
    label: `${numDays} ngày qua`,
    sinceUtc: new Date(now.getTime() - numDays * 24 * 3600 * 1000),
    untilUtc: now,
    granularity: numDays <= 2 ? 'hour' : 'day'
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str.trimStart()) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function normalizeCartSnapshot(rawJson) {
  if (!rawJson) return { items: [], itemCount: 0, totalValue: 0 };
  try {
    const parsed = JSON.parse(rawJson);
    const items = Array.isArray(parsed) ? parsed : [];
    let itemCount = 0;
    let totalValue = 0;
    for (const item of items) {
      const qty = Math.max(1, Number(item?.qty || item?.quantity || 1));
      const price = Math.max(0, Number(item?.price || item?.unit_price || 0));
      itemCount += qty;
      totalValue += qty * price;
    }
    return { items, itemCount, totalValue };
  } catch {
    return { items: [], itemCount: 0, totalValue: 0 };
  }
}

const REAL_EVENT_FILTER = (alias = 'ue') => `
  COALESCE(${alias}.page_url, '') NOT LIKE '%admin.html%'
  AND ${alias}.session_id NOT LIKE 'sess-test-%'
  AND ${alias}.anonymous_id NOT LIKE 'anon-test-%'
  AND (${alias}.user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM users u_adm JOIN roles r_adm ON u_adm.role_id = r_adm.id
    WHERE u_adm.id = ${alias}.user_id AND r_adm.role_name = 'ADMIN'
  ))
`;

const REAL_SESSION_FILTER = (alias = 'us') => `
  ${alias}.session_id NOT LIKE 'srv-order-%'
  AND ${alias}.session_id NOT LIKE 'sess-test-%'
  AND ${alias}.anonymous_id NOT LIKE 'anon-test-%'
  AND COALESCE(${alias}.landing_page, '') NOT LIKE '%admin.html%'
  AND (${alias}.user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM users u_adm JOIN roles r_adm ON u_adm.role_id = r_adm.id
    WHERE u_adm.id = ${alias}.user_id AND r_adm.role_name = 'ADMIN'
  ))
`;

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000';
const AI_INTERNAL_API_KEY = process.env.AI_INTERNAL_API_KEY || 'auralie_internal_ml_secret_2026';

async function callPythonAI(path, method = 'GET', body = null, timeoutMs = 15000, maxRetries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${AI_SERVICE_URL}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-API-Key': AI_INTERNAL_API_KEY
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data?.detail || `AI Service HTTP ${res.status}`);
        err.statusCode = res.status;
        // Không retry lỗi client 4xx (400, 401, 403, 404)
        if (res.status >= 400 && res.status < 500) {
          throw err;
        }
        throw err;
      }
      return data;
    } catch (err) {
      lastError = err;
      if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

class AnalyticsService {
  /**
   * Tổng hợp dữ liệu hành vi, đơn hàng hợp lệ và tồn kho mỗi ngày vào:
   * - ProductDailyMetrics
   * - ProductInventorySnapshots
   * - user_behavior_daily
   * Kèm phát hiện tăng/giảm bất thường (Anomaly Detection)
   */
  static async runDailyAggregation(targetDateStr = null) {
    const dateExpr = targetDateStr
      ? `'${targetDateStr}'`
      : `CAST(DATEADD(HOUR, 7, SYSUTCDATETIME()) AS DATE)`;

    // 1. Chụp tồn kho hiện tại vào ProductInventorySnapshots (idempotent MERGE)
    await query(`
      DECLARE @snapDate DATE = ${dateExpr};
      MERGE ProductInventorySnapshots AS target
      USING (
        SELECT p.id AS product_id, COALESCE(SUM(pv.stock_quantity), 0) AS stock_quantity
        FROM products p
        LEFT JOIN product_variants pv ON p.id = pv.product_id
        WHERE p.is_active = 1
        GROUP BY p.id
      ) AS src
      ON (target.product_id = src.product_id AND target.snapshot_date = @snapDate)
      WHEN MATCHED THEN
        UPDATE SET stock_quantity = src.stock_quantity, is_out_of_stock = CASE WHEN src.stock_quantity <= 0 THEN 1 ELSE 0 END
      WHEN NOT MATCHED THEN
        INSERT (product_id, snapshot_date, stock_quantity, is_out_of_stock)
        VALUES (src.product_id, @snapDate, src.stock_quantity, CASE WHEN src.stock_quantity <= 0 THEN 1 ELSE 0 END);
    `);

    // 2. Tổng hợp ProductDailyMetrics cho ngày target (kết hợp Orders hợp lệ + Events + Wishlists + Stock)
    await query(`
      DECLARE @mDate DATE = ${dateExpr};
      WITH SalesCTE AS (
        SELECT 
          pv.product_id,
          COUNT(DISTINCT o.id) AS total_orders,
          SUM(oi.quantity) AS total_units_sold,
          SUM(oi.quantity * oi.price) AS total_revenue
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        JOIN product_variants pv ON oi.variant_id = pv.id
        WHERE o.status IN ('CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED')
          AND (o.payment_method = 'COD' OR o.payment_status = 'PAID')
          AND CAST(DATEADD(HOUR, 7, o.created_at) AS DATE) = @mDate
        GROUP BY pv.product_id
      ),
      EventsCTE AS (
        SELECT 
          product_id,
          SUM(CASE WHEN event_name = 'product_view' THEN 1 ELSE 0 END) AS total_views,
          COUNT(DISTINCT CASE WHEN event_name = 'product_view' THEN anonymous_id END) AS unique_viewers,
          SUM(CASE WHEN event_name = 'search_result_click' THEN 1 ELSE 0 END) AS total_searches_clicked,
          SUM(CASE WHEN event_name = 'add_to_cart' THEN 1 ELSE 0 END) AS total_cart_adds,
          SUM(CASE WHEN event_name = 'wishlist_add' THEN 1 ELSE 0 END) AS total_wishlist_adds
        FROM user_events
        WHERE product_id IS NOT NULL
          AND CAST(DATEADD(HOUR, 7, event_timestamp) AS DATE) = @mDate
        GROUP BY product_id
      ),
      StockCTE AS (
        SELECT p.id AS product_id, MIN(pv.variant_price) AS product_price, COALESCE(SUM(pv.stock_quantity), 0) AS stock_qty
        FROM products p
        LEFT JOIN product_variants pv ON p.id = pv.product_id
        WHERE p.is_active = 1
        GROUP BY p.id
      )
      MERGE ProductDailyMetrics AS target
      USING (
        SELECT 
          st.product_id,
          @mDate AS metric_date,
          COALESCE(ev.total_views, 0) AS total_views,
          COALESCE(ev.unique_viewers, 0) AS unique_viewers,
          COALESCE(ev.total_searches_clicked, 0) AS total_searches_clicked,
          COALESCE(ev.total_cart_adds, 0) AS total_cart_adds,
          COALESCE(ev.total_wishlist_adds, 0) AS total_wishlist_adds,
          COALESCE(sa.total_orders, 0) AS total_orders,
          COALESCE(sa.total_units_sold, 0) AS total_units_sold,
          COALESCE(sa.total_revenue, 0) AS total_revenue,
          CASE WHEN COALESCE(ev.total_views, 0) > 0 
               THEN CAST(COALESCE(sa.total_orders, 0) AS DECIMAL(10,4)) / ev.total_views 
               ELSE 0 END AS conversion_rate,
          st.product_price AS current_price,
          st.stock_qty AS stock_quantity,
          CASE WHEN st.stock_qty <= 0 THEN 1 ELSE 0 END AS is_out_of_stock
        FROM StockCTE st
        LEFT JOIN EventsCTE ev ON st.product_id = ev.product_id
        LEFT JOIN SalesCTE sa ON st.product_id = sa.product_id
      ) AS src
      ON (target.product_id = src.product_id AND target.metric_date = src.metric_date)
      WHEN MATCHED THEN
        UPDATE SET
          total_views = src.total_views,
          unique_viewers = src.unique_viewers,
          total_searches_clicked = src.total_searches_clicked,
          total_cart_adds = src.total_cart_adds,
          total_wishlist_adds = src.total_wishlist_adds,
          total_orders = src.total_orders,
          total_units_sold = src.total_units_sold,
          total_revenue = src.total_revenue,
          conversion_rate = src.conversion_rate,
          current_price = src.current_price,
          stock_quantity = src.stock_quantity,
          is_out_of_stock = src.is_out_of_stock,
          updated_at = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (
          product_id, metric_date, total_views, unique_viewers, total_searches_clicked,
          total_cart_adds, total_wishlist_adds, total_orders, total_units_sold,
          total_revenue, conversion_rate, current_price, stock_quantity, is_out_of_stock
        )
        VALUES (
          src.product_id, src.metric_date, src.total_views, src.unique_viewers, src.total_searches_clicked,
          src.total_cart_adds, src.total_wishlist_adds, src.total_orders, src.total_units_sold,
          src.total_revenue, src.conversion_rate, src.current_price, src.stock_quantity, src.is_out_of_stock
        );
    `);

    // 3. Phát hiện bất thường tăng/giảm (SPIKE / DROP) so với trung bình 7 ngày trước
    await query(`
      DECLARE @mDate DATE = ${dateExpr};
      UPDATE pdm
      SET trend_anomaly_flag = CASE
        WHEN avg7.avg_views >= 5 AND pdm.total_views >= avg7.avg_views * 2.0 THEN 'SPIKE'
        WHEN avg7.avg_views >= 5 AND pdm.total_views <= avg7.avg_views * 0.3 THEN 'DROP'
        ELSE 'NORMAL'
      END
      FROM ProductDailyMetrics pdm
      CROSS APPLY (
        SELECT AVG(CAST(prev.total_views AS FLOAT)) AS avg_views
        FROM ProductDailyMetrics prev
        WHERE prev.product_id = pdm.product_id
          AND prev.metric_date >= DATEADD(DAY, -7, @mDate)
          AND prev.metric_date < @mDate
      ) avg7
      WHERE pdm.metric_date = @mDate;
    `);

    // 4. Tổng hợp user_behavior_daily
    await query(`
      DECLARE @bDate DATE = ${dateExpr};
      WITH ActorCTE AS (
        SELECT 
          CASE WHEN user_id IS NOT NULL THEN CONCAT('U:', user_id) ELSE CONCAT('A:', anonymous_id) END AS actor_key,
          MAX(user_id) AS user_id,
          MAX(anonymous_id) AS anonymous_id,
          SUM(CASE WHEN event_name = 'product_view' THEN 1 ELSE 0 END) AS total_product_views,
          SUM(CASE WHEN event_name = 'search' THEN 1 ELSE 0 END) AS total_searches,
          SUM(CASE WHEN event_name = 'add_to_cart' THEN 1 ELSE 0 END) AS total_cart_adds,
          SUM(CASE WHEN event_name = 'wishlist_add' THEN 1 ELSE 0 END) AS total_wishlist_adds,
          SUM(CASE WHEN event_name = 'purchase' THEN 1 ELSE 0 END) AS total_purchases
        FROM user_events
        WHERE CAST(DATEADD(HOUR, 7, event_timestamp) AS DATE) = @bDate
        GROUP BY CASE WHEN user_id IS NOT NULL THEN CONCAT('U:', user_id) ELSE CONCAT('A:', anonymous_id) END
      )
      MERGE user_behavior_daily AS target
      USING ActorCTE AS src
      ON (target.behavior_date = @bDate AND target.actor_key = src.actor_key)
      WHEN MATCHED THEN
        UPDATE SET
          total_product_views = src.total_product_views,
          total_searches = src.total_searches,
          total_cart_adds = src.total_cart_adds,
          total_wishlist_adds = src.total_wishlist_adds,
          total_purchases = src.total_purchases,
          updated_at = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (behavior_date, actor_key, user_id, anonymous_id, total_product_views, total_searches, total_cart_adds, total_wishlist_adds, total_purchases)
        VALUES (@bDate, src.actor_key, src.user_id, src.anonymous_id, src.total_product_views, src.total_searches, src.total_cart_adds, src.total_wishlist_adds, src.total_purchases);
    `);

    return { aggregated: true, date: targetDateStr || 'TODAY_VN' };
  }

  static async getBehaviorOverview({ range, days, from, to } = {}) {
    const win = resolveAnalyticsWindow({ range, days, from, to });
    const evFilter = REAL_EVENT_FILTER('ue');
    const sessFilter = REAL_SESSION_FILTER('us');

    const [evRes, sessRes, ordRes, activeRes, exitRes, abandonedRes] = await Promise.all([
      query(`
        SELECT
          COUNT(*) AS total_events,
          SUM(CASE WHEN ue.event_name = 'page_view' THEN 1 ELSE 0 END) AS total_page_views,
          COUNT(DISTINCT ue.anonymous_id) AS unique_visitors,
          COUNT(DISTINCT CASE WHEN ue.event_name = 'add_to_cart' THEN ue.session_id END) AS sessions_with_cart,
          COUNT(DISTINCT CASE WHEN ue.event_name = 'purchase' THEN ue.session_id END) AS sessions_with_purchase,
          SUM(CASE WHEN ue.event_name = 'product_view' THEN 1 ELSE 0 END) AS total_product_views,
          SUM(CASE WHEN ue.event_name = 'add_to_cart' THEN 1 ELSE 0 END) AS total_cart_adds,
          SUM(CASE WHEN ue.event_name = 'wishlist_add' THEN 1 ELSE 0 END) AS total_wishlist_adds,
          SUM(CASE WHEN ue.event_name IN ('search', 'search_no_result') THEN 1 ELSE 0 END) AS total_searches,
          SUM(CASE WHEN ue.event_name = 'checkout_start' THEN 1 ELSE 0 END) AS total_checkouts,
          SUM(CASE WHEN ue.event_name = 'purchase' THEN 1 ELSE 0 END) AS purchase_events
        FROM user_events ue
        WHERE ue.event_timestamp >= @sinceUtc
          AND ue.event_timestamp <= @untilUtc
          AND ${evFilter}
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT
          COUNT(*) AS total_sessions,
          AVG(CAST(DATEDIFF(SECOND, us.started_at, us.last_activity_at) AS FLOAT)) AS avg_duration_sec,
          COUNT(DISTINCT CASE WHEN prev_sess.cnt = 0 THEN us.anonymous_id END) AS new_visitors,
          COUNT(DISTINCT CASE WHEN prev_sess.cnt > 0 THEN us.anonymous_id END) AS returning_visitors,
          SUM(CASE WHEN COALESCE(ev_cnt.cnt, 0) <= 1 AND DATEDIFF(SECOND, us.started_at, us.last_activity_at) < 10 THEN 1 ELSE 0 END) AS bounced_sessions
        FROM user_sessions us
        CROSS APPLY (
          SELECT COUNT(*) AS cnt FROM user_sessions old_s
          WHERE old_s.anonymous_id = us.anonymous_id AND old_s.started_at < us.started_at
        ) prev_sess
        OUTER APPLY (
          SELECT COUNT(*) AS cnt
          FROM user_events ev_c
          WHERE ev_c.session_id = us.session_id AND ev_c.event_name <> 'page_exit'
        ) ev_cnt
        WHERE us.started_at >= @sinceUtc
          AND us.started_at <= @untilUtc
          AND ${sessFilter}
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT COUNT(*) AS valid_orders
        FROM orders o
        WHERE o.status IN ('CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED')
          AND (o.payment_method = 'COD' OR o.payment_status = 'PAID')
          AND o.created_at >= @sinceUtc
          AND o.created_at <= @untilUtc
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT
          COUNT(DISTINCT us.anonymous_id) AS active_visitors_5m,
          (SELECT COUNT(*) FROM user_events ue2 WHERE ue2.event_timestamp >= DATEADD(MINUTE, -5, SYSUTCDATETIME()) AND ${REAL_EVENT_FILTER('ue2')}) AS events_5m
        FROM user_sessions us
        WHERE us.last_activity_at >= DATEADD(MINUTE, -5, SYSUTCDATETIME())
          AND us.ended_at IS NULL
          AND ${sessFilter}
      `),
      query(`
        SELECT
          AVG(TRY_CAST(CASE WHEN ISJSON(ue.event_properties) = 1 THEN JSON_VALUE(ue.event_properties, '$.max_scroll_pct') END AS FLOAT)) AS avg_scroll_pct
        FROM user_events ue
        WHERE ue.event_name = 'page_exit'
          AND ue.event_timestamp >= @sinceUtc
          AND ue.event_timestamp <= @untilUtc
          AND ${evFilter}
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT id, cart_data_json
        FROM abandoned_carts
        WHERE status = N'PENDING'
          AND COALESCE(anonymous_id, '') NOT LIKE 'anon-test-%'
      `)
    ]);

    const ev = evRes.recordset[0] || {};
    const se = sessRes.recordset[0] || {};
    const act = activeRes.recordset[0] || {};
    const ex = exitRes.recordset[0] || {};
    const validOrders = Number(ordRes.recordset[0]?.valid_orders || 0);
    const uniqueVisitors = Number(ev.unique_visitors || 0);
    const totalSessions = Number(se.total_sessions || 0);
    const totalPageViews = Number(ev.total_page_views || 0);
    const prodViews = Number(ev.total_product_views || 0);
    const cartAdds = Number(ev.total_cart_adds || 0);
    const sessionsWithCart = Number(ev.sessions_with_cart || 0);
    const sessionsWithPurchase = Number(ev.sessions_with_purchase || 0);
    const events5m = Number(act.events_5m || 0);

    let openAbandonedCartsCount = 0;
    let openAbandonedCartValue = 0;
    for (const row of abandonedRes.recordset) {
      const snap = normalizeCartSnapshot(row.cart_data_json);
      if (snap.itemCount > 0) {
        openAbandonedCartsCount++;
        openAbandonedCartValue += snap.totalValue;
      }
    }

    const cartAbandonmentRate = sessionsWithCart > 0
      ? Number((Math.max(0, (sessionsWithCart - sessionsWithPurchase) / sessionsWithCart) * 100).toFixed(2))
      : 0;

    return {
      range: win.range,
      rangeLabel: win.label,
      sinceUtc: win.sinceUtc.toISOString(),
      untilUtc: win.untilUtc.toISOString(),
      totalEvents: Number(ev.total_events || 0),
      totalPageViews,
      totalSessions,
      uniqueVisitors,
      newVisitors: Number(se.new_visitors || 0),
      returningVisitors: Number(se.returning_visitors || 0),
      totalProductViews: prodViews,
      totalCartAdds: cartAdds,
      totalWishlistAdds: Number(ev.total_wishlist_adds || 0),
      totalSearches: Number(ev.total_searches || 0),
      validOrders,
      activeVisitors5m: Number(act.active_visitors_5m || 0),
      eventsLast5Min: events5m,
      eventsPerMinute: Number((events5m / 5).toFixed(1)),
      addToCartRate: prodViews > 0 ? Number(((cartAdds / prodViews) * 100).toFixed(2)) : 0,
      purchaseConversionRate: uniqueVisitors > 0 ? Number(Math.min(100, (validOrders / uniqueVisitors) * 100).toFixed(2)) : 0,
      cartAbandonmentRate,
      openAbandonedCartsCount,
      openAbandonedCartValue: Math.round(openAbandonedCartValue),
      bounceRate: totalSessions > 0 ? Number(((Number(se.bounced_sessions || 0) / totalSessions) * 100).toFixed(1)) : 0,
      avgPagesPerSession: totalSessions > 0 ? Number((totalPageViews / totalSessions).toFixed(2)) : 0,
      avgScrollDepthPct: ex.avg_scroll_pct !== null && ex.avg_scroll_pct !== undefined ? Math.round(Number(ex.avg_scroll_pct)) : 0,
      avgSessionDurationSec: Math.round(Number(se.avg_duration_sec || 0)),
      avgProductsViewed: uniqueVisitors > 0 ? Number((prodViews / uniqueVisitors).toFixed(2)) : 0
    };
  }

  static async getConversionFunnel({ range, days, from, to } = {}) {
    const win = resolveAnalyticsWindow({ range, days, from, to });
    const evFilter = REAL_EVENT_FILTER('ue');
    const evRes = await query(`
      SELECT
        COUNT(DISTINCT ue.session_id) AS website_visits,
        COUNT(DISTINCT CASE WHEN ue.event_name = 'product_view' THEN ue.session_id END) AS product_views,
        COUNT(DISTINCT CASE WHEN ue.event_name = 'add_to_cart' THEN ue.session_id END) AS add_to_cart,
        COUNT(DISTINCT CASE WHEN ue.event_name = 'checkout_start' THEN ue.session_id END) AS checkout_start,
        COUNT(DISTINCT CASE WHEN ue.event_name = 'purchase' THEN ue.session_id END) AS purchase_events
      FROM user_events ue
      WHERE ue.event_timestamp >= @sinceUtc
        AND ue.event_timestamp <= @untilUtc
        AND ${evFilter}
    `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc });
    const f = evRes.recordset[0] || {};
    const visits = Number(f.website_visits || 0);
    const views = Number(f.product_views || 0);
    const carts = Number(f.add_to_cart || 0);
    const checkouts = Number(f.checkout_start || 0);
    const purchases = Number(f.purchase_events || 0);
    const pct = (num, den) => (den > 0 ? Number(((num / den) * 100).toFixed(1)) : 0);
    const dropPct = (prev, next) => (prev > 0 ? Number(Math.max(0, ((prev - next) / prev) * 100).toFixed(1)) : 0);
    return {
      range: win.range,
      website_visits: visits,
      product_views: views,
      add_to_cart: carts,
      checkout_start: checkouts,
      purchase_events: purchases,
      rates: {
        visitToView: pct(views, visits),
        viewToCart: pct(carts, views),
        cartToCheckout: pct(checkouts, carts),
        checkoutToPurchase: pct(purchases, checkouts),
        overall: pct(purchases, visits)
      },
      dropOffs: {
        visitToViewDropPct: dropPct(visits, views),
        viewToCartDropPct: dropPct(views, carts),
        cartToCheckoutDropPct: dropPct(carts, checkouts),
        checkoutToPurchaseDropPct: dropPct(checkouts, purchases)
      }
    };
  }

  static async getBehaviorTimeline({ range, days, from, to } = {}) {
    const win = resolveAnalyticsWindow({ range, days, from, to });
    const evFilter = REAL_EVENT_FILTER('ue');
    const minuteStep = win.granularity === 'minute5' ? 5 : (win.granularity === 'minute10' ? 10 : null);
    const bucketExpr = minuteStep
      ? `CONVERT(char(16), DATEADD(MINUTE,
          (DATEDIFF(MINUTE, CONVERT(datetime2, '2000-01-01T00:00:00'), DATEADD(HOUR, 7, ue.event_timestamp)) / ${minuteStep}) * ${minuteStep},
          CONVERT(datetime2, '2000-01-01T00:00:00')), 120)`
      : win.granularity === 'hour'
      ? `CONVERT(char(13), DATEADD(HOUR, 7, ue.event_timestamp), 120) + ':00'`
      : `CONVERT(char(10), DATEADD(HOUR, 7, ue.event_timestamp), 23)`;

    const res = await query(`
      SELECT
        ${bucketExpr} AS bucket,
        SUM(CASE WHEN ue.event_name = 'page_view' THEN 1 ELSE 0 END) AS page_views,
        SUM(CASE WHEN ue.event_name = 'product_view' THEN 1 ELSE 0 END) AS product_views,
        SUM(CASE WHEN ue.event_name = 'add_to_cart' THEN 1 ELSE 0 END) AS add_to_cart,
        SUM(CASE WHEN ue.event_name = 'checkout_start' THEN 1 ELSE 0 END) AS checkout_starts,
        SUM(CASE WHEN ue.event_name = 'purchase' THEN 1 ELSE 0 END) AS purchases,
        COUNT(DISTINCT ue.anonymous_id) AS unique_visitors
      FROM user_events ue
      WHERE ue.event_timestamp >= @sinceUtc
        AND ue.event_timestamp <= @untilUtc
        AND ${evFilter}
      GROUP BY ${bucketExpr}
      ORDER BY bucket ASC
    `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc });

    return {
      range: win.range,
      granularity: win.granularity,
      series: res.recordset
    };
  }

  static async getAudienceBreakdown({ range, days, from, to, page = 1, limit = 10 } = {}) {
    const win = resolveAnalyticsWindow({ range, days, from, to });
    const pg = parsePagination({ page, limit }, 10, 100);
    const sessFilter = REAL_SESSION_FILTER('us');
    const evFilter = REAL_EVENT_FILTER('ue');

    const [deviceRes, browserRes, osRes, sourceRes, pagesCountRes, pagesRes] = await Promise.all([
      query(`
        SELECT
          COALESCE(NULLIF(UPPER(us.device_type), ''), 'OTHER') AS label,
          COUNT(*) AS sessions,
          COUNT(DISTINCT us.anonymous_id) AS visitors,
          SUM(conv.has_purchase) AS converted_sessions
        FROM user_sessions us
        OUTER APPLY (
          SELECT CASE WHEN EXISTS (
            SELECT 1 FROM user_events pe WHERE pe.session_id = us.session_id AND pe.event_name = 'purchase'
          ) THEN 1 ELSE 0 END AS has_purchase
        ) conv
        WHERE us.started_at >= @sinceUtc AND us.started_at <= @untilUtc AND ${sessFilter}
        GROUP BY COALESCE(NULLIF(UPPER(us.device_type), ''), 'OTHER')
        ORDER BY sessions DESC
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT TOP 8
          COALESCE(NULLIF(us.browser, ''), 'Other') AS label,
          COUNT(*) AS sessions
        FROM user_sessions us
        WHERE us.started_at >= @sinceUtc AND us.started_at <= @untilUtc AND ${sessFilter}
        GROUP BY COALESCE(NULLIF(us.browser, ''), 'Other')
        ORDER BY sessions DESC
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT TOP 8
          COALESCE(NULLIF(us.operating_system, ''), 'Other') AS label,
          COUNT(*) AS sessions
        FROM user_sessions us
        WHERE us.started_at >= @sinceUtc AND us.started_at <= @untilUtc AND ${sessFilter}
        GROUP BY COALESCE(NULLIF(us.operating_system, ''), 'Other')
        ORDER BY sessions DESC
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT TOP 10
          COALESCE(NULLIF(us.traffic_source, ''), CASE WHEN NULLIF(us.utm_source, '') IS NOT NULL THEN CONCAT('Campaign (', us.utm_source, ')') ELSE 'Direct' END) AS label,
          COUNT(*) AS sessions,
          SUM(conv.has_purchase) AS converted_sessions
        FROM user_sessions us
        OUTER APPLY (
          SELECT CASE WHEN EXISTS (
            SELECT 1 FROM user_events pe WHERE pe.session_id = us.session_id AND pe.event_name = 'purchase'
          ) THEN 1 ELSE 0 END AS has_purchase
        ) conv
        WHERE us.started_at >= @sinceUtc AND us.started_at <= @untilUtc AND ${sessFilter}
        GROUP BY COALESCE(NULLIF(us.traffic_source, ''), CASE WHEN NULLIF(us.utm_source, '') IS NOT NULL THEN CONCAT('Campaign (', us.utm_source, ')') ELSE 'Direct' END)
        ORDER BY sessions DESC
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT COUNT(*) AS total
        FROM (
          SELECT COALESCE(NULLIF(ue.page_url, ''), '/') AS page_url
          FROM user_events ue
          WHERE ue.event_name = 'page_view'
            AND ue.event_timestamp >= @sinceUtc
            AND ue.event_timestamp <= @untilUtc
            AND ${evFilter}
          GROUP BY COALESCE(NULLIF(ue.page_url, ''), '/')
        ) grouped_pages
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT
          COALESCE(NULLIF(ue.page_url, ''), '/') AS page_url,
          COUNT(*) AS page_views,
          COUNT(DISTINCT ue.anonymous_id) AS unique_visitors,
          ROUND(AVG(TRY_CAST(CASE WHEN ex.event_properties IS NOT NULL AND ISJSON(ex.event_properties) = 1 THEN JSON_VALUE(ex.event_properties, '$.duration_sec') END AS FLOAT)), 0) AS avg_duration_sec,
          ROUND(AVG(TRY_CAST(CASE WHEN ex.event_properties IS NOT NULL AND ISJSON(ex.event_properties) = 1 THEN JSON_VALUE(ex.event_properties, '$.max_scroll_pct') END AS FLOAT)), 0) AS avg_scroll_pct
        FROM user_events ue
        LEFT JOIN user_events ex
          ON ex.session_id = ue.session_id
          AND ex.event_name = 'page_exit'
          AND COALESCE(NULLIF(ex.page_url, ''), '/') = COALESCE(NULLIF(ue.page_url, ''), '/')
        WHERE ue.event_name = 'page_view'
          AND ue.event_timestamp >= @sinceUtc
          AND ue.event_timestamp <= @untilUtc
          AND ${evFilter}
        GROUP BY COALESCE(NULLIF(ue.page_url, ''), '/')
        ORDER BY page_views DESC, unique_visitors DESC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc, offset: pg.offset, limit: pg.limit })
    ]);

    const totalPagesCount = Number(pagesCountRes.recordset[0]?.total || 0);
    return {
      range: win.range,
      devices: deviceRes.recordset,
      browsers: browserRes.recordset,
      operatingSystems: osRes.recordset,
      trafficSources: sourceRes.recordset,
      topPages: pagesRes.recordset,
      pagesPagination: buildPaginationMeta(totalPagesCount, pg.page, pg.limit)
    };
  }

  static async getSearchAnalytics({ range, days, from, to, page = 1, zeroPage = 1, limit = 10 } = {}) {
    const win = resolveAnalyticsWindow({ range, days, from, to });
    const topPg = parsePagination({ page, limit }, 10, 100);
    const zeroPg = parsePagination({ page: zeroPage, limit }, 10, 100);

    const baseFilter = `
      sh.created_at >= @sinceUtc
      AND sh.created_at <= @untilUtc
      AND LEN(LTRIM(RTRIM(sh.keyword))) > 0
      AND sh.session_id NOT LIKE 'sess-test-%'
      AND sh.anonymous_id NOT LIKE 'anon-test-%'
      AND (sh.user_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM users u_adm JOIN roles r_adm ON u_adm.role_id = r_adm.id
        WHERE u_adm.id = sh.user_id AND r_adm.role_name = 'ADMIN'
      ))
    `;

    const [topCountRes, topRes, noCountRes, noRes] = await Promise.all([
      query(`
        SELECT COUNT(*) AS total
        FROM (
          SELECT sh.keyword
          FROM user_search_history sh
          WHERE ${baseFilter} AND sh.clicked_product_id IS NULL
          GROUP BY sh.keyword
        ) kw
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT
          sh.keyword,
          SUM(CASE WHEN sh.clicked_product_id IS NULL THEN 1 ELSE 0 END) AS search_count,
          SUM(CASE WHEN sh.clicked_product_id IS NOT NULL THEN 1 ELSE 0 END) AS click_count,
          AVG(CASE WHEN sh.clicked_product_id IS NULL THEN CAST(sh.result_count AS FLOAT) END) AS avg_results
        FROM user_search_history sh
        WHERE ${baseFilter}
        GROUP BY sh.keyword
        HAVING SUM(CASE WHEN sh.clicked_product_id IS NULL THEN 1 ELSE 0 END) > 0
        ORDER BY search_count DESC, click_count DESC, sh.keyword ASC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc, offset: topPg.offset, limit: topPg.limit }),
      query(`
        SELECT COUNT(*) AS total
        FROM (
          SELECT sh.keyword
          FROM user_search_history sh
          WHERE ${baseFilter} AND sh.clicked_product_id IS NULL AND sh.result_count = 0
          GROUP BY sh.keyword
        ) kw0
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc }),
      query(`
        SELECT sh.keyword, COUNT(*) AS miss_count
        FROM user_search_history sh
        WHERE ${baseFilter} AND sh.clicked_product_id IS NULL AND sh.result_count = 0
        GROUP BY sh.keyword
        ORDER BY miss_count DESC, sh.keyword ASC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc, offset: zeroPg.offset, limit: zeroPg.limit })
    ]);

    const topKeywords = topRes.recordset.map(row => {
      const searches = Number(row.search_count || 0);
      const clicks = Number(row.click_count || 0);
      return {
        ...row,
        search_count: searches,
        click_count: clicks,
        ctr_pct: searches > 0 ? Number(((clicks / searches) * 100).toFixed(1)) : 0,
        avg_results: row.avg_results !== null && row.avg_results !== undefined ? Math.round(Number(row.avg_results)) : 0
      };
    });

    return {
      range: win.range,
      topKeywords,
      noResultKeywords: noRes.recordset,
      pagination: buildPaginationMeta(Number(topCountRes.recordset[0]?.total || 0), topPg.page, topPg.limit),
      noResultPagination: buildPaginationMeta(Number(noCountRes.recordset[0]?.total || 0), zeroPg.page, zeroPg.limit)
    };
  }

  static async getTopBehaviorProducts({ range, days, from, to, page = 1, limit = 10 } = {}) {
    const win = resolveAnalyticsWindow({ range, days, from, to });
    const pg = parsePagination({ page, limit }, 10, 100);
    const evFilter = REAL_EVENT_FILTER('ue');

    const countRes = await query(`SELECT COUNT(*) AS total FROM products WHERE is_active = 1`);
    const total = Number(countRes.recordset[0]?.total || 0);

    const res = await query(`
      WITH EventsCTE AS (
        SELECT
          ue.product_id,
          SUM(CASE WHEN ue.event_name = 'product_view' THEN 1 ELSE 0 END) AS views,
          COUNT(DISTINCT CASE WHEN ue.event_name = 'product_view' THEN ue.anonymous_id END) AS unique_viewers,
          SUM(CASE WHEN ue.event_name = 'add_to_cart' THEN 1 ELSE 0 END) AS cart_adds
        FROM user_events ue
        WHERE ue.product_id IS NOT NULL
          AND ue.event_timestamp >= @sinceUtc
          AND ue.event_timestamp <= @untilUtc
          AND ${evFilter}
        GROUP BY ue.product_id
      ),
      SalesCTE AS (
        SELECT
          pv.product_id,
          SUM(oi.quantity) AS units_sold,
          SUM(oi.quantity * oi.price) AS revenue
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        JOIN product_variants pv ON oi.variant_id = pv.id
        WHERE o.status IN ('CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED')
          AND (o.payment_method = 'COD' OR o.payment_status = 'PAID')
          AND o.created_at >= @sinceUtc
          AND o.created_at <= @untilUtc
        GROUP BY pv.product_id
      ),
      WishlistCTE AS (
        SELECT product_id, COUNT(*) AS wishlist_count
        FROM wishlists
        GROUP BY product_id
      ),
      LatestMetricCTE AS (
        SELECT product_id, trend_anomaly_flag,
          ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY metric_date DESC) AS rn
        FROM ProductDailyMetrics
      )
      SELECT
        p.id AS product_id,
        p.name,
        c.name AS category_name,
        COALESCE(ev.views, 0) AS views,
        COALESCE(ev.unique_viewers, 0) AS unique_viewers,
        COALESCE(ev.cart_adds, 0) AS cart_adds,
        COALESCE(wl.wishlist_count, 0) AS wishlist_count,
        COALESCE(sa.units_sold, 0) AS units_sold,
        COALESCE(sa.revenue, 0) AS revenue,
        lm.trend_anomaly_flag
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN EventsCTE ev ON ev.product_id = p.id
      LEFT JOIN SalesCTE sa ON sa.product_id = p.id
      LEFT JOIN WishlistCTE wl ON wl.product_id = p.id
      LEFT JOIN LatestMetricCTE lm ON lm.product_id = p.id AND lm.rn = 1
      WHERE p.is_active = 1
      ORDER BY COALESCE(ev.views, 0) DESC, COALESCE(ev.cart_adds, 0) DESC, COALESCE(sa.units_sold, 0) DESC, p.id ASC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, { sinceUtc: win.sinceUtc, untilUtc: win.untilUtc, offset: pg.offset, limit: pg.limit });

    const items = res.recordset.map(row => {
      const views = Number(row.views || 0);
      const carts = Number(row.cart_adds || 0);
      const sold = Number(row.units_sold || 0);
      return {
        ...row,
        views,
        cart_adds: carts,
        units_sold: sold,
        revenue: Number(row.revenue || 0),
        view_to_cart_rate: views > 0 ? Number(((carts / views) * 100).toFixed(1)) : 0,
        conversion_rate: views > 0 ? Number(Math.min(100, (sold / views) * 100).toFixed(1)) : 0
      };
    });

    return {
      range: win.range,
      items,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  static async getAbandonedCarts({ page = 1, limit = 10, status = 'PENDING', search = '' } = {}) {
    const pg = parsePagination({ page, limit }, 10, 100);
    const cleanStatus = String(status || 'PENDING').trim().toUpperCase();
    const allowedStatuses = new Set(['ALL', 'PENDING', 'NOTIFIED', 'RECOVERED', 'EXPIRED']);
    if (!allowedStatuses.has(cleanStatus)) {
      const err = new Error('Trạng thái lọc giỏ hàng bỏ quên không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    const cleanSearch = String(search || '').trim().slice(0, 100);
    const whereClauses = ["COALESCE(ac.anonymous_id, '') NOT LIKE 'anon-test-%'"];
    const params = { offset: pg.offset, limit: pg.limit };
    if (cleanStatus !== 'ALL') {
      whereClauses.push('ac.status = @status');
      params.status = cleanStatus;
    }
    if (cleanSearch) {
      whereClauses.push('(u.full_name LIKE @search OR ac.user_email LIKE @search OR u.email LIKE @search OR ac.anonymous_id LIKE @search)');
      params.search = `%${cleanSearch}%`;
    }
    const whereSql = whereClauses.join(' AND ');

    const [countRes, rowsRes, summaryRes] = await Promise.all([
      query(`
        SELECT COUNT(*) AS total
        FROM abandoned_carts ac
        LEFT JOIN users u ON u.id = ac.user_id
        WHERE ${whereSql}
      `, params),
      query(`
        SELECT
          ac.id, ac.user_id, COALESCE(ac.user_email, u.email) AS user_email,
          u.full_name, u.phone, u.vip_tier,
          ac.anonymous_id, ac.session_id, ac.cart_data_json,
          ac.abandoned_at, ac.reminder_sent_count, ac.last_notified_at,
          ac.coupon_code_offered, ac.status,
          DATEDIFF(MINUTE, ac.abandoned_at, SYSUTCDATETIME()) AS idle_minutes
        FROM abandoned_carts ac
        LEFT JOIN users u ON u.id = ac.user_id
        WHERE ${whereSql}
        ORDER BY ac.abandoned_at DESC, ac.id DESC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `, params),
      query(`
        SELECT status, COUNT(*) AS cnt
        FROM abandoned_carts
        WHERE COALESCE(anonymous_id, '') NOT LIKE 'anon-test-%'
        GROUP BY status
      `)
    ]);

    const items = rowsRes.recordset.map(row => {
      const snap = normalizeCartSnapshot(row.cart_data_json);
      return {
        id: row.id,
        user_id: row.user_id,
        user_name: row.full_name || null,
        user_email: row.user_email || null,
        phone: row.phone || null,
        vip_tier: row.vip_tier || null,
        anonymous_id: row.anonymous_id,
        session_id: row.session_id,
        abandoned_at: row.abandoned_at,
        idle_minutes: Math.max(0, Number(row.idle_minutes || 0)),
        status: row.status,
        coupon_code_offered: row.coupon_code_offered,
        reminder_sent_count: Number(row.reminder_sent_count || 0),
        item_count: snap.itemCount,
        total_value: Math.round(snap.totalValue),
        items: snap.items.slice(0, 5)
      };
    });

    const statusCounts = { PENDING: 0, NOTIFIED: 0, RECOVERED: 0, EXPIRED: 0 };
    for (const s of summaryRes.recordset) {
      statusCounts[s.status] = Number(s.cnt || 0);
    }

    return {
      items,
      summary: statusCounts,
      pagination: buildPaginationMeta(Number(countRes.recordset[0]?.total || 0), pg.page, pg.limit)
    };
  }

  static async getRealtimeSnapshot({ page = 1, limit = 10, eventName = '', search = '' } = {}) {
    const pg = parsePagination({ page, limit }, 10, 100);
    const evFilter = REAL_EVENT_FILTER('ue');
    const sessFilter = REAL_SESSION_FILTER('us');

    const whereClauses = [evFilter];
    const params = { offset: pg.offset, limit: pg.limit };
    const cleanEvent = String(eventName || '').trim();
    if (cleanEvent && cleanEvent !== 'ALL') {
      whereClauses.push('ue.event_name = @eventName');
      params.eventName = cleanEvent.slice(0, 80);
    }
    const cleanSearch = String(search || '').trim();
    if (cleanSearch) {
      whereClauses.push(`(
        u.full_name LIKE @search OR p.name LIKE @search OR ue.page_url LIKE @search
        OR ue.anonymous_id LIKE @search OR ue.event_properties LIKE @search
      )`);
      params.search = `%${cleanSearch.slice(0, 100)}%`;
    }
    const feedWhereSql = whereClauses.join(' AND ');

    const [activeRes, feedCountRes, recentEventsRes, activePagesRes, activeSessionsRes] = await Promise.all([
      query(`
        SELECT
          (SELECT COUNT(DISTINCT us.anonymous_id)
           FROM user_sessions us
           WHERE us.last_activity_at >= DATEADD(MINUTE, -5, SYSUTCDATETIME())
             AND us.ended_at IS NULL AND ${sessFilter}) AS active_visitors_5m,
          (SELECT COUNT(*)
           FROM user_events ue
           WHERE ue.event_timestamp >= DATEADD(MINUTE, -5, SYSUTCDATETIME())
             AND ${evFilter}) AS events_5m
      `),
      query(`
        SELECT COUNT(*) AS total
        FROM user_events ue
        LEFT JOIN users u ON u.id = ue.user_id
        LEFT JOIN products p ON p.id = ue.product_id
        WHERE ${feedWhereSql}
      `, params),
      query(`
        SELECT
          ue.id, ue.event_id, ue.event_name, ue.user_id, u.full_name AS user_name,
          ue.anonymous_id, ue.session_id, ue.product_id, p.name AS product_name,
          ue.page_url, ue.device_type, ue.browser, ue.event_properties, ue.event_timestamp
        FROM user_events ue
        LEFT JOIN users u ON u.id = ue.user_id
        LEFT JOIN products p ON p.id = ue.product_id
        WHERE ${feedWhereSql}
        ORDER BY ue.event_timestamp DESC, ue.id DESC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `, params),
      query(`
        SELECT TOP 5
          COALESCE(ue.page_url, '/') AS page_url,
          COUNT(*) AS hits
        FROM user_events ue
        WHERE ue.event_timestamp >= DATEADD(MINUTE, -15, SYSUTCDATETIME())
          AND ue.event_name = 'page_view'
          AND ${evFilter}
        GROUP BY COALESCE(ue.page_url, '/')
        ORDER BY hits DESC
      `),
      query(`
        SELECT TOP 10
          us.session_id, us.user_id, u.full_name AS user_name, us.anonymous_id,
          us.device_type, us.browser, us.traffic_source, us.landing_page, us.started_at, us.last_activity_at,
          DATEDIFF(SECOND, us.last_activity_at, SYSUTCDATETIME()) AS idle_seconds
        FROM user_sessions us
        LEFT JOIN users u ON u.id = us.user_id
        WHERE us.last_activity_at >= DATEADD(MINUTE, -5, SYSUTCDATETIME())
          AND us.ended_at IS NULL
          AND ${sessFilter}
        ORDER BY us.last_activity_at DESC
      `)
    ]);

    const act = activeRes.recordset[0] || {};
    const events5m = Number(act.events_5m || 0);
    const totalFeed = Number(feedCountRes.recordset[0]?.total || 0);
    return {
      activeVisitors5m: Number(act.active_visitors_5m || 0),
      eventsLast5Min: events5m,
      eventsPerMinute: Number((events5m / 5).toFixed(1)),
      activePages: activePagesRes.recordset,
      activeSessions: activeSessionsRes.recordset,
      recentEvents: recentEventsRes.recordset,
      pagination: buildPaginationMeta(totalFeed, pg.page, pg.limit),
      serverTime: vietnamIso()
    };
  }

  static async exportBehaviorReportCsv({ range, days, from, to } = {}) {
    const [overview, funnel, timeline, audience, topProducts, searchData] = await Promise.all([
      this.getBehaviorOverview({ range, days, from, to }),
      this.getConversionFunnel({ range, days, from, to }),
      this.getBehaviorTimeline({ range, days, from, to }),
      this.getAudienceBreakdown({ range, days, from, to, page: 1, limit: 10 }),
      this.getTopBehaviorProducts({ range, days, from, to, page: 1, limit: 100 }),
      this.getSearchAnalytics({ range, days, from, to, page: 1, zeroPage: 1, limit: 50 })
    ]);

    const lines = [
      ['BAO CAO PHAN TICH HANH VI KHACH HANG - AURALIE'].map(escapeCsvCell).join(','),
      ['Khoang thoi gian', overview.rangeLabel, 'Tu', overview.sinceUtc, 'Den', overview.untilUtc].map(escapeCsvCell).join(','),
      '',
      ['1. CHI SO TONG QUAN', 'Gia tri'].map(escapeCsvCell).join(','),
      ['Tong su kien', overview.totalEvents].map(escapeCsvCell).join(','),
      ['Luot xem trang', overview.totalPageViews].map(escapeCsvCell).join(','),
      ['Tong phien truy cap', overview.totalSessions].map(escapeCsvCell).join(','),
      ['Khach duy nhat', overview.uniqueVisitors].map(escapeCsvCell).join(','),
      ['Khach moi / Quay lai', `${overview.newVisitors} / ${overview.returningVisitors}`].map(escapeCsvCell).join(','),
      ['Xem san pham', overview.totalProductViews].map(escapeCsvCell).join(','),
      ['Them vao gio hang', overview.totalCartAdds].map(escapeCsvCell).join(','),
      ['Ty le them gio (%)', overview.addToCartRate].map(escapeCsvCell).join(','),
      ['Ty le bo quen gio (%)', overview.cartAbandonmentRate].map(escapeCsvCell).join(','),
      ['Ty le thoat / Bounce (%)', overview.bounceRate].map(escapeCsvCell).join(','),
      ['Do cuon trang TB (%)', overview.avgScrollDepthPct].map(escapeCsvCell).join(','),
      ['Thoi gian phien TB (giay)', overview.avgSessionDurationSec].map(escapeCsvCell).join(','),
      ['Don hang hop le', overview.validOrders].map(escapeCsvCell).join(','),
      ['Ty le chuyen doi mua (%)', overview.purchaseConversionRate].map(escapeCsvCell).join(','),
      '',
      ['2. PHEU CHUYEN DOI THEO PHIEN', 'So phien', 'Ty le dat (%)', 'Roi bo (%)'].map(escapeCsvCell).join(','),
      ['Truy cap website', funnel.website_visits, 100, 0].map(escapeCsvCell).join(','),
      ['Xem san pham', funnel.product_views, funnel.rates.visitToView, funnel.dropOffs.visitToViewDropPct].map(escapeCsvCell).join(','),
      ['Them gio hang', funnel.add_to_cart, funnel.rates.viewToCart, funnel.dropOffs.viewToCartDropPct].map(escapeCsvCell).join(','),
      ['Bat dau thanh toan', funnel.checkout_start, funnel.rates.cartToCheckout, funnel.dropOffs.cartToCheckoutDropPct].map(escapeCsvCell).join(','),
      ['Dat hang thanh cong', funnel.purchase_events, funnel.rates.checkoutToPurchase, funnel.dropOffs.checkoutToPurchaseDropPct].map(escapeCsvCell).join(','),
      '',
      ['3. XU HUONG THEO THOI GIAN', 'Xem trang', 'Xem SP', 'Them gio', 'Checkout', 'Mua hang', 'Khach duy nhat'].map(escapeCsvCell).join(','),
      ...timeline.series.map(r => [r.bucket, r.page_views, r.product_views, r.add_to_cart, r.checkout_starts, r.purchases, r.unique_visitors].map(escapeCsvCell).join(',')),
      '',
      ['4. NGUON TRUY CAP & THIET BI', 'Loai', 'So phien', 'Phien co mua hang'].map(escapeCsvCell).join(','),
      ...audience.devices.map(d => ['Thiet bi', d.label, d.sessions, d.converted_sessions || 0].map(escapeCsvCell).join(',')),
      ...audience.trafficSources.map(s => ['Nguon', s.label, s.sessions, s.converted_sessions || 0].map(escapeCsvCell).join(',')),
      '',
      ['5. TOP SAN PHAM TUONG TAC', 'Danh muc', 'Luot xem', 'Them gio', 'Yeu thich', 'Da ban', 'CVR (%)', 'Doanh thu'].map(escapeCsvCell).join(','),
      ...topProducts.items.map(p => [p.name, p.category_name || '', p.views, p.cart_adds, p.wishlist_count, p.units_sold, p.conversion_rate, p.revenue].map(escapeCsvCell).join(',')),
      '',
      ['6. TU KHOA TIM KIEM', 'So luot tim', 'Luot click SP', 'CTR (%)', 'KQ TB'].map(escapeCsvCell).join(','),
      ...searchData.topKeywords.map(k => [k.keyword, k.search_count, k.click_count, k.ctr_pct, k.avg_results].map(escapeCsvCell).join(','))
    ];

    return {
      filename: `Bao_cao_hanh_vi_AURALIE_${overview.range}_${vietnamDateKey()}.csv`,
      csv: '\uFEFF' + lines.join('\r\n')
    };
  }

  static async getCustomerJourney(userId, filters = {}) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));
    const offset = (page - 1) * limit;

    const customerRes = await query(`
      SELECT id, full_name, email, phone, vip_tier, created_at
      FROM users
      WHERE id = @userId
    `, { userId });
    const customer = customerRes.recordset[0] || null;
    if (!customer) {
      return { customer: null };
    }

    const summary = await query(`
      SELECT
        COUNT(*) AS total_events,
        COUNT(DISTINCT session_id) AS total_sessions,
        SUM(CASE WHEN event_name = 'page_view' THEN 1 ELSE 0 END) AS pages_viewed,
        SUM(CASE WHEN event_name = 'product_view' THEN 1 ELSE 0 END) AS products_viewed,
        SUM(CASE WHEN event_name = 'add_to_cart' THEN 1 ELSE 0 END) AS cart_adds,
        SUM(CASE WHEN event_name IN ('search', 'search_no_result') THEN 1 ELSE 0 END) AS searches,
        SUM(CASE WHEN event_name = 'purchase' THEN 1 ELSE 0 END) AS purchases,
        MAX(event_timestamp) AS last_event_at
      FROM user_events
      WHERE user_id = @userId
    `, { userId });

    const orderAggRes = await query(`
      SELECT
        COUNT(*) AS all_orders,
        SUM(CASE WHEN status <> 'CANCELLED' THEN 1 ELSE 0 END) AS active_orders,
        SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_orders,
        COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN total_amount ELSE 0 END), 0) AS total_spent
      FROM orders
      WHERE user_id = @userId
    `, { userId });

    const whereClauses = ['e.user_id = @userId'];
    const params = { userId, offset, limit };
    if (filters.eventName) {
      whereClauses.push('e.event_name = @eventName');
      params.eventName = String(filters.eventName).slice(0, 64);
    }
    if (filters.sessionId) {
      whereClauses.push('e.session_id = @sessionId');
      params.sessionId = String(filters.sessionId).slice(0, 128);
    }
    if (filters.productId) {
      whereClauses.push('e.product_id = @productId');
      params.productId = Number(filters.productId);
    }
    if (filters.from) {
      const fromStr = /^\d{4}-\d{2}-\d{2}$/.test(String(filters.from).trim())
        ? `${String(filters.from).trim()}T00:00:00+07:00`
        : filters.from;
      const fromDate = new Date(fromStr);
      if (!Number.isNaN(fromDate.getTime())) {
        whereClauses.push('e.event_timestamp >= @fromDate');
        params.fromDate = fromDate;
      }
    }
    if (filters.to) {
      const toStr = /^\d{4}-\d{2}-\d{2}$/.test(String(filters.to).trim())
        ? `${String(filters.to).trim()}T23:59:59.999+07:00`
        : filters.to;
      const toDate = new Date(toStr);
      if (!Number.isNaN(toDate.getTime())) {
        whereClauses.push('e.event_timestamp <= @toDate');
        params.toDate = toDate;
      }
    }
    const whereSql = whereClauses.join(' AND ');

    const countRes = await query(`SELECT COUNT(*) AS total FROM user_events e WHERE ${whereSql}`, params);
    const total = Number(countRes.recordset[0]?.total || 0);

    const eventsRes = await query(`
      SELECT
        e.id, e.event_id, e.event_name, e.session_id, e.product_id, p.name AS product_name,
        e.category_id, e.event_timestamp, e.page_url, e.device_type, e.browser, e.event_properties
      FROM user_events e
      LEFT JOIN products p ON p.id = e.product_id
      WHERE ${whereSql}
      ORDER BY e.event_timestamp DESC, e.id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, params);

    const sessionsRes = await query(`
      SELECT TOP 30
        us.session_id,
        us.device_type,
        us.browser,
        us.operating_system AS os,
        us.landing_page,
        us.started_at,
        us.last_activity_at,
        COALESCE(ev.page_views_count, 0) AS page_views_count,
        COALESCE(ev.events_count, 0) AS events_count
      FROM user_sessions us
      OUTER APPLY (
        SELECT
          COUNT(*) AS events_count,
          SUM(CASE WHEN e.event_name = 'page_view' THEN 1 ELSE 0 END) AS page_views_count
        FROM user_events e
        WHERE e.session_id = us.session_id AND e.user_id = @userId
      ) ev
      WHERE us.user_id = @userId
      ORDER BY us.started_at DESC
    `, { userId });

    const orders = await query(`
      SELECT TOP 15 id, order_code, total_amount, status, payment_status, created_at
      FROM orders
      WHERE user_id = @userId
      ORDER BY created_at DESC
    `, { userId });

    const searchesRes = await query(`
      SELECT TOP 15 keyword, result_count, created_at
      FROM user_search_history
      WHERE user_id = @userId
      ORDER BY created_at DESC
    `, { userId });

    const topProductsRes = await query(`
      SELECT TOP 5
        p.id AS product_id,
        p.name AS product_name,
        SUM(CASE WHEN e.event_name = 'product_view' THEN 1 ELSE 0 END) AS view_count,
        SUM(CASE WHEN e.event_name = 'add_to_cart' THEN 1 ELSE 0 END) AS cart_count,
        MAX(e.event_timestamp) AS last_seen_at
      FROM user_events e
      JOIN products p ON p.id = e.product_id
      WHERE e.user_id = @userId AND e.product_id IS NOT NULL
      GROUP BY p.id, p.name
      ORDER BY (SUM(CASE WHEN e.event_name = 'add_to_cart' THEN 2 ELSE 1 END)) DESC, MAX(e.event_timestamp) DESC
    `, { userId });

    const abandonedRes = await query(`
      SELECT TOP 1 cart_data_json, abandoned_at
      FROM abandoned_carts
      WHERE user_id = @userId AND status = 'PENDING'
      ORDER BY abandoned_at DESC
    `, { userId });

    let abandonedCartItems = [];
    if (abandonedRes.recordset[0]?.cart_data_json) {
      try {
        const parsed = JSON.parse(abandonedRes.recordset[0].cart_data_json);
        if (Array.isArray(parsed)) abandonedCartItems = parsed;
      } catch {}
    }

    const s = summary.recordset[0] || {};
    const oa = orderAggRes.recordset[0] || {};
    const activeOrders = Number(oa.active_orders || 0);
    const totalEvents = Number(s.total_events || 0);
    const productsViewed = Number(s.products_viewed || 0);
    const cartAdds = Number(s.cart_adds || 0);
    return {
      customer,
      summary: {
        total_events: totalEvents,
        total_sessions: Math.max(Number(s.total_sessions || 0), sessionsRes.recordset.length),
        pages_viewed: Number(s.pages_viewed || 0),
        products_viewed: productsViewed,
        cart_adds: cartAdds,
        searches: Number(s.searches || 0),
        purchases: Math.max(Number(s.purchases || 0), activeOrders),
        total_orders: Number(oa.all_orders || 0),
        active_orders: activeOrders,
        cancelled_orders: Number(oa.cancelled_orders || 0),
        total_spent: Number(oa.total_spent || 0),
        last_event_at: s.last_event_at || null,
        abandoned_cart_count: abandonedCartItems.reduce((sum, it) => sum + (Number(it.qty) || 1), 0)
      },
      sessions: sessionsRes.recordset,
      events: eventsRes.recordset,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      },
      recentOrders: orders.recordset,
      recentSearches: searchesRes.recordset,
      topProducts: topProductsRes.recordset,
      abandonedCart: {
        items: abandonedCartItems.slice(0, 5),
        abandonedAt: abandonedRes.recordset[0]?.abandoned_at || null
      }
    };
  }

  // ====================================================================
  // AI DEMAND FORECASTING & LIFECYCLE ENDPOINTS
  // ====================================================================
  static async getCachedForecasts(days = 7, {
    page,
    limit,
    search = '',
    trend = '',
    lowStockOnly = false,
    highDemandOnly = false
  } = {}) {
    const horizon = [7, 14, 30].includes(Number(days)) ? Number(days) : 7;
    const pg = parsePagination({ page, limit }, 10, 100);
    const latestRes = await query(`SELECT TOP 1 forecast_base_date FROM ProductForecasts ORDER BY forecast_base_date DESC`);
    if (!latestRes.recordset.length) {
      return {
        forecastBaseDate: null,
        horizonDays: horizon,
        summary: { totalProducts: 0, upCount: 0, downCount: 0, lowStockCount: 0, highDemandCount: 0, criticalStockCount: 0 },
        items: [],
        pagination: buildPaginationMeta(0, pg.page, pg.limit)
      };
    }
    const baseDate = latestRes.recordset[0].forecast_base_date;
    const normalizedTrend = String(trend || '').trim().toUpperCase();
    const normalizedSearch = String(search || '').trim().slice(0, 100);
    const filters = [];
    if (lowStockOnly) filters.push('pf.low_stock_risk = 1');
    if (highDemandOnly) filters.push('pf.demand_score >= 70');
    if (['UP', 'DOWN', 'STABLE'].includes(normalizedTrend)) filters.push('pf.trend_direction = @trend');
    if (normalizedSearch) filters.push('p.name LIKE @search');
    const extraWhere = filters.length ? ` AND ${filters.join(' AND ')}` : '';
    const filterParams = {
      ...(normalizedTrend ? { trend: normalizedTrend } : {}),
      ...(normalizedSearch ? { search: `%${normalizedSearch}%` } : {})
    };

    const summaryRes = await query(`
      SELECT
        COUNT(*) AS total_products,
        SUM(CASE WHEN pf.trend_direction = 'UP' THEN 1 ELSE 0 END) AS up_count,
        SUM(CASE WHEN pf.trend_direction = 'DOWN' THEN 1 ELSE 0 END) AS down_count,
        SUM(CASE WHEN pf.low_stock_risk = 1 THEN 1 ELSE 0 END) AS low_stock_count,
        SUM(CASE WHEN pf.demand_score >= 70 THEN 1 ELSE 0 END) AS high_demand_count,
        SUM(CASE WHEN pf.low_stock_risk = 1 AND pf.stock_pressure_score >= 80 THEN 1 ELSE 0 END) AS critical_stock_count
      FROM ProductForecasts pf
      JOIN products p ON p.id = pf.product_id
      WHERE pf.forecast_base_date = @baseDate AND pf.horizon_days = @horizon${extraWhere}
    `, { baseDate, horizon, ...filterParams });
    const sumRow = summaryRes.recordset[0] || {};
    const total = Number(sumRow.total_products || 0);

    const itemsRes = await query(`
      SELECT 
        pf.product_id,
        p.name AS product_name,
        c.name AS category_name,
        COALESCE((SELECT TOP 1 image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_thumbnail DESC, pi.id ASC), 'assets/card_1.jpg') AS image_url,
        COALESCE((SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE pv.product_id = p.id), 0) AS current_stock,
        COALESCE((
          SELECT SUM(oi.quantity)
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          JOIN product_variants pv ON oi.variant_id = pv.id
          WHERE pv.product_id = p.id
            AND o.status IN ('CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED')
            AND (o.payment_method = 'COD' OR o.payment_status = 'PAID')
            AND o.created_at >= DATEADD(DAY, -7, SYSUTCDATETIME())
        ), 0) AS sales_last_7d,
        pf.forecast_base_date,
        pf.horizon_days,
        pf.target_date_end,
        CAST(pf.predicted_quantity AS FLOAT) AS predicted_quantity,
        CAST(pf.confidence_low AS FLOAT) AS confidence_low,
        CAST(pf.confidence_high AS FLOAT) AS confidence_high,
        pf.trend_direction,
        CAST(pf.growth_rate_percent AS FLOAT) AS growth_rate_percent,
        pf.recommended_restock_qty,
        pf.low_stock_risk,
        CAST(pf.demand_score AS FLOAT) AS demand_score,
        CAST(pf.behavior_score AS FLOAT) AS behavior_score,
        CAST(pf.stock_pressure_score AS FLOAT) AS stock_pressure_score,
        pf.alert_reason,
        pf.model_version
      FROM ProductForecasts pf
      JOIN products p ON pf.product_id = p.id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE pf.forecast_base_date = @baseDate AND pf.horizon_days = @horizon${extraWhere}
      ORDER BY pf.demand_score DESC, pf.predicted_quantity DESC, pf.product_id ASC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, { baseDate, horizon, offset: pg.offset, limit: pg.limit, ...filterParams });

    return {
      forecastBaseDate: baseDate,
      horizonDays: horizon,
      summary: {
        totalProducts: total,
        upCount: Number(sumRow.up_count || 0),
        downCount: Number(sumRow.down_count || 0),
        lowStockCount: Number(sumRow.low_stock_count || 0),
        highDemandCount: Number(sumRow.high_demand_count || 0),
        criticalStockCount: Number(sumRow.critical_stock_count || 0)
      },
      items: itemsRes.recordset,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  static async getProductForecastDetail(productId) {
    const forecasts = await query(`
      SELECT TOP 3 horizon_days, forecast_base_date, target_date_end,
             CAST(predicted_quantity AS FLOAT) AS predicted_quantity,
             CAST(confidence_low AS FLOAT) AS confidence_low,
             CAST(confidence_high AS FLOAT) AS confidence_high,
             trend_direction, CAST(growth_rate_percent AS FLOAT) AS growth_rate_percent,
             recommended_restock_qty, low_stock_risk,
             CAST(demand_score AS FLOAT) AS demand_score,
             CAST(behavior_score AS FLOAT) AS behavior_score,
             CAST(stock_pressure_score AS FLOAT) AS stock_pressure_score,
             alert_reason, model_version
      FROM ProductForecasts
      WHERE product_id = @productId
      ORDER BY forecast_base_date DESC, horizon_days ASC
    `, { productId });

    const history = await query(`
      SELECT TOP 30 metric_date, total_views, total_cart_adds, total_wishlist_adds,
             total_units_sold, CAST(total_revenue AS FLOAT) AS total_revenue,
             CAST(conversion_rate AS FLOAT) AS conversion_rate, stock_quantity, trend_anomaly_flag
      FROM ProductDailyMetrics
      WHERE product_id = @productId
      ORDER BY metric_date DESC
    `, { productId });

    return {
      forecasts: forecasts.recordset,
      dailyHistory: history.recordset.reverse()
    };
  }

  static async getModelPerformance() {
    const versions = await query(`
      SELECT id, model_version, model_type, training_date, dataset_start_date, dataset_end_date,
             train_metrics_json, val_metrics_json, test_metrics_json, status, is_production, notes
      FROM MLModelVersions
      ORDER BY training_date DESC
    `);

    const logs = await query(`
      SELECT TOP 15 run_id, trigger_type, model_version, status, dataset_rows,
             CAST(mae AS FLOAT) AS mae, CAST(rmse AS FLOAT) AS rmse,
             CAST(wape AS FLOAT) AS wape, CAST(forecast_bias AS FLOAT) AS forecast_bias,
             promoted, message, started_at
      FROM MLTrainingLogs
      ORDER BY started_at DESC
    `);

    const alerts = await query(`
      SELECT TOP 15 id, alert_type, severity, product_id, model_version,
             CAST(metric_value AS FLOAT) AS metric_value, CAST(threshold_value AS FLOAT) AS threshold_value,
             message, is_resolved, created_at
      FROM MLMonitoringAlerts
      ORDER BY is_resolved ASC, created_at DESC
    `);

    const evalComparison = await query(`
      SELECT TOP 20 pf.product_id, p.name AS product_name, pf.forecast_base_date, pf.horizon_days,
             CAST(pf.predicted_quantity AS FLOAT) AS predicted_quantity, pf.actual_quantity,
             CAST(pf.abs_error AS FLOAT) AS abs_error, pf.model_version, pf.evaluated_at
      FROM ProductForecasts pf
      JOIN products p ON pf.product_id = p.id
      WHERE pf.evaluated_at IS NOT NULL
      ORDER BY pf.evaluated_at DESC
    `);

    return {
      versions: versions.recordset,
      logs: logs.recordset,
      alerts: alerts.recordset,
      predictionVsActual: evalComparison.recordset
    };
  }

  static async rollbackModelVersion(targetVersion) {
    const check = await query(`SELECT model_version, status FROM MLModelVersions WHERE model_version = @ver`, { ver: targetVersion });
    if (!check.recordset.length) {
      const err = new Error(`Không tìm thấy model version "${targetVersion}"`);
      err.statusCode = 404;
      throw err;
    }

    await query(`
      UPDATE MLModelVersions SET is_production = 0, status = CASE WHEN is_production = 1 THEN 'ROLLED_BACK' ELSE status END, updated_at = SYSUTCDATETIME() WHERE is_production = 1;
      UPDATE MLModelVersions SET is_production = 1, status = 'ACTIVE', updated_at = SYSUTCDATETIME() WHERE model_version = @ver;
    `, { ver: targetVersion });

    return { rolledBackTo: targetVersion };
  }

  static async triggerPythonTrain(triggerType = 'MANUAL') {
    return callPythonAI('/api/ml/train', 'POST', { trigger_type: triggerType, force: false }, 30000);
  }

  static async triggerPythonPredict() {
    return callPythonAI('/api/ml/predict', 'POST', {}, 25000);
  }

  static async triggerPythonEvaluate() {
    return callPythonAI('/api/ml/evaluate', 'POST', {}, 20000);
  }
}

module.exports = AnalyticsService;


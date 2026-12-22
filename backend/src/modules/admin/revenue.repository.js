const { query } = require('../../config/db');
const { periodExpressions } = require('./report-period');
const { buildPaginationMeta } = require('../../utils/pagination');

const revenueOrders = "o.status = 'COMPLETED' AND (o.payment_status IN ('PAID', 'REFUNDED') OR (o.payment_method = 'COD' AND o.payment_status = 'UNPAID'))";

// Refunds are recognized on the refund date, even for orders completed before the filter range.
const orderDetailSql = `
  ;WITH sales AS (
    SELECT id, SUM(revenue) AS booked, MAX(created_at) AS completed_at
    FROM #Revenue GROUP BY id
  ), refunds AS (
    SELECT rr.order_id, SUM(rr.amount) AS deducted, MAX(COALESCE(rr.refunded_at, rr.requested_at)) AS last_refund
    FROM dbo.refund_records rr
    JOIN orders o ON o.id = rr.order_id AND o.status = 'COMPLETED'
    LEFT JOIN order_items oi ON oi.id = rr.order_item_id
    LEFT JOIN product_variants pv ON pv.id = oi.variant_id
    WHERE rr.status = 'CONFIRMED'
      AND (@from IS NULL OR COALESCE(rr.refunded_at, rr.requested_at) >= CONVERT(date, @from))
      AND (@to IS NULL OR CAST(COALESCE(rr.refunded_at, rr.requested_at) AS date) <= CONVERT(date, @to))
      AND (@productId IS NULL OR pv.product_id = @productId)
    GROUP BY rr.order_id
  )
  SELECT o.id, o.order_code, s.completed_at, r.last_refund,
    COALESCE(s.booked, 0) AS booked, COALESCE(r.deducted, 0) AS deducted
  INTO #OrderDetails
  FROM sales s FULL JOIN refunds r ON r.order_id = s.id
  JOIN orders o ON o.id = COALESCE(s.id, r.order_id);
  SELECT COUNT(*) AS total FROM #OrderDetails;
  SELECT * FROM #OrderDetails ORDER BY COALESCE(completed_at, last_refund) DESC, id DESC
  OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
`;

async function revenueReport({ period = 'month', from, to, productId } = {}, detailPage = null) {
  const validDay = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && Number(value.slice(0, 4)) >= 1753;
  };
  const product = productId ? Number(productId) : null;
  if (!Object.hasOwn(periodExpressions, period) || (from !== undefined && !validDay(from)) ||
      (to !== undefined && !validDay(to)) || (from && to && from > to) ||
      (product !== null && (!Number.isInteger(product) || product < 1 || product > 2147483647))) {
    const error = new Error('Khoảng thời gian hoặc sản phẩm lọc không hợp lệ.');
    error.statusCode = 400;
    throw error;
  }
  const periodSql = periodExpressions[period]('created_at');
  const result = await query(`
    WITH booked AS (
      SELECT o.id, o.user_id,
        COALESCE(u.full_name, N'Khách vãng lai') AS customer_name,
        u.email AS customer_email,
        COALESCE(u.phone, o.phone_number) AS customer_phone,
        COALESCE(o.completed_at, o.created_at) AS created_at, o.total_amount,
        line.product_id, line.product_name, line.category, line.quantity, line.gross,
        SUM(line.gross) OVER (PARTITION BY o.id) AS gross_total
      FROM orders o
      LEFT JOIN users u ON u.id = o.user_id
      OUTER APPLY (
        SELECT p.id AS product_id, COALESCE(oi.product_name, p.name, N'Sản phẩm cũ') AS product_name,
          COALESCE(c.name, N'Chưa phân loại') AS category, oi.quantity,
          CAST(oi.price * oi.quantity AS decimal(19,4)) AS gross
        FROM order_items oi
        LEFT JOIN product_variants v ON v.id = oi.variant_id
        LEFT JOIN products p ON p.id = v.product_id
        LEFT JOIN categories c ON c.id = p.category_id
        WHERE oi.order_id = o.id
      ) line
      WHERE ${revenueOrders}
        AND (@from IS NULL OR COALESCE(o.completed_at, o.created_at) >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(COALESCE(o.completed_at, o.created_at) AS date) <= CONVERT(date, @to))
    )
    SELECT id, user_id, customer_name, customer_email, customer_phone, created_at, product_id, product_name, COALESCE(category, N'Chưa phân loại') AS category,
      quantity, CASE WHEN gross IS NULL THEN total_amount
        WHEN gross_total > 0 THEN CAST(total_amount * CAST(gross / gross_total AS decimal(19,10)) AS decimal(19,4))
        ELSE 0 END AS revenue
    INTO #Revenue
    FROM booked WHERE @productId IS NULL OR product_id = @productId;

    SELECT CONVERT(char(10), ${periodSql}, 23) AS period, ROUND(SUM(revenue),0) AS revenue,
      COUNT(DISTINCT id) AS order_count, COALESCE(SUM(quantity),0) AS units
    FROM #Revenue GROUP BY ${periodSql} ORDER BY period;

    SELECT product_id, product_name, COALESCE(SUM(quantity),0) AS units, ROUND(SUM(revenue),0) AS revenue
    FROM #Revenue GROUP BY product_id, product_name ORDER BY revenue DESC;

    SELECT category, ROUND(SUM(revenue), 0) AS revenue
    FROM #Revenue GROUP BY category ORDER BY revenue DESC;

    SELECT user_id, customer_name, customer_email, customer_phone,
      COUNT(DISTINCT id) AS order_count, COALESCE(SUM(quantity),0) AS units,
      ROUND(SUM(revenue),0) AS revenue
    FROM #Revenue
    GROUP BY user_id, customer_name, customer_email, customer_phone
    ORDER BY revenue DESC;

    SELECT DISTINCT p.id, p.name FROM products p
    JOIN product_variants v ON v.product_id = p.id JOIN order_items i ON i.variant_id = v.id
    JOIN orders o ON o.id = i.order_id
    WHERE ${revenueOrders} ORDER BY p.name;
    ${detailPage ? orderDetailSql : ''}
  `, { from: from ?? null, to: to ?? null, productId: product,
    ...(detailPage && { offset: detailPage.offset, limit: detailPage.limit }) });
  const [timeline, products, categories, customers, options, counts, rows] = result.recordsets;
  const orderDetail = detailPage ? {
    rows, pagination: buildPaginationMeta(counts[0].total, detailPage.page, detailPage.limit)
  } : undefined;
  return { timeline, products, categories, customers, options, orderDetail };
}

module.exports = { revenueReport, revenueOrders };

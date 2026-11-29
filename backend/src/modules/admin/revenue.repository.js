const { query } = require('../../config/db');

const revenueOrders = "o.status <> 'CANCELLED' AND (o.payment_status = 'PAID' OR (o.status = 'COMPLETED' AND o.payment_method = 'COD' AND o.payment_status = 'UNPAID'))";
const periods = {
  day: 'CAST(created_at AS date)',
  month: 'DATEFROMPARTS(YEAR(created_at), MONTH(created_at), 1)',
  quarter: 'DATEFROMPARTS(YEAR(created_at), (DATEPART(quarter, created_at)-1)*3+1, 1)',
  year: 'DATEFROMPARTS(YEAR(created_at), 1, 1)'
};

async function revenueReport({ period = 'month', from, to, productId } = {}) {
  const validDay = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && Number(value.slice(0, 4)) >= 1753;
  };
  const product = productId ? Number(productId) : null;
  if (!Object.hasOwn(periods, period) || (from !== undefined && !validDay(from)) ||
      (to !== undefined && !validDay(to)) || (from && to && from > to) ||
      (product !== null && (!Number.isInteger(product) || product < 1 || product > 2147483647))) {
    const error = new Error('Khoảng thời gian hoặc sản phẩm lọc không hợp lệ.');
    error.statusCode = 400;
    throw error;
  }
  const result = await query(`
    WITH booked AS (
      SELECT o.id, o.created_at, o.total_amount,
        line.product_id, line.product_name, line.category, line.quantity, line.gross,
        SUM(line.gross) OVER (PARTITION BY o.id) AS gross_total
      FROM orders o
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
        AND (@from IS NULL OR o.created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(o.created_at AS date) <= CONVERT(date, @to))
    )
    SELECT id, created_at, product_id, product_name, COALESCE(category, N'Chưa phân loại') AS category,
      quantity, CASE WHEN gross IS NULL THEN total_amount
        WHEN gross_total > 0 THEN CAST(total_amount * CAST(gross / gross_total AS decimal(19,10)) AS decimal(19,4))
        ELSE 0 END AS revenue
    INTO #Revenue
    FROM booked WHERE @productId IS NULL OR product_id = @productId;

    SELECT CONVERT(char(10), ${periods[period]}, 23) AS period, ROUND(SUM(revenue),0) AS revenue,
      COUNT(DISTINCT id) AS order_count, COALESCE(SUM(quantity),0) AS units
    FROM #Revenue GROUP BY ${periods[period]} ORDER BY period;

    SELECT product_id, product_name, COALESCE(SUM(quantity),0) AS units, ROUND(SUM(revenue),0) AS revenue
    FROM #Revenue GROUP BY product_id, product_name ORDER BY revenue DESC;

    SELECT category, ROUND(SUM(revenue), 0) AS revenue
    FROM #Revenue GROUP BY category ORDER BY revenue DESC;

    SELECT DISTINCT p.id, p.name FROM products p
    JOIN product_variants v ON v.product_id = p.id JOIN order_items i ON i.variant_id = v.id
    JOIN orders o ON o.id = i.order_id
    WHERE ${revenueOrders} ORDER BY p.name;
  `, { from: from ?? null, to: to ?? null, productId: product });
  const [timeline, products, categories, options] = result.recordsets;
  return { timeline, products, categories, options };
}

module.exports = { revenueReport, revenueOrders };

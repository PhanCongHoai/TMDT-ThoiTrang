const { sql, poolPromise, query } = require('../../config/db');
const { revenueReport, revenueOrders } = require('./revenue.repository');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const OrderRepository = require('../orders/orders.repository');

const { periodExpressions: PERIOD_EXPRESSIONS } = require('./report-period');

function createHttpError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function isValidDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && Number(value.slice(0, 4)) >= 1753;
}

function parsePositiveInt(value, label = 'ID') {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 2147483647) {
    throw createHttpError(`${label} không hợp lệ.`);
  }
  return num;
}

function validateReportFilters({ period = 'month', from, to, productId } = {}) {
  if (!Object.hasOwn(PERIOD_EXPRESSIONS, period)) {
    throw createHttpError('Chọn kỳ tổng hợp theo ngày, tuần, tháng, quý hoặc năm.');
  }
  if (from !== undefined && from !== '' && !isValidDay(from)) {
    throw createHttpError('Ngày bắt đầu (from) không đúng định dạng YYYY-MM-DD.');
  }
  if (to !== undefined && to !== '' && !isValidDay(to)) {
    throw createHttpError('Ngày kết thúc (to) không đúng định dạng YYYY-MM-DD.');
  }
  if (from && to && from > to) {
    throw createHttpError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
  }
  const product = parsePositiveInt(productId, 'Mã sản phẩm');
  return {
    period,
    from: from || null,
    to: to || null,
    productId: product
  };
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvLines(rows) {
  return rows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
}

class AdminReportsRepository {
  /**
   * 1. Báo cáo Dòng tiền theo ngày thu / hoàn thực tế (Cash Flow)
   */
  static async getCashFlowReport({ period = 'month', from, to, method, type = 'ALL', page, limit } = {}) {
    const filters = validateReportFilters({ period, from, to });
    const pg = parsePagination({ page, limit }, 10, 100);
    const allowedMethods = ['SEPAY_QR', 'COD'];
    const cleanMethod = method ? String(method).trim().toUpperCase() : null;
    if (cleanMethod && !allowedMethods.includes(cleanMethod)) {
      throw createHttpError('Phương thức thanh toán lọc không hợp lệ.');
    }
    const cleanType = String(type || 'ALL').trim().toUpperCase();
    if (!['ALL', 'IN', 'REFUND'].includes(cleanType)) {
      throw createHttpError('Loại dòng tiền lọc không hợp lệ (ALL, IN, REFUND).');
    }

    const periodExpr = PERIOD_EXPRESSIONS[filters.period]('occurred_at');
    const result = await query(`
      WITH CashEntries AS (
        -- Tiền thu thực tế từ bảng payment_transactions
        SELECT
          pt.paid_at AS occurred_at,
          N'IN' AS entry_type,
          pt.payment_method,
          o.order_code,
          pt.transaction_code,
          pt.amount,
          pt.status AS entry_status,
          N'PAYMENT_TRANSACTION' AS source_table
        FROM payment_transactions pt
        JOIN orders o ON o.id = pt.order_id
        WHERE pt.status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')

        UNION ALL

        -- Tiền thu từ đơn COD đã COMPLETED hoặc đơn PAID cũ chưa kịp ghi vào payment_transactions
        SELECT
          COALESCE(o.paid_at, o.completed_at, o.created_at) AS occurred_at,
          N'IN' AS entry_type,
          o.payment_method,
          o.order_code,
          CONCAT(N'ORD-', o.order_code) AS transaction_code,
          o.total_amount AS amount,
          N'SUCCESS_INFERRED' AS entry_status,
          N'ORDERS_FALLBACK' AS source_table
        FROM orders o
        WHERE (o.payment_status IN ('PAID', 'REFUNDED') OR (o.status = 'COMPLETED' AND o.payment_method = 'COD'))
          AND o.total_amount > 0
          AND NOT EXISTS (
            SELECT 1 FROM payment_transactions pt
            WHERE pt.order_id = o.id AND pt.status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')
          )

        UNION ALL

        -- Tiền hoàn đã xác nhận
        SELECT
          rr.refunded_at AS occurred_at,
          N'REFUND' AS entry_type,
          COALESCE(pt.payment_method, o.payment_method) AS payment_method,
          o.order_code,
          rr.refund_code AS transaction_code,
          rr.amount,
          rr.status AS entry_status,
          N'REFUND_RECORD' AS source_table
        FROM refund_records rr
        JOIN orders o ON o.id = rr.order_id
        LEFT JOIN payment_transactions pt ON pt.id = rr.payment_transaction_id
        WHERE rr.status = 'CONFIRMED'
      )
      SELECT occurred_at, entry_type, payment_method, order_code, transaction_code, amount, entry_status, source_table
      INTO #CashFlow
      FROM CashEntries
      WHERE (@from IS NULL OR occurred_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(occurred_at AS date) <= CONVERT(date, @to))
        AND (@method IS NULL OR payment_method = @method)
        AND (@type = 'ALL' OR entry_type = @type);

      SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'IN' THEN amount ELSE 0 END), 0) AS cash_in,
        COALESCE(SUM(CASE WHEN entry_type = 'REFUND' THEN amount ELSE 0 END), 0) AS cash_out,
        COALESCE(SUM(CASE WHEN entry_type = 'IN' THEN amount ELSE -amount END), 0) AS net_cash_flow,
        COUNT(CASE WHEN entry_type = 'IN' THEN 1 END) AS in_count,
        COUNT(CASE WHEN entry_type = 'REFUND' THEN 1 END) AS refund_count
      FROM #CashFlow;

      SELECT
        CONVERT(char(10), ${periodExpr}, 23) AS period,
        ROUND(COALESCE(SUM(CASE WHEN entry_type = 'IN' THEN amount ELSE 0 END), 0), 0) AS cash_in,
        ROUND(COALESCE(SUM(CASE WHEN entry_type = 'REFUND' THEN amount ELSE 0 END), 0), 0) AS cash_out,
        ROUND(COALESCE(SUM(CASE WHEN entry_type = 'IN' THEN amount ELSE -amount END), 0), 0) AS net_cash_flow,
        COUNT(CASE WHEN entry_type = 'IN' THEN 1 END) AS in_count,
        COUNT(CASE WHEN entry_type = 'REFUND' THEN 1 END) AS refund_count
      FROM #CashFlow
      GROUP BY ${periodExpr}
      ORDER BY period;

      SELECT
        payment_method,
        ROUND(COALESCE(SUM(CASE WHEN entry_type = 'IN' THEN amount ELSE 0 END), 0), 0) AS cash_in,
        ROUND(COALESCE(SUM(CASE WHEN entry_type = 'REFUND' THEN amount ELSE 0 END), 0), 0) AS cash_out,
        COUNT(*) AS tx_count
      FROM #CashFlow
      GROUP BY payment_method
      ORDER BY cash_in DESC;

      SELECT
        occurred_at, entry_type, payment_method, order_code, transaction_code, amount, entry_status, source_table
      FROM #CashFlow
      ORDER BY occurred_at DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `, {
      from: filters.from,
      to: filters.to,
      method: cleanMethod,
      type: cleanType,
      offset: pg.offset,
      limit: pg.limit
    });

    const [summaryRow] = result.recordsets[0];
    const totalEntries = Number(summaryRow?.in_count || 0) + Number(summaryRow?.refund_count || 0);
    return {
      filters: { ...filters, method: cleanMethod, type: cleanType },
      summary: {
        cashIn: Number(summaryRow?.cash_in || 0),
        cashOut: Number(summaryRow?.cash_out || 0),
        netCashFlow: Number(summaryRow?.net_cash_flow || 0),
        inCount: Number(summaryRow?.in_count || 0),
        refundCount: Number(summaryRow?.refund_count || 0)
      },
      timeline: result.recordsets[1],
      byMethod: result.recordsets[2],
      entries: result.recordsets[3],
      pagination: buildPaginationMeta(totalEntries, pg.page, pg.limit)
    };
  }

  /**
   * 2. Đối soát SePay và tiền chưa khớp (Payment Reconciliation)
   */
  static async getPaymentReconciliation({ status = 'ALL', from, to, page, limit } = {}) {
    const filters = validateReportFilters({ period: 'day', from, to });
    const pg = parsePagination({ page, limit }, 10, 100);
    const allowedStatuses = ['ALL', 'MATCHED', 'UNDERPAID', 'OVERPAID', 'LATE', 'EXPIRED', 'PENDING', 'UNMATCHED'];
    const cleanStatus = String(status || 'ALL').trim().toUpperCase();
    if (!allowedStatuses.includes(cleanStatus)) {
      throw createHttpError('Trạng thái đối soát lọc không hợp lệ.');
    }

    const result = await query(`
      WITH SessionAgg AS (
        SELECT
          s.code AS reference_code,
          s.order_id,
          o.order_code,
          s.created_at,
          s.expires_at,
          s.expired,
          s.total_amount AS expected_amount,
          COALESCE(SUM(t.amount), 0) AS received_amount,
          COUNT(t.transaction_code) AS transfer_count,
          MAX(CAST(t.late AS INT)) AS has_late_transfer,
          STRING_AGG(t.transaction_code, ', ') AS transaction_codes,
          N'SEPAY_SESSION' AS record_source
        FROM dbo.sepay_checkout_sessions s
        LEFT JOIN dbo.sepay_checkout_transfers t ON t.checkout_code = s.code
        LEFT JOIN orders o ON o.id = s.order_id
        GROUP BY s.code, s.order_id, o.order_code, s.created_at, s.expires_at, s.expired, s.total_amount
      ),
      DirectOrders AS (
        SELECT
          o.order_code AS reference_code,
          o.id AS order_id,
          o.order_code,
          o.created_at,
          DATEADD(minute, 15, o.created_at) AS expires_at,
          CASE WHEN o.status = 'CANCELLED' THEN 1 ELSE 0 END AS expired,
          o.total_amount AS expected_amount,
          COALESCE(SUM(CASE WHEN pt.status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT') THEN pt.amount ELSE 0 END), 0) AS received_amount,
          COUNT(pt.id) AS transfer_count,
          MAX(CASE WHEN pt.status = 'LATE_PAYMENT' THEN 1 ELSE 0 END) AS has_late_transfer,
          STRING_AGG(pt.transaction_code, ', ') AS transaction_codes,
          N'DIRECT_ORDER' AS record_source
        FROM orders o
        LEFT JOIN payment_transactions pt ON pt.order_id = o.id
        WHERE o.payment_method = 'SEPAY_QR'
          AND NOT EXISTS (SELECT 1 FROM dbo.sepay_checkout_sessions s WHERE s.order_id = o.id OR s.code = o.order_code)
        GROUP BY o.order_code, o.id, o.created_at, o.status, o.total_amount
      ),
      UnmatchedTransfers AS (
        SELECT
          u.transaction_code AS reference_code,
          NULL AS order_id,
          u.matched_order_code AS order_code,
          u.received_at AS created_at,
          NULL AS expires_at,
          0 AS expired,
          CAST(0 AS DECIMAL(18, 2)) AS expected_amount,
          u.amount AS received_amount,
          1 AS transfer_count,
          0 AS has_late_transfer,
          u.transaction_code AS transaction_codes,
          N'UNMATCHED_WEBHOOK' AS record_source,
          u.matched_status,
          u.content,
          u.id AS unmatched_id
        FROM dbo.sepay_unmatched_transactions u
        WHERE u.matched_status = 'UNMATCHED'
      ),
      Combined AS (
        SELECT reference_code, order_id, order_code, created_at, expires_at, expired,
          expected_amount, received_amount, transfer_count, has_late_transfer, transaction_codes,
          record_source, CAST(NULL AS NVARCHAR(MAX)) AS content, CAST(NULL AS INT) AS unmatched_id,
          CASE
            WHEN has_late_transfer = 1 THEN N'LATE'
            WHEN received_amount = 0 AND (expired = 1 OR expires_at <= SYSUTCDATETIME()) THEN N'EXPIRED'
            WHEN received_amount = 0 THEN N'PENDING'
            WHEN received_amount < expected_amount THEN N'UNDERPAID'
            WHEN received_amount > expected_amount THEN N'OVERPAID'
            ELSE N'MATCHED'
          END AS reconciliation_status
        FROM SessionAgg
        UNION ALL
        SELECT reference_code, order_id, order_code, created_at, expires_at, expired,
          expected_amount, received_amount, transfer_count, has_late_transfer, transaction_codes,
          record_source, CAST(NULL AS NVARCHAR(MAX)) AS content, CAST(NULL AS INT) AS unmatched_id,
          CASE
            WHEN has_late_transfer = 1 THEN N'LATE'
            WHEN received_amount = 0 AND expired = 1 THEN N'EXPIRED'
            WHEN received_amount = 0 THEN N'PENDING'
            WHEN received_amount < expected_amount THEN N'UNDERPAID'
            WHEN received_amount > expected_amount THEN N'OVERPAID'
            ELSE N'MATCHED'
          END AS reconciliation_status
        FROM DirectOrders
        UNION ALL
        SELECT reference_code, order_id, order_code, created_at, expires_at, expired,
          expected_amount, received_amount, transfer_count, has_late_transfer, transaction_codes,
          record_source, content, unmatched_id, N'UNMATCHED' AS reconciliation_status
        FROM UnmatchedTransfers
      )
      SELECT *, (received_amount - expected_amount) AS discrepancy
      INTO #Reconciliation
      FROM Combined
      WHERE (@from IS NULL OR created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(created_at AS date) <= CONVERT(date, @to))
        AND (@status = 'ALL' OR reconciliation_status = @status);

      SELECT
        COALESCE(SUM(expected_amount), 0) AS total_expected,
        COALESCE(SUM(received_amount), 0) AS total_received,
        COALESCE(SUM(discrepancy), 0) AS total_discrepancy,
        COUNT(*) AS total_records
      FROM #Reconciliation;

      SELECT reconciliation_status AS status, COUNT(*) AS count,
        COALESCE(SUM(expected_amount), 0) AS expected_amount,
        COALESCE(SUM(received_amount), 0) AS received_amount,
        COALESCE(SUM(discrepancy), 0) AS discrepancy
      FROM #Reconciliation
      GROUP BY reconciliation_status
      ORDER BY count DESC;

      SELECT * FROM #Reconciliation ORDER BY created_at DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `, {
      from: filters.from,
      to: filters.to,
      status: cleanStatus,
      offset: pg.offset,
      limit: pg.limit
    });

    const [summaryRow] = result.recordsets[0];
    const totalRecords = Number(summaryRow?.total_records || 0);
    return {
      filters: { status: cleanStatus, from: filters.from, to: filters.to },
      summary: {
        totalExpected: Number(summaryRow?.total_expected || 0),
        totalReceived: Number(summaryRow?.total_received || 0),
        totalDiscrepancy: Number(summaryRow?.total_discrepancy || 0),
        totalRecords
      },
      countsByStatus: result.recordsets[1],
      items: result.recordsets[2],
      pagination: buildPaginationMeta(totalRecords, pg.page, pg.limit)
    };
  }

  /**
   * Gán / xử lý giao dịch SePay chưa khớp thủ công
   */
  static async resolveUnmatchedSepay(id, { matchedStatus = 'MATCHED', matchedOrderCode = null } = {}, actor = null) {
    const unmatchedId = parsePositiveInt(id, 'Mã giao dịch chưa khớp');
    if (!['MATCHED', 'IGNORED'].includes(matchedStatus)) {
      throw createHttpError('Trạng thái xử lý phải là MATCHED hoặc IGNORED.');
    }
    const unmatchedRes = await query(`
      SELECT * FROM dbo.sepay_unmatched_transactions WHERE id = @id
    `, { id: unmatchedId });
    const unmatched = unmatchedRes.recordset[0];
    if (!unmatched) {
      throw createHttpError('Không tìm thấy giao dịch chưa khớp.', 404);
    }

    if (matchedStatus === 'MATCHED') {
      const orderCode = String(matchedOrderCode || '').trim().toUpperCase();
      if (!orderCode) throw createHttpError('Cần nhập mã đơn hàng để gắn giao dịch.');
      const orderRes = await query(`
        SELECT id, order_code, status, payment_method, payment_status, total_amount
        FROM orders WHERE order_code = @orderCode
      `, { orderCode });
      const order = orderRes.recordset[0];
      if (!order) throw createHttpError(`Không tìm thấy đơn hàng ${orderCode}.`, 404);
      if (order.payment_method !== 'SEPAY_QR') throw createHttpError('Chỉ được gắn giao dịch SePay vào đơn thanh toán SePay.');

      const paidRes = await query(`
        SELECT COALESCE(SUM(amount), 0) AS total_paid
        FROM payment_transactions
        WHERE order_id = @orderId AND status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')
      `, { orderId: order.id });
      const totalPaid = Number(paidRes.recordset[0]?.total_paid || 0) + Number(unmatched.amount || 0);
      const totalAmount = Number(order.total_amount || 0);
      const isLate = order.status === 'CANCELLED';
      const paymentStatus = isLate ? null : (totalPaid >= totalAmount ? 'PAID' : 'PARTIALLY_PAID');
      const nextStatus = isLate ? null : (totalPaid >= totalAmount ? 'CONFIRMED' : 'PENDING');
      const txStatus = isLate ? 'LATE_PAYMENT' : (totalPaid > totalAmount ? 'OVERPAYMENT_OR_EXTRA' : 'SUCCESS');
      const recorded = await OrderRepository.recordPaymentAndProcessOrder({
        orderId: order.id,
        transactionCode: unmatched.transaction_code,
        paymentMethod: 'SEPAY_QR',
        amount: Number(unmatched.amount),
        gatewayResponseCode: '00',
        txStatus,
        newPaymentStatus: paymentStatus,
        newOrderStatus: nextStatus
      });
      if (!recorded?.duplicate) {
        await query(`
          UPDATE dbo.sepay_unmatched_transactions
          SET matched_status = N'MATCHED', matched_order_code = @matchedOrderCode,
              matched_by = @matchedBy, matched_at = SYSUTCDATETIME()
          WHERE id = @id
        `, { id: unmatchedId, matchedOrderCode: orderCode, matchedBy: actor?.id || null });
      }
      return { ...unmatched, matched_status: 'MATCHED', matched_order_code: orderCode, payment: recorded };
    }

    const res = await query(`
      UPDATE dbo.sepay_unmatched_transactions
      SET matched_status = @matchedStatus,
          matched_order_code = @matchedOrderCode,
          matched_by = @matchedBy,
          matched_at = SYSUTCDATETIME()
      OUTPUT INSERTED.*
      WHERE id = @id
    `, {
      id: unmatchedId,
      matchedStatus,
      matchedOrderCode: matchedOrderCode ? String(matchedOrderCode).trim().toUpperCase() : null,
      matchedBy: actor?.id || null
    });
    return res.recordset[0];
  }

  /**
   * 3. Báo cáo Hoàn tiền và Doanh thu sau hoàn (Refunds)
   */
  static async getRefundsReport({ period = 'month', from, to, status = 'ALL', productId, page, limit } = {}) {
    const filters = validateReportFilters({ period, from, to, productId });
    const pg = parsePagination({ page, limit }, 10, 100);
    const allowedStatuses = ['ALL', 'PENDING', 'CONFIRMED', 'REJECTED'];
    const cleanStatus = String(status || 'ALL').trim().toUpperCase();
    if (!allowedStatuses.includes(cleanStatus)) {
      throw createHttpError('Trạng thái hoàn tiền lọc không hợp lệ.');
    }

    const revData = await revenueReport({
      period: filters.period,
      from: filters.from || undefined,
      to: filters.to || undefined,
      productId: filters.productId || undefined
    });

    const periodExpr = PERIOD_EXPRESSIONS[filters.period]('rr.refunded_at');
    const refundRes = await query(`
      WITH RefundLines AS (
        SELECT
          rr.id,
          rr.refund_code,
          rr.order_id,
          o.order_code,
          rr.order_item_id,
          rr.payment_transaction_id,
          pt.transaction_code,
          rr.amount,
          rr.reason,
          rr.status,
          rr.processed_by_name,
          rr.refunded_at,
          COALESCE(oi.product_name, N'Hoàn cấp đơn hàng') AS product_name,
          pv.product_id
        FROM dbo.refund_records rr
        JOIN orders o ON o.id = rr.order_id
        LEFT JOIN order_items oi ON oi.id = rr.order_item_id
        LEFT JOIN product_variants pv ON pv.id = oi.variant_id
        LEFT JOIN payment_transactions pt ON pt.id = rr.payment_transaction_id
        WHERE (@from IS NULL OR rr.refunded_at >= CONVERT(date, @from))
          AND (@to IS NULL OR CAST(rr.refunded_at AS date) <= CONVERT(date, @to))
          AND (@status = 'ALL' OR rr.status = @status)
          AND (@productId IS NULL OR pv.product_id = @productId)
      )
      SELECT
        COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN amount ELSE 0 END), 0) AS confirmed_refunds,
        COALESCE(SUM(CASE WHEN status = 'PENDING' THEN amount ELSE 0 END), 0) AS pending_refunds,
        COUNT(*) AS total_records
      FROM RefundLines;

      SELECT
        CONVERT(char(10), ${periodExpr}, 23) AS period,
        ROUND(COALESCE(SUM(CASE WHEN rr.status = 'CONFIRMED' THEN rr.amount ELSE 0 END), 0), 0) AS confirmed_refunds,
        COUNT(*) AS refund_count
      FROM dbo.refund_records rr
      JOIN orders completed_order ON completed_order.id = rr.order_id AND completed_order.status = 'COMPLETED'
      LEFT JOIN order_items oi ON oi.id = rr.order_item_id
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      WHERE rr.status = 'CONFIRMED'
        AND (@from IS NULL OR rr.refunded_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(rr.refunded_at AS date) <= CONVERT(date, @to))
        AND (@productId IS NULL OR pv.product_id = @productId)
      GROUP BY ${periodExpr}
      ORDER BY period;

      SELECT
        pv.product_id,
        COALESCE(p.name, oi.product_name, N'Không gắn sản phẩm cụ thể') AS product_name,
        ROUND(COALESCE(SUM(rr.amount), 0), 0) AS refunded_amount,
        COUNT(*) AS refund_count
      FROM dbo.refund_records rr
      JOIN orders completed_order ON completed_order.id = rr.order_id AND completed_order.status = 'COMPLETED'
      LEFT JOIN order_items oi ON oi.id = rr.order_item_id
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      LEFT JOIN products p ON p.id = pv.product_id
      WHERE rr.status = 'CONFIRMED'
        AND (@from IS NULL OR rr.refunded_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(rr.refunded_at AS date) <= CONVERT(date, @to))
        AND (@productId IS NULL OR pv.product_id = @productId)
      GROUP BY pv.product_id, COALESCE(p.name, oi.product_name, N'Không gắn sản phẩm cụ thể')
      ORDER BY refunded_amount DESC;

      SELECT
        rr.id, rr.refund_code, rr.order_id, o.order_code, rr.order_item_id, rr.payment_transaction_id,
        pt.transaction_code, rr.amount, rr.reason, rr.status, rr.processed_by_name, rr.refunded_at,
        COALESCE(oi.product_name, N'Toàn đơn') AS item_name
      FROM dbo.refund_records rr
      JOIN orders o ON o.id = rr.order_id
      LEFT JOIN order_items oi ON oi.id = rr.order_item_id
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      LEFT JOIN payment_transactions pt ON pt.id = rr.payment_transaction_id
      WHERE (@from IS NULL OR rr.refunded_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(rr.refunded_at AS date) <= CONVERT(date, @to))
        AND (@status = 'ALL' OR rr.status = @status)
        AND (@productId IS NULL OR pv.product_id = @productId)
      ORDER BY rr.refunded_at DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `, {
      from: filters.from,
      to: filters.to,
      status: cleanStatus,
      productId: filters.productId,
      offset: pg.offset,
      limit: pg.limit
    });

    const grossRevenue = revData.timeline.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
    const summaryRow = refundRes.recordsets[0][0] || {};
    const confirmedRefundTotal = Number(summaryRow.confirmed_refunds || 0);
    const pendingRefundTotal = Number(summaryRow.pending_refunds || 0);

    const periodRefundMap = new Map(refundRes.recordsets[1].map(r => [r.period, Number(r.confirmed_refunds || 0)]));
    const recognizedRefundTotal = [...periodRefundMap.values()].reduce((sum, value) => sum + value, 0);
    const productRefundMap = new Map(refundRes.recordsets[2].filter(r => r.product_id).map(r => [Number(r.product_id), Number(r.refunded_amount || 0)]));

    const timelineMap = new Map(revData.timeline.map(r => [r.period, r]));
    const allPeriods = [...new Set([...timelineMap.keys(), ...periodRefundMap.keys()])].sort();
    const byPeriod = allPeriods.map(periodKey => {
      const row = timelineMap.get(periodKey) || {};
      const refunded = periodRefundMap.get(periodKey) || 0;
      const booked = Number(row.revenue || 0);
      return {
        period: periodKey,
        booked_revenue: booked,
        refunded_amount: refunded,
        net_revenue: booked - refunded,
        order_count: Number(row.order_count || 0),
        units: Number(row.units || 0)
      };
    });

    const productMap = new Map(revData.products.filter(r => r.product_id).map(r => [Number(r.product_id), r]));
    const byProduct = revData.products.map(row => {
      const refunded = row.product_id ? (productRefundMap.get(Number(row.product_id)) || 0) : 0;
      const booked = Number(row.revenue || 0);
      return {
        product_id: row.product_id,
        product_name: row.product_name,
        units: Number(row.units || 0),
        booked_revenue: booked,
        refunded_amount: refunded,
        net_revenue: booked - refunded
      };
    });
    for (const refRow of refundRes.recordsets[2]) {
      const pid = refRow.product_id ? Number(refRow.product_id) : null;
      if (pid && !productMap.has(pid)) {
        const refunded = Number(refRow.refunded_amount || 0);
        byProduct.push({
          product_id: pid,
          product_name: refRow.product_name,
          units: 0,
          booked_revenue: 0,
          refunded_amount: refunded,
          net_revenue: -refunded
        });
      }
    }

    const totalRefundRecords = Number(summaryRow.total_records || 0);
    return {
      filters: { ...filters, status: cleanStatus },
      summary: {
        grossRevenue,
        confirmedRefundTotal,
        pendingRefundTotal,
        recognizedRefundTotal,
        netRevenueAfterRefund: grossRevenue - recognizedRefundTotal,
        totalRecords: totalRefundRecords
      },
      byPeriod,
      byProduct,
      records: refundRes.recordsets[3],
      pagination: buildPaginationMeta(totalRefundRecords, pg.page, pg.limit)
    };
  }

  /**
   * Tạo bản ghi hoàn tiền (toàn phần hoặc 1 phần)
   */
  static async createRefundRecord({ orderId, orderItemId = null, paymentTransactionId = null, amount, reason, status = 'PENDING' } = {}, actor = null) {
    const cleanOrderId = parsePositiveInt(orderId, 'Mã đơn hàng');
    if (!cleanOrderId) throw createHttpError('Vui lòng chọn đơn hàng cần hoàn tiền.');
    const cleanItemId = parsePositiveInt(orderItemId, 'Mã dòng sản phẩm');
    const cleanTxId = parsePositiveInt(paymentTransactionId, 'Mã giao dịch');
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw createHttpError('Số tiền hoàn phải lớn hơn 0.');
    }
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      throw createHttpError('Vui lòng nhập lý do hoàn tiền.');
    }
    const cleanStatus = String(status || 'PENDING').trim().toUpperCase();
    if (cleanStatus !== 'PENDING') {
      throw createHttpError('Yêu cầu hoàn tiền mới phải bắt đầu ở trạng thái PENDING và cần được xác nhận sau khi chuyển tiền.');
    }

    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const orderRes = await new sql.Request(transaction)
        .input('orderId', sql.Int, cleanOrderId)
        .query(`SELECT id, order_code, total_amount, payment_status FROM orders WITH (UPDLOCK, ROWLOCK) WHERE id = @orderId`);
      const order = orderRes.recordset[0];
      if (!order) throw createHttpError('Không tìm thấy đơn hàng.', 404);

      const paidRes = await new sql.Request(transaction)
        .input('orderId', sql.Int, cleanOrderId)
        .query(`SELECT COALESCE(SUM(amount), 0) AS total_paid FROM payment_transactions WHERE order_id = @orderId AND status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')`);
      const totalPaid = Number(paidRes.recordset[0]?.total_paid || 0);
      const refundableCap = totalPaid > 0 ? totalPaid : (order.payment_status === 'PAID' ? Number(order.total_amount) : 0);
      if (refundableCap <= 0) {
        throw createHttpError('Đơn hàng này chưa ghi nhận khoản thu hợp lệ để hoàn tiền.');
      }

      const existingRefundRes = await new sql.Request(transaction)
        .input('orderId', sql.Int, cleanOrderId)
        .query(`SELECT COALESCE(SUM(amount), 0) AS already_refunded FROM dbo.refund_records WHERE order_id = @orderId AND status IN ('PENDING', 'CONFIRMED')`);
      const alreadyRefunded = Number(existingRefundRes.recordset[0]?.already_refunded || 0);
      if (alreadyRefunded + numericAmount > refundableCap) {
        throw createHttpError(`Tổng số tiền hoàn (${(alreadyRefunded + numericAmount).toLocaleString('vi-VN')} ₫) vượt quá số đã thu (${refundableCap.toLocaleString('vi-VN')} ₫).`);
      }

      const refundCode = `RF-${order.order_code}-${Date.now().toString().slice(-6)}`;
      const insertRes = await new sql.Request(transaction)
        .input('refundCode', sql.NVarChar(64), refundCode)
        .input('orderId', sql.Int, cleanOrderId)
        .input('orderItemId', sql.Int, cleanItemId)
        .input('paymentTxId', sql.Int, cleanTxId)
        .input('amount', sql.Decimal(18, 2), numericAmount)
        .input('reason', sql.NVarChar(500), reason.trim())
        .input('status', sql.NVarChar(30), cleanStatus)
        .input('processedBy', sql.Int, actor?.id || null)
        .input('processedByName', sql.NVarChar(100), actor?.fullName || actor?.email || 'Admin')
        .query(`
          INSERT INTO dbo.refund_records
            (refund_code, order_id, order_item_id, payment_transaction_id, amount, reason, status, processed_by, processed_by_name)
          OUTPUT INSERTED.*
          VALUES (@refundCode, @orderId, @orderItemId, @paymentTxId, @amount, @reason, @status, @processedBy, @processedByName)
        `);

      if (cleanStatus === 'CONFIRMED') {
        const confirmedSumRes = await new sql.Request(transaction)
          .input('orderId', sql.Int, cleanOrderId)
          .query(`SELECT COALESCE(SUM(amount), 0) AS confirmed_total FROM dbo.refund_records WHERE order_id = @orderId AND status = 'CONFIRMED'`);
        const confirmedTotal = Number(confirmedSumRes.recordset[0]?.confirmed_total || 0);
        if (confirmedTotal >= refundableCap) {
          await new sql.Request(transaction)
            .input('orderId', sql.Int, cleanOrderId)
            .query(`UPDATE orders SET payment_status = N'REFUNDED' WHERE id = @orderId`);
        }
      }

      await transaction.commit();
      return insertRes.recordset[0];
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  }

  /**
   * Cập nhật trạng thái bản ghi hoàn tiền (CONFIRMED / REJECTED)
   */
  static async updateRefundStatus(refundId, status, actor = null) {
    const id = parsePositiveInt(refundId, 'Mã bản ghi hoàn tiền');
    const cleanStatus = String(status || '').trim().toUpperCase();
    if (!['CONFIRMED', 'REJECTED'].includes(cleanStatus)) {
      throw createHttpError('Trạng thái mới phải là CONFIRMED hoặc REJECTED.');
    }

    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const currentRes = await new sql.Request(transaction)
        .input('id', sql.Int, id)
        .query(`
          DECLARE @orderId int = (SELECT order_id FROM dbo.refund_records WHERE id = @id);
          DECLARE @lockedOrder int;
          SELECT @lockedOrder = id FROM orders WITH (UPDLOCK, ROWLOCK) WHERE id = @orderId;
          SELECT * FROM dbo.refund_records WITH (UPDLOCK, ROWLOCK) WHERE id = @id;
        `);
      const existing = currentRes.recordset[0];
      if (!existing) throw createHttpError('Không tìm thấy bản ghi hoàn tiền.', 404);
      if (existing.status !== 'PENDING') {
        throw createHttpError(`Bản ghi hoàn tiền đã ở trạng thái ${existing.status}, không thể cập nhật.`);
      }

      const updated = await new sql.Request(transaction)
        .input('id', sql.Int, id)
        .input('status', sql.NVarChar(30), cleanStatus)
        .input('processedBy', sql.Int, actor?.id || null)
        .input('processedByName', sql.NVarChar(100), actor?.fullName || actor?.email || 'Admin')
        .query(`
          UPDATE dbo.refund_records
          SET status = @status,
              processed_by = COALESCE(@processedBy, processed_by),
              processed_by_name = COALESCE(@processedByName, processed_by_name),
              refunded_at = CASE WHEN @status = 'CONFIRMED' THEN SYSUTCDATETIME() ELSE refunded_at END
          OUTPUT INSERTED.*
          WHERE id = @id
        `);

      if (cleanStatus === 'CONFIRMED') {
        const orderRes = await new sql.Request(transaction)
          .input('orderId', sql.Int, existing.order_id)
          .query(`SELECT id, total_amount FROM orders WHERE id = @orderId`);
        const paidRes = await new sql.Request(transaction)
          .input('orderId', sql.Int, existing.order_id)
          .query(`SELECT COALESCE(SUM(amount), 0) AS total_paid FROM payment_transactions WHERE order_id = @orderId AND status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')`);
        const confirmedRes = await new sql.Request(transaction)
          .input('orderId', sql.Int, existing.order_id)
          .query(`SELECT COALESCE(SUM(amount), 0) AS confirmed_total FROM dbo.refund_records WHERE order_id = @orderId AND status = 'CONFIRMED'`);
        const cap = Number(paidRes.recordset[0]?.total_paid || 0) || Number(orderRes.recordset[0]?.total_amount || 0);
        if (cap > 0 && Number(confirmedRes.recordset[0]?.confirmed_total || 0) >= cap) {
          await new sql.Request(transaction)
            .input('orderId', sql.Int, existing.order_id)
            .query(`UPDATE orders SET payment_status = N'REFUNDED' WHERE id = @orderId`);
        }
      }

      await transaction.commit();
      return updated.recordset[0];
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  }

  /**
   * 4. Xuất CSV doanh thu do máy chủ tạo nhất quán với bộ lọc trên màn hình
   */
  static async exportRevenueCsv({ period = 'month', from, to, productId } = {}) {
    const refundReport = await this.getRefundsReport({ period, from, to, productId });
    const rawReport = await revenueReport({
      period: refundReport.filters.period,
      from: refundReport.filters.from || undefined,
      to: refundReport.filters.to || undefined,
      productId: refundReport.filters.productId || undefined
    });

    const selectedProduct = refundReport.filters.productId
      ? (rawReport.options.find(p => Number(p.id) === refundReport.filters.productId)?.name || `#${refundReport.filters.productId}`)
      : 'Tất cả sản phẩm';

    const metaRows = [
      ['BÁO CÁO DOANH THU AURALIÈ HAUTE COUTURE (SERVER EXPORT)'],
      ['Kỳ tổng hợp', refundReport.filters.period, 'Từ ngày', refundReport.filters.from || 'Tất cả', 'Đến ngày', refundReport.filters.to || 'Tất cả'],
      ['Sản phẩm lọc', selectedProduct, 'Số dòng theo kỳ', refundReport.byPeriod.length, 'Số dòng sản phẩm', refundReport.byProduct.length],
      ['Tổng doanh thu trước hoàn', refundReport.summary.grossRevenue, 'Hoàn trên đơn hoàn tất', refundReport.summary.recognizedRefundTotal, 'Doanh thu sau hoàn ròng', refundReport.summary.netRevenueAfterRefund],
      ['Công thức tính', 'Giá trị đơn đã hoàn tất theo ngày hoàn tất, sau giảm giá, trừ khoản hoàn đã xác nhận trên các đơn này.'],
      [],
      ['PHẦN 1: DOANH THU THEO KỲ'],
      ['Kỳ', 'Số đơn', 'Số lượng bán', 'Doanh thu trước hoàn (VND)', 'Tiền hoàn xác nhận (VND)', 'Doanh thu sau hoàn (VND)'],
      ...refundReport.byPeriod.map(r => [r.period, r.order_count, r.units, r.booked_revenue, r.refunded_amount, r.net_revenue]),
      [],
      ['PHẦN 2: DOANH THU THEO SẢN PHẨM'],
      ['Mã SP', 'Tên sản phẩm', 'Số lượng bán', 'Doanh thu trước hoàn (VND)', 'Tiền hoàn xác nhận (VND)', 'Doanh thu sau hoàn (VND)'],
      ...refundReport.byProduct.map(r => [r.product_id || '', r.product_name, r.units, r.booked_revenue, r.refunded_amount, r.net_revenue]),
      [],
      ['PHẦN 3: DOANH THU THEO DANH MỤC'],
      ['Danh mục', 'Doanh thu trước hoàn (VND)'],
      ...rawReport.categories.map(r => [r.category, Number(r.revenue || 0)])
    ];

    const csv = '\uFEFF' + toCsvLines(metaRows);
    const stamp = new Date().toISOString().slice(0, 10);
    return {
      filename: `Bao_cao_doanh_thu_AURALIE_${refundReport.filters.period}_${stamp}.csv`,
      csv,
      meta: refundReport.summary
    };
  }

  /**
   * 5. Báo cáo Đơn hàng theo kỳ, trạng thái, phương thức và thời gian xử lý
   */
  static async getOrdersReport({ period = 'month', from, to, status, paymentMethod, paymentStatus } = {}) {
    const filters = validateReportFilters({ period, from, to });
    const periodExpr = PERIOD_EXPRESSIONS[filters.period]('o.created_at');

    const result = await query(`
      SELECT
        o.id, o.order_code, o.status, o.payment_method, o.payment_status, o.total_amount,
        o.created_at, o.completed_at,
        CASE WHEN o.completed_at IS NOT NULL THEN DATEDIFF(minute, o.created_at, o.completed_at) / 60.0 ELSE NULL END AS processing_hours
      INTO #OrdersScoped
      FROM orders o
      WHERE (@from IS NULL OR o.created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(o.created_at AS date) <= CONVERT(date, @to))
        AND (@status IS NULL OR o.status = @status)
        AND (@paymentMethod IS NULL OR o.payment_method = @paymentMethod)
        AND (@paymentStatus IS NULL OR o.payment_status = @paymentStatus);

      SELECT
        CONVERT(char(10), ${periodExpr}, 23) AS period,
        COUNT(*) AS order_count,
        COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) AS completed_count,
        COUNT(CASE WHEN status = 'CANCELLED' THEN 1 END) AS cancelled_count,
        ROUND(COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN total_amount ELSE 0 END), 0), 0) AS total_amount
      FROM #OrdersScoped o
      GROUP BY ${periodExpr}
      ORDER BY period;

      SELECT status, COUNT(*) AS order_count, ROUND(COALESCE(SUM(total_amount), 0), 0) AS total_amount
      FROM #OrdersScoped
      GROUP BY status
      ORDER BY order_count DESC;

      SELECT payment_method, COUNT(*) AS order_count, ROUND(COALESCE(SUM(total_amount), 0), 0) AS total_amount
      FROM #OrdersScoped
      GROUP BY payment_method
      ORDER BY order_count DESC;

      SELECT
        COUNT(*) AS total_orders,
        AVG(processing_hours) AS avg_processing_hours,
        MIN(processing_hours) AS min_processing_hours,
        MAX(processing_hours) AS max_processing_hours,
        COUNT(processing_hours) AS completed_with_timestamp_count
      FROM #OrdersScoped;

      SELECT DISTINCT status FROM orders ORDER BY status;
      SELECT DISTINCT payment_method FROM orders ORDER BY payment_method;
      SELECT DISTINCT payment_status FROM orders ORDER BY payment_status;
    `, {
      from: filters.from,
      to: filters.to,
      status: status ? String(status).trim().toUpperCase() : null,
      paymentMethod: paymentMethod ? String(paymentMethod).trim().toUpperCase() : null,
      paymentStatus: paymentStatus ? String(paymentStatus).trim().toUpperCase() : null
    });

    const processing = result.recordsets[3][0] || {};
    return {
      filters: { ...filters, status: status || null, paymentMethod: paymentMethod || null, paymentStatus: paymentStatus || null },
      timeline: result.recordsets[0],
      byStatus: result.recordsets[1],
      byMethod: result.recordsets[2],
      processingMetrics: {
        totalOrders: Number(processing.total_orders || 0),
        avgProcessingHours: processing.avg_processing_hours === null || processing.avg_processing_hours === undefined
          ? null : Math.round(Number(processing.avg_processing_hours) * 100) / 100,
        minProcessingHours: processing.min_processing_hours === null || processing.min_processing_hours === undefined
          ? null : Math.round(Number(processing.min_processing_hours) * 100) / 100,
        maxProcessingHours: processing.max_processing_hours === null || processing.max_processing_hours === undefined
          ? null : Math.round(Number(processing.max_processing_hours) * 100) / 100,
        completedWithTimestampCount: Number(processing.completed_with_timestamp_count || 0)
      },
      metadata: {
        statuses: result.recordsets[4].map(r => r.status),
        paymentMethods: result.recordsets[5].map(r => r.payment_method),
        paymentStatuses: result.recordsets[6].map(r => r.payment_status)
      }
    };
  }

  /**
   * 6. Tồn kho theo kỳ và biến thể (Inventory Movements Ledger)
   */
  static async getInventoryMovementsReport({ from, to, productId, variantId, movementType, variantsPage, movementsPage, page, limit } = {}) {
    const filters = validateReportFilters({ period: 'day', from, to, productId });
    const varPg = parsePagination({ page: variantsPage || page, limit }, 10, 100);
    const movPg = parsePagination({ page: movementsPage || page, limit }, 10, 100);
    const cleanVariantId = parsePositiveInt(variantId, 'Mã biến thể');
    const cleanType = movementType ? String(movementType).trim().toUpperCase() : null;
    if (cleanType && !['IMPORT', 'EXPORT', 'RESERVE', 'RELEASE', 'RETURN', 'SALE', 'WRITE_OFF'].includes(cleanType)) {
      throw createHttpError('Loại biến động kho lọc không hợp lệ.');
    }

    const result = await query(`
      WITH CompletedSales AS (
        SELECT oi.id, oi.variant_id, pv.product_id, o.order_code, oi.quantity,
          COALESCE(o.completed_at, o.created_at) AS created_at
        FROM orders o JOIN order_items oi ON oi.order_id = o.id
        JOIN product_variants pv ON pv.id = oi.variant_id
        WHERE ${revenueOrders}
          AND (@from IS NULL OR COALESCE(o.completed_at, o.created_at) >= CONVERT(date, @from))
          AND (@to IS NULL OR CAST(COALESCE(o.completed_at, o.created_at) AS date) <= CONVERT(date, @to))
          AND (@productId IS NULL OR pv.product_id = @productId)
          AND (@variantId IS NULL OR pv.id = @variantId)
      )
      SELECT * INTO #CompletedSales FROM CompletedSales;

      WITH VariantFlows AS (
        SELECT
          pv.id AS variant_id,
          pv.product_id,
          p.name AS product_name,
          pv.size,
          pv.color,
          pv.sku,
          COALESCE(pv.stock_quantity, 0) AS current_stock,
          COALESCE(SUM(CASE WHEN (@to IS NOT NULL AND CAST(im.created_at AS date) > CONVERT(date, @to)) THEN im.quantity_delta ELSE 0 END), 0) AS after_to_delta,
          COALESCE(SUM(CASE WHEN (@from IS NULL OR im.created_at >= CONVERT(date, @from)) AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to)) THEN im.quantity_delta ELSE 0 END), 0) AS period_net_delta,
          COALESCE(SUM(CASE WHEN im.movement_type = 'IMPORT' AND (@from IS NULL OR im.created_at >= CONVERT(date, @from)) AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to)) THEN im.quantity_delta ELSE 0 END), 0) AS imported_qty,
          COALESCE(SUM(CASE WHEN im.movement_type IN ('EXPORT', 'WRITE_OFF') AND (@from IS NULL OR im.created_at >= CONVERT(date, @from)) AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to)) THEN ABS(im.quantity_delta) ELSE 0 END), 0) AS write_off_qty,
          COALESCE(SUM(CASE WHEN im.movement_type IN ('EXPORT', 'WRITE_OFF') AND (@from IS NULL OR im.created_at >= CONVERT(date, @from)) AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to))
            THEN ABS(im.quantity_delta) * COALESCE(im.unit_loss, pv.cost_price, p.cost_price, pv.variant_price, p.base_price) ELSE 0 END), 0) AS loss_value,
          COALESCE(SUM(CASE WHEN im.movement_type = 'RESERVE' AND (@from IS NULL OR im.created_at >= CONVERT(date, @from)) AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to)) THEN ABS(im.quantity_delta) ELSE 0 END), 0) AS reserved_qty,
          COALESCE(SUM(CASE WHEN (im.movement_type = 'RETURN' OR (im.movement_type = 'RELEASE' AND im.source_type = 'ORDER')) AND (@from IS NULL OR im.created_at >= CONVERT(date, @from)) AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to)) THEN im.quantity_delta ELSE 0 END), 0) AS returned_qty,
          COALESCE(SUM(CASE WHEN im.movement_type = 'RELEASE' AND im.source_type <> 'ORDER' AND (@from IS NULL OR im.created_at >= CONVERT(date, @from)) AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to)) THEN im.quantity_delta ELSE 0 END), 0) AS released_qty
        FROM product_variants pv
        JOIN products p ON p.id = pv.product_id
        LEFT JOIN dbo.inventory_movements im ON im.variant_id = pv.id
        WHERE p.is_active = 1
          AND (@productId IS NULL OR pv.product_id = @productId)
          AND (@variantId IS NULL OR pv.id = @variantId)
        GROUP BY pv.id, pv.product_id, p.name, pv.size, pv.color, pv.sku, pv.stock_quantity, pv.cost_price, p.cost_price, pv.variant_price, p.base_price
      )
      SELECT
        variant_id, product_id, product_name, size, color, sku, current_stock,
        (current_stock - after_to_delta - period_net_delta) AS opening_stock,
        imported_qty, COALESCE(sales.units, 0) AS exported_qty, reserved_qty, returned_qty,
        released_qty, write_off_qty, loss_value, period_net_delta,
        (current_stock - after_to_delta) AS closing_stock
      INTO #VariantSummary
      FROM VariantFlows vf
      OUTER APPLY (SELECT SUM(quantity) AS units FROM #CompletedSales WHERE variant_id = vf.variant_id) sales;

      SELECT
        COALESCE(SUM(opening_stock), 0) AS opening_stock,
        COALESCE(SUM(imported_qty), 0) AS imported_qty,
        COALESCE(SUM(exported_qty), 0) AS exported_qty,
        COALESCE(SUM(reserved_qty), 0) AS reserved_qty,
        COALESCE(SUM(returned_qty), 0) AS returned_qty,
        COALESCE(SUM(write_off_qty), 0) AS write_off_qty,
        COALESCE(SUM(loss_value), 0) AS loss_value,
        COALESCE(SUM(released_qty), 0) AS released_qty,
        COALESCE(SUM(closing_stock), 0) AS closing_stock,
        COUNT(*) AS total_variants
      FROM #VariantSummary;

      SELECT * FROM #VariantSummary
      ORDER BY product_name, size, color
      OFFSET @varOffset ROWS FETCH NEXT @varLimit ROWS ONLY;

      WITH Ledger AS (
        SELECT im.id, im.variant_id, im.product_id,
          CASE WHEN im.movement_type = 'EXPORT' THEN 'WRITE_OFF'
            WHEN im.movement_type = 'RELEASE' AND im.source_type = 'ORDER' THEN 'RETURN'
            ELSE im.movement_type END AS movement_type,
          im.quantity_delta, im.source_type, im.source_ref, im.note, im.created_at, im.unit_loss
        FROM dbo.inventory_movements im
        WHERE im.movement_type <> 'SALE'
          AND (@from IS NULL OR im.created_at >= CONVERT(date, @from))
          AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to))
          AND (@productId IS NULL OR im.product_id = @productId)
          AND (@variantId IS NULL OR im.variant_id = @variantId)
        UNION ALL
        SELECT id, variant_id, product_id, 'SALE', -quantity, 'ORDER', order_code, N'Đơn hoàn tất', created_at, NULL
        FROM #CompletedSales
      )
      SELECT l.*, p.name AS product_name, pv.size, pv.color, pv.sku,
        CASE WHEN l.movement_type = 'WRITE_OFF' THEN ABS(l.quantity_delta) *
          COALESCE(l.unit_loss, pv.cost_price, p.cost_price, pv.variant_price, p.base_price) ELSE 0 END AS loss_value
      INTO #LedgerFiltered
      FROM Ledger l JOIN products p ON p.id = l.product_id
      JOIN product_variants pv ON pv.id = l.variant_id
      WHERE (@movementType IS NULL OR l.movement_type = @movementType);

      SELECT COUNT(*) AS total_movements FROM #LedgerFiltered;

      SELECT * FROM #LedgerFiltered
      ORDER BY created_at DESC, id DESC
      OFFSET @movOffset ROWS FETCH NEXT @movLimit ROWS ONLY;
    `, {
      from: filters.from,
      to: filters.to,
      productId: filters.productId,
      variantId: cleanVariantId,
      movementType: cleanType === 'EXPORT' ? 'WRITE_OFF' : cleanType,
      varOffset: varPg.offset,
      varLimit: varPg.limit,
      movOffset: movPg.offset,
      movLimit: movPg.limit
    });

    const sumRow = result.recordsets[0][0] || {};
    const totalVariants = Number(sumRow.total_variants || 0);
    const variants = result.recordsets[1];
    const totalMovements = Number(result.recordsets[2][0]?.total_movements || 0);
    const movements = result.recordsets[3];
    const summary = {
      openingStock: Number(sumRow.opening_stock || 0),
      imported: Number(sumRow.imported_qty || 0),
      exported: Number(sumRow.exported_qty || 0),
      reserved: Number(sumRow.reserved_qty || 0),
      returned: Number(sumRow.returned_qty || 0),
      writtenOff: Number(sumRow.write_off_qty || 0),
      lossValue: Number(sumRow.loss_value || 0),
      released: Number(sumRow.released_qty || 0),
      closingStock: Number(sumRow.closing_stock || 0)
    };

    return {
      filters: { from: filters.from, to: filters.to, productId: filters.productId, variantId: cleanVariantId, movementType: cleanType },
      summary,
      variants,
      variantsPagination: buildPaginationMeta(totalVariants, varPg.page, varPg.limit),
      movements,
      movementsPagination: buildPaginationMeta(totalMovements, movPg.page, movPg.limit)
    };
  }

  /**
   * 7. Báo cáo Lợi nhuận gộp (Gross Margin)
   */
  static async getGrossMarginReport({ period = 'month', from, to, productId } = {}) {
    const filters = validateReportFilters({ period, from, to, productId });
    const periodExpr = PERIOD_EXPRESSIONS[filters.period]('created_at');

    const result = await query(`
      WITH BookedLines AS (
        SELECT
          o.id AS order_id,
          COALESCE(o.completed_at, o.created_at) AS created_at,
          o.total_amount,
          line.product_id,
          line.product_name,
          line.quantity,
          line.gross,
          line.resolved_cost,
          line.cost_missing,
          SUM(line.gross) OVER (PARTITION BY o.id) AS gross_total
        FROM orders o
        CROSS APPLY (
          SELECT
            p.id AS product_id,
            COALESCE(oi.product_name, p.name, N'Sản phẩm cũ') AS product_name,
            oi.quantity,
            CAST(oi.price * oi.quantity AS decimal(19, 4)) AS gross,
            CAST(COALESCE(oi.unit_cost, pv.cost_price, p.cost_price, 0) * oi.quantity AS decimal(19, 4)) AS resolved_cost,
            CASE WHEN oi.unit_cost IS NULL AND pv.cost_price IS NULL AND p.cost_price IS NULL THEN 1 ELSE 0 END AS cost_missing
          FROM order_items oi
          LEFT JOIN product_variants pv ON pv.id = oi.variant_id
          LEFT JOIN products p ON p.id = pv.product_id
          WHERE oi.order_id = o.id
        ) line
        WHERE ${revenueOrders}
          AND (@from IS NULL OR COALESCE(o.completed_at, o.created_at) >= CONVERT(date, @from))
          AND (@to IS NULL OR CAST(COALESCE(o.completed_at, o.created_at) AS date) <= CONVERT(date, @to))
      )
      SELECT
        order_id, created_at, product_id, product_name, quantity,
        CASE WHEN gross_total > 0 THEN CAST(total_amount * CAST(gross / gross_total AS decimal(19,10)) AS decimal(19,4)) ELSE 0 END AS revenue,
        resolved_cost AS cogs,
        cost_missing
      INTO #GrossMargin
      FROM BookedLines
      WHERE @productId IS NULL OR product_id = @productId;

      SELECT
        ROUND(COALESCE(SUM(revenue), 0), 0) AS revenue,
        ROUND(COALESCE(SUM(cogs), 0), 0) AS cogs,
        ROUND(COALESCE(SUM(revenue - cogs), 0), 0) AS gross_profit,
        COUNT(*) AS total_lines,
        SUM(cost_missing) AS missing_cost_lines
      FROM #GrossMargin;

      SELECT
        CONVERT(char(10), ${periodExpr}, 23) AS period,
        ROUND(COALESCE(SUM(revenue), 0), 0) AS revenue,
        ROUND(COALESCE(SUM(cogs), 0), 0) AS cogs,
        ROUND(COALESCE(SUM(revenue - cogs), 0), 0) AS gross_profit,
        COALESCE(SUM(quantity), 0) AS units
      FROM #GrossMargin
      GROUP BY ${periodExpr}
      ORDER BY period;

      SELECT
        product_id,
        product_name,
        COALESCE(SUM(quantity), 0) AS units,
        ROUND(COALESCE(SUM(revenue), 0), 0) AS revenue,
        ROUND(COALESCE(SUM(cogs), 0), 0) AS cogs,
        ROUND(COALESCE(SUM(revenue - cogs), 0), 0) AS gross_profit,
        SUM(cost_missing) AS missing_cost_lines
      FROM #GrossMargin
      GROUP BY product_id, product_name
      ORDER BY gross_profit DESC;
    `, {
      from: filters.from,
      to: filters.to,
      productId: filters.productId
    });

    const loss = await query(`
      SELECT COALESCE(SUM(ABS(im.quantity_delta) *
        COALESCE(im.unit_loss, pv.cost_price, p.cost_price, pv.variant_price, p.base_price)), 0) AS total
      FROM dbo.inventory_movements im
      JOIN product_variants pv ON pv.id = im.variant_id JOIN products p ON p.id = pv.product_id
      WHERE im.movement_type IN ('WRITE_OFF', 'EXPORT')
        AND (@from IS NULL OR im.created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(im.created_at AS date) <= CONVERT(date, @to))
        AND (@productId IS NULL OR p.id = @productId)
    `, { from: filters.from, to: filters.to, productId: filters.productId });
    const inventoryLoss = Number(loss.recordset[0].total);
    const summaryRow = result.recordsets[0][0] || {};
    const revenue = Number(summaryRow.revenue || 0);
    const cogs = Number(summaryRow.cogs || 0);
    const grossProfit = Number(summaryRow.gross_profit || 0);
    const totalLines = Number(summaryRow.total_lines || 0);
    const missingCostLines = Number(summaryRow.missing_cost_lines || 0);

    return {
      filters,
      summary: {
        revenue,
        cogs,
        grossProfit,
        inventoryLoss,
        profitAfterInventoryLoss: grossProfit - inventoryLoss,
        marginPercent: revenue > 0 ? Math.round((grossProfit / revenue) * 10000) / 100 : 0,
        totalLines,
        missingCostLines,
        costCoveragePercent: totalLines > 0 ? Math.round(((totalLines - missingCostLines) / totalLines) * 10000) / 100 : 100
      },
      timeline: result.recordsets[1].map(r => ({
        ...r,
        margin_percent: Number(r.revenue) > 0 ? Math.round((Number(r.gross_profit) / Number(r.revenue)) * 10000) / 100 : 0
      })),
      products: result.recordsets[2].map(r => ({
        ...r,
        margin_percent: Number(r.revenue) > 0 ? Math.round((Number(r.gross_profit) / Number(r.revenue)) * 10000) / 100 : 0
      }))
    };
  }

  /**
   * Chuẩn hóa giá vốn theo sản phẩm / biến thể
   */
  static async updateProductCostPrice(productId, { costPrice, variantId = null } = {}) {
    const cleanProductId = parsePositiveInt(productId, 'Mã sản phẩm');
    const numericCost = Number(costPrice);
    if (!Number.isFinite(numericCost) || numericCost < 0) {
      throw createHttpError('Giá vốn phải là số không âm.');
    }
    const cleanVariantId = parsePositiveInt(variantId, 'Mã biến thể');
    if (cleanVariantId) {
      const res = await query(`
        UPDATE product_variants SET cost_price = @costPrice
        OUTPUT INSERTED.id, INSERTED.product_id, INSERTED.size, INSERTED.color, INSERTED.cost_price
        WHERE id = @variantId AND product_id = @productId
      `, { costPrice: numericCost, variantId: cleanVariantId, productId: cleanProductId });
      if (!res.recordset.length) throw createHttpError('Không tìm thấy biến thể thuộc sản phẩm này.', 404);
      return res.recordset[0];
    }

    const res = await query(`
      UPDATE products SET cost_price = @costPrice
      OUTPUT INSERTED.id, INSERTED.name, INSERTED.cost_price
      WHERE id = @productId
    `, { costPrice: numericCost, productId: cleanProductId });
    if (!res.recordset.length) throw createHttpError('Không tìm thấy sản phẩm.', 404);
    return res.recordset[0];
  }

  /**
   * 8. Báo cáo Đánh giá theo thời gian
   */
  static async getReviewsReport({ period = 'month', from, to, productId, rating } = {}) {
    const filters = validateReportFilters({ period, from, to, productId });
    const cleanRating = rating ? Number(rating) : null;
    if (cleanRating !== null && (!Number.isInteger(cleanRating) || cleanRating < 1 || cleanRating > 5)) {
      throw createHttpError('Số sao lọc phải từ 1 đến 5.');
    }

    const periodExpr = PERIOD_EXPRESSIONS[filters.period]('r.created_at');
    const result = await query(`
      SELECT
        COUNT(*) AS total_reviews,
        AVG(CAST(r.rating AS FLOAT)) AS avg_rating,
        COUNT(CASE WHEN NULLIF(LTRIM(RTRIM(r.admin_reply)), '') IS NOT NULL THEN 1 END) AS replied_count,
        COUNT(CASE WHEN r.is_verified_buyer = 1 THEN 1 END) AS verified_count
      FROM product_reviews r
      WHERE (@from IS NULL OR r.created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(r.created_at AS date) <= CONVERT(date, @to))
        AND (@productId IS NULL OR r.product_id = @productId)
        AND (@rating IS NULL OR r.rating = @rating);

      SELECT
        CONVERT(char(10), ${periodExpr}, 23) AS period,
        COUNT(*) AS review_count,
        ROUND(AVG(CAST(r.rating AS FLOAT)), 2) AS avg_rating
      FROM product_reviews r
      WHERE (@from IS NULL OR r.created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(r.created_at AS date) <= CONVERT(date, @to))
        AND (@productId IS NULL OR r.product_id = @productId)
        AND (@rating IS NULL OR r.rating = @rating)
      GROUP BY ${periodExpr}
      ORDER BY period;

      SELECT r.rating, COUNT(*) AS count
      FROM product_reviews r
      WHERE (@from IS NULL OR r.created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(r.created_at AS date) <= CONVERT(date, @to))
        AND (@productId IS NULL OR r.product_id = @productId)
        AND (@rating IS NULL OR r.rating = @rating)
      GROUP BY r.rating
      ORDER BY r.rating DESC;

      SELECT TOP (20)
        r.product_id, p.name AS product_name, COUNT(*) AS review_count,
        ROUND(AVG(CAST(r.rating AS FLOAT)), 2) AS avg_rating
      FROM product_reviews r
      LEFT JOIN products p ON p.id = r.product_id
      WHERE (@from IS NULL OR r.created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(r.created_at AS date) <= CONVERT(date, @to))
        AND (@productId IS NULL OR r.product_id = @productId)
        AND (@rating IS NULL OR r.rating = @rating)
      GROUP BY r.product_id, p.name
      ORDER BY review_count DESC, avg_rating DESC;
    `, {
      from: filters.from,
      to: filters.to,
      productId: filters.productId,
      rating: cleanRating
    });

    const summaryRow = result.recordsets[0][0] || {};
    return {
      filters: { ...filters, rating: cleanRating },
      summary: {
        totalReviews: Number(summaryRow.total_reviews || 0),
        avgRating: summaryRow.avg_rating === null || summaryRow.avg_rating === undefined
          ? null : Math.round(Number(summaryRow.avg_rating) * 10) / 10,
        repliedCount: Number(summaryRow.replied_count || 0),
        verifiedCount: Number(summaryRow.verified_count || 0)
      },
      timeline: result.recordsets[1],
      ratingDistribution: result.recordsets[2],
      byProduct: result.recordsets[3]
    };
  }

  /**
   * 9. Báo cáo Thành viên theo thời gian & Lịch sử thay đổi hạng
   */
  static async getMembershipsReport({ period = 'month', from, to, tier } = {}) {
    const filters = validateReportFilters({ period, from, to });
    const { tiers, membershipJoin } = require('../users/membership');
    const cleanTier = tier ? String(tier).trim().toUpperCase() : null;
    if (cleanTier && !tiers.includes(cleanTier)) {
      throw createHttpError('Hạng thành viên lọc không hợp lệ.');
    }

    const userPeriodExpr = PERIOD_EXPRESSIONS[filters.period]('u.created_at');
    const result = await query(`
      SELECT membership.vip_tier, COUNT(*) AS member_count, ROUND(COALESCE(SUM(spent.total_spent), 0), 0) AS total_spent
      FROM users u
      ${membershipJoin}
      WHERE (@tier IS NULL OR membership.vip_tier = @tier)
      GROUP BY membership.vip_tier;

      SELECT
        CONVERT(char(10), ${userPeriodExpr}, 23) AS period,
        COUNT(*) AS new_members
      FROM users u
      ${membershipJoin}
      WHERE (@from IS NULL OR u.created_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(u.created_at AS date) <= CONVERT(date, @to))
        AND (@tier IS NULL OR membership.vip_tier = @tier)
      GROUP BY ${userPeriodExpr}
      ORDER BY period;

      SELECT TOP (200)
        mh.id, mh.user_id, u.full_name, u.email, mh.from_tier, mh.to_tier,
        mh.reason, mh.updated_by, mh.updated_by_name, mh.changed_at
      FROM dbo.membership_history mh
      JOIN users u ON u.id = mh.user_id
      WHERE (@from IS NULL OR mh.changed_at >= CONVERT(date, @from))
        AND (@to IS NULL OR CAST(mh.changed_at AS date) <= CONVERT(date, @to))
        AND (@tier IS NULL OR mh.to_tier = @tier OR mh.from_tier = @tier)
      ORDER BY mh.changed_at DESC, mh.id DESC;
    `, {
      from: filters.from,
      to: filters.to,
      tier: cleanTier
    });

    return {
      filters: { ...filters, tier: cleanTier },
      tierDistribution: result.recordsets[0],
      newMembersTimeline: result.recordsets[1],
      history: result.recordsets[2]
    };
  }
}

module.exports = AdminReportsRepository;

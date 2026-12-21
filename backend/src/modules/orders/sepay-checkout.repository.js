const { sql, poolPromise, query } = require('../../config/db');
const Orders = require('./orders.repository');
const VouchersRepository = require('../vouchers/vouchers.repository');
const { ORDER_HOLD_MINUTES } = require('./orders.constants');

const sessionStatus = `SELECT *, CASE WHEN expired = 1 OR expires_at <= SYSUTCDATETIME()
  THEN 1 ELSE 0 END AS past_deadline FROM dbo.sepay_checkout_sessions`;

async function transact(work) {
  const transaction = new sql.Transaction(await poolPromise);
  await transaction.begin();
  try {
    const result = await work(transaction);
    await transaction.commit();
    return result;
  } catch (error) {
    await Orders.safeRollback(transaction, 'SePay checkout');
    throw error;
  }
}

function forSession(transaction, code) {
  return new sql.Request(transaction).input('code', sql.NVarChar(50), code);
}

async function release(transaction, session) {
  const items = JSON.parse(session.items).sort((a, b) => a.variant_id - b.variant_id);
  for (const item of items) {
    const res = await new sql.Request(transaction)
      .input('variantId', sql.Int, item.variant_id)
      .input('quantity', sql.Int, item.quantity)
      .query(`
        UPDATE product_variants SET stock_quantity = stock_quantity + @quantity
        OUTPUT DELETED.product_id, DELETED.stock_quantity AS stock_before, INSERTED.stock_quantity AS stock_after
        WHERE id = @variantId
      `);
    const mv = res.recordset[0];
    if (mv) {
      await new sql.Request(transaction)
        .input('variantId', sql.Int, item.variant_id)
        .input('productId', sql.Int, mv.product_id)
        .input('delta', sql.Int, Number(item.quantity))
        .input('before', sql.Int, mv.stock_before)
        .input('after', sql.Int, mv.stock_after)
        .input('sourceRef', sql.NVarChar(100), session.code)
        .query(`
          IF OBJECT_ID('dbo.inventory_movements', 'U') IS NOT NULL
            INSERT INTO dbo.inventory_movements
              (variant_id, product_id, movement_type, quantity_delta, stock_before, stock_after, source_type, source_ref, note)
            VALUES (@variantId, @productId, N'RELEASE', @delta, @before, @after, N'SEPAY_SESSION', @sourceRef, N'Giải phóng tồn kho phiên SePay hết hạn')
        `);
    }
  }
  await Orders.releaseInventoryUnitReservation(transaction, {
    sourceRef: session.code,
    reason: 'Giải phóng tồn kho phiên SePay'
  });
  if (session.coupon_id) {
    await new sql.Request(transaction).input('couponId', sql.Int, session.coupon_id)
      .query('UPDATE coupons SET used_count = used_count - 1 WHERE id = @couponId AND used_count > 0');
  }
  if (session.customer_voucher_id) {
    await VouchersRepository.releaseReservation(transaction, {
      voucherId: session.customer_voucher_id,
      orderCode: session.code
    });
  }
  await forSession(transaction, session.code).query('UPDATE dbo.sepay_checkout_sessions SET expired = 1 WHERE code = @code');
}

class SepayCheckoutRepository {
  static async create(orderData, items, couponId, customerVoucherId) {
    return transact(async transaction => {
      await Orders.reserveCheckout(transaction, items, couponId, { sourceType: 'SEPAY_SESSION', sourceRef: orderData.orderCode, actorId: orderData.userId, customerVoucherId, userId: orderData.userId });
      const result = await forSession(transaction, orderData.orderCode)
        .input('userId', sql.Int, orderData.userId)
        .input('requestKey', sql.UniqueIdentifier, orderData.checkoutRequestKey || null)
        .input('requestHash', sql.Char(64), orderData.checkoutRequestHash || null)
        .input('orderData', sql.NVarChar(sql.MAX), JSON.stringify(orderData))
        .input('items', sql.NVarChar(sql.MAX), JSON.stringify(items))
        .input('couponId', sql.Int, couponId)
        .input('customerVoucherId', sql.BigInt, customerVoucherId ? Number(customerVoucherId) : null)
        .input('amount', sql.Decimal(18, 2), orderData.totalAmount)
        .input('ttl', sql.Int, ORDER_HOLD_MINUTES)
        .query(`
          INSERT INTO dbo.sepay_checkout_sessions
            (code, user_id, request_key, request_hash, order_data, items, coupon_id, customer_voucher_id, total_amount, expires_at)
          OUTPUT INSERTED.*
          VALUES (@code, @userId, @requestKey, @requestHash, @orderData, @items, @couponId, @customerVoucherId, @amount,
            DATEADD(minute, @ttl, SYSUTCDATETIME()))
        `);
      return result.recordset[0];
    });
  }

  static async findByRequest(userId, requestKey) {
    const result = await (await poolPromise).request()
      .input('userId', sql.Int, userId).input('requestKey', sql.UniqueIdentifier, requestKey)
      .query(sessionStatus + ' WHERE user_id = @userId AND request_key = @requestKey');
    return result.recordset[0];
  }

  static async findByCode(code) {
    const result = await query(sessionStatus + ' WHERE code = @code', { code });
    return result.recordset[0];
  }

  static async releaseExpired() {
    const due = await query(`
      SELECT TOP (100) code FROM dbo.sepay_checkout_sessions
      WHERE expired = 0 AND order_id IS NULL AND expires_at <= SYSUTCDATETIME()
      ORDER BY expires_at
    `);
    const released = [];
    for (const { code } of due.recordset) {
      const changed = await transact(async transaction => {
        const result = await forSession(transaction, code)
          .query(sessionStatus + ' WITH (UPDLOCK, ROWLOCK) WHERE code = @code');
        const session = result.recordset[0];
        if (!session || session.order_id || session.expired || !session.past_deadline) return false;
        await release(transaction, session);
        return true;
      });
      if (changed) released.push({ orderCode: code, success: true });
    }
    return released;
  }

  static async cancelByCode(code, userId) {
    return transact(async transaction => {
      const result = await forSession(transaction, code)
        .query(sessionStatus + ' WITH (UPDLOCK, ROWLOCK) WHERE code = @code');
      const session = result.recordset[0];
      if (!session) {
        const err = new Error(`Không tìm thấy phiên thanh toán ${code}`);
        err.statusCode = 404;
        throw err;
      }
      if (Number(session.user_id) !== Number(userId)) {
        const err = new Error('Bạn không có quyền hủy phiên thanh toán này.');
        err.statusCode = 403;
        throw err;
      }
      if (session.order_id) {
        const err = new Error('Phiên thanh toán đã chuyển thành đơn hàng và không thể hủy theo mã phiên.');
        err.statusCode = 409;
        throw err;
      }
      if (!session.expired) await release(transaction, session);
      return {
        orderId: null,
        orderCode: session.code,
        status: 'CANCELLED',
        paymentStatus: Number(session.received_amount) > 0 ? 'PARTIALLY_PAID' : 'UNPAID',
        released: !session.expired
      };
    });
  }

  /**
   * Gia hạn lease tồn kho trong lúc cửa sổ QR vẫn đang được khách mở.
   * expires_at vẫn là mốc dự phòng để xử lý trường hợp trình duyệt mất kết nối/crash.
   */
  static async heartbeat(code, userId) {
    return transact(async transaction => {
      const result = await forSession(transaction, code)
        .query(sessionStatus + ' WITH (UPDLOCK, ROWLOCK) WHERE code = @code');
      const session = result.recordset[0];
      if (!session) {
        const err = new Error(`Không tìm thấy phiên thanh toán ${code}`);
        err.statusCode = 404;
        throw err;
      }
      if (Number(session.user_id) !== Number(userId)) {
        const err = new Error('Bạn không có quyền duy trì phiên thanh toán này.');
        err.statusCode = 403;
        throw err;
      }
      if (session.order_id) {
        return {
          orderId: session.order_id,
          orderCode: session.code,
          status: 'PAID',
          paymentStatus: 'PAID',
          holdExpiresAt: null
        };
      }
      if (session.expired || session.past_deadline) {
        if (!session.expired) await release(transaction, session);
        return {
          orderId: null,
          orderCode: session.code,
          status: 'CANCELLED',
          paymentStatus: Number(session.received_amount) > 0 ? 'PARTIALLY_PAID' : 'UNPAID',
          released: true,
          holdExpiresAt: null
        };
      }

      const renewed = await forSession(transaction, code)
        .input('ttl', sql.Int, ORDER_HOLD_MINUTES)
        .query(`
          UPDATE dbo.sepay_checkout_sessions
          SET expires_at = DATEADD(minute, @ttl, SYSUTCDATETIME())
          OUTPUT INSERTED.expires_at
          WHERE code = @code AND expired = 0 AND order_id IS NULL
        `);
      return {
        orderId: null,
        orderCode: session.code,
        status: 'PENDING',
        paymentStatus: Number(session.received_amount) > 0 ? 'PARTIALLY_PAID' : 'UNPAID',
        holdExpiresAt: renewed.recordset[0]?.expires_at ? new Date(renewed.recordset[0].expires_at).toISOString() : null
      };
    });
  }

  static async recordTransfer(code, transactionCode, amount) {
    try {
      return await transact(async transaction => {
        const result = await forSession(transaction, code)
          .query(sessionStatus + ' WITH (UPDLOCK, ROWLOCK) WHERE code = @code');
        const session = result.recordset[0];
        if (!session) return null;
        const late = !session.order_id && (
          Boolean(session.expired) ||
          Boolean(session.past_deadline) ||
          session.user_id === null
        );
        await forSession(transaction, code)
          .input('transactionCode', sql.NVarChar(64), transactionCode)
          .input('amount', sql.Decimal(18,2), amount)
          .input('late', sql.Bit, late)
          .query(`
            INSERT INTO dbo.sepay_checkout_transfers (transaction_code, checkout_code, amount, late)
            VALUES (@transactionCode, @code, @amount, @late);
          `);
        if (late) {
          if (!session.expired) await release(transaction, session);
          await forSession(transaction, code)
            .input('transactionCode', sql.NVarChar(64), transactionCode)
            .input('amount', sql.Decimal(18, 2), amount)
            .query(`
              IF OBJECT_ID('dbo.sepay_unmatched_transactions', 'U') IS NOT NULL
                AND NOT EXISTS (
                  SELECT 1 FROM dbo.sepay_unmatched_transactions
                  WHERE transaction_code = @transactionCode
                )
                INSERT INTO dbo.sepay_unmatched_transactions
                  (transaction_code, gateway, transfer_type, amount, content, matched_status, matched_order_code)
                VALUES (@transactionCode, N'SePay', N'in', @amount,
                  CONCAT(N'Thanh toán trễ phiên ', @code), N'UNMATCHED', @code);
            `);
          return { late: true };
        }

        const balance = await forSession(transaction, code)
          .input('amount', sql.Decimal(18, 2), amount)
          .query(`
            UPDATE dbo.sepay_checkout_sessions SET received_amount = received_amount + @amount
            OUTPUT INSERTED.received_amount WHERE code = @code
          `);
        const received = Number(balance.recordset[0].received_amount);
        const total = Number(session.total_amount);
        if (received < total) return { paid: false, received, total };

        let orderId = session.order_id;
        if (!orderId) {
          const data = JSON.parse(session.order_data);
          orderId = await Orders.insertOrder(transaction, { ...data, status: 'PENDING', paymentStatus: 'PAID' }, JSON.parse(session.items));
          await forSession(transaction, code).input('orderId', sql.Int, orderId)
            .query('UPDATE dbo.sepay_checkout_sessions SET order_id = @orderId WHERE code = @code');
        }
        await forSession(transaction, code).input('orderId', sql.Int, orderId)
          .input('transactionCode', sql.NVarChar(64), transactionCode)
          .input('alreadyPaid', sql.Bit, Boolean(session.order_id))
          .query(`
            INSERT INTO payment_transactions
              (transaction_code, order_id, payment_method, amount, gateway_response_code, status, paid_at)
            SELECT transaction_code, @orderId, 'SEPAY_QR', amount, '00',
              CASE WHEN @alreadyPaid = 1 THEN 'OVERPAYMENT_OR_EXTRA' ELSE 'SUCCESS' END,
              paid_at
            FROM dbo.sepay_checkout_transfers
            WHERE checkout_code = @code AND late = 0 AND (@alreadyPaid = 0 OR transaction_code = @transactionCode)
          `);
        return { paid: true, created: !session.order_id, orderId, userId: session.user_id, total, received };
      });
    } catch (error) {
      if (error.number === 2601 || error.number === 2627) {
        const duplicate = await query('SELECT transaction_code FROM dbo.sepay_checkout_transfers WHERE transaction_code = @transactionCode', { transactionCode });
        if (duplicate.recordset.length) return { duplicate: true };
      }
      throw error;
    }
  }
}

module.exports = SepayCheckoutRepository;

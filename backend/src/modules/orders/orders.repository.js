const { sql, poolPromise, query } = require('../../config/db');
const { OrderStateMachine } = require('./orders.state-machine');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const VouchersRepository = require('../vouchers/vouchers.repository');
const InventoryUnitsRepository = require('../inventory/inventory-units.repository');
const { emitRevenueChanged } = require('../admin/revenue.events');

/**
 * OrderRepository - Tầng tương tác CSDL cho Đơn hàng & Tồn kho
 * Áp dụng Strict SQL Parameterization và Atomic SQL Transactions
 */
class OrderRepository {
  /**
   * Tra cứu thông tin sản phẩm và biến thể từ DB (để lấy giá gốc và kiểm tra tồn kho)
   */
  static async resolveItemDetails(item) {
    const suppliedVariant = item.variantId ?? item.variant_id;
    const rawId = item.productId ?? item.id;
    const variantId = suppliedVariant === undefined || suppliedVariant === null ? null : Number(suppliedVariant);
    const productId = /^\d+$/.test(String(rawId)) ? Number(rawId) : null;
    if ([variantId, productId].some(id => id !== null && (!Number.isInteger(id) || id < 1 || id > 2147483647))) return null;
    if (variantId === null && productId === null && !rawId && !item.name) return null;
    const result = await query(`
      SELECT TOP (1) pv.id AS variant_id, pv.product_id, p.category_id, pv.size, pv.color,
        pv.stock_quantity, pv.variant_price, COALESCE(pv.cost_price, p.cost_price) AS unit_cost, pv.sku, p.name AS product_name,
        p.is_active AS product_active, picture.image_url AS product_image_url
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      OUTER APPLY (
        SELECT TOP (1) image_url FROM product_images WHERE product_id = p.id
        ORDER BY is_thumbnail DESC, id ASC
      ) picture
      WHERE (@variantId IS NULL OR pv.id = @variantId)
        AND (@productId IS NULL OR p.id = @productId)
        AND (@variantId IS NOT NULL OR @productId IS NULL OR @name IS NULL OR p.name = @name)
        AND (@variantId IS NOT NULL OR @productId IS NOT NULL OR p.slug = @slug OR p.name = @name)
        AND (@variantId IS NOT NULL OR @size IS NULL OR pv.size = @size)
        AND (@variantId IS NOT NULL OR @color IS NULL OR pv.color = @color)
      ORDER BY CASE WHEN pv.stock_quantity > 0 THEN 0 ELSE 1 END, pv.id
    `, {
      variantId, productId,
      slug: typeof rawId === 'string' ? rawId.replace(/^prod-/, '') : null,
      name: typeof item.name === 'string' ? item.name.trim() : null,
      size: item.size ? String(item.size).trim() : null,
      color: item.color ? String(item.color).trim() : null
    });
    return result.recordset[0] || null;
  }

  /**
   * Tra cứu thông tin mã giảm giá
   */
  static async findCouponByCode(code) {
    if (!code) return null;
    const res = await query(`
      SELECT * FROM coupons 
      WHERE code = @code
        AND is_active = 1
        AND (expiry_date IS NULL OR expiry_date >= SYSUTCDATETIME())
        AND (usage_limit IS NULL OR ISNULL(used_count, 0) < usage_limit)
    `, { code: String(code).trim().toUpperCase() });
    return res.recordset[0] || null;
  }

  /**
   * Helper Rollback an toàn:
   * - Không phụ thuộc thuộc tính private (transaction._aborted)
   * - Bắt và ghi log cảnh báo an toàn nếu rollback thất bại do kết nối đã ngắt/đã đóng
   * - Tuyệt đối không che giấu lỗi database gốc
   */
  static async safeRollback(transaction, contextMsg = '') {
    if (!transaction) return;
    try {
      await transaction.rollback();
    } catch (rbErr) {
      console.warn(`[DB Transaction Warning] Rollback ${contextMsg ? `(${contextMsg}): ` : ''}${rbErr.message}`);
    }
  }

  static async releaseInventoryUnitReservation(transaction, options = {}) {
    return InventoryUnitsRepository.releaseReservation(transaction, options);
  }

  /**
   * Tạo Đơn Hàng & Giữ Tồn Kho Nguyên Tử (Atomic SQL Transaction)
   */
  static async createOrderWithReservation({ orderData, items, couponId, customerVoucherId }) {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
      await this.reserveCheckout(transaction, items, couponId, { sourceType: 'ORDER', sourceRef: orderData.orderCode, actorId: orderData.userId, customerVoucherId, userId: orderData.userId });
      const orderId = await this.insertOrder(transaction, orderData, items);
      await transaction.commit();
      return orderId;
    } catch (err) {
      await OrderRepository.safeRollback(transaction, 'createOrderWithReservation');
      throw err;
    }
  }

  static async insertOrder(transaction, orderData, items) {
    const orderReq = new sql.Request(transaction);
    orderReq.input('userId', sql.Int, orderData.userId || null);
    orderReq.input('orderCode', sql.NVarChar(50), orderData.orderCode);
    orderReq.input('totalAmount', sql.Decimal(18, 2), orderData.totalAmount);
    orderReq.input('discountAmount', sql.Decimal(18, 2), orderData.discountAmount || 0);
    orderReq.input('shippingFee', sql.Decimal(18, 2), orderData.shippingFee || 0);
    orderReq.input('shippingAddress', sql.NVarChar(sql.MAX), orderData.shippingAddress);
    orderReq.input('phoneNumber', sql.NVarChar(20), orderData.phoneNumber);
    orderReq.input('paymentMethod', sql.NVarChar(30), orderData.paymentMethod);
    orderReq.input('paymentStatus', sql.NVarChar(30), orderData.paymentStatus);
    orderReq.input('trackingCode', sql.NVarChar(50), orderData.trackingCode);
    orderReq.input('status', sql.NVarChar(30), orderData.status);
    orderReq.input('checkoutRequestKey', sql.UniqueIdentifier, orderData.checkoutRequestKey || null);
    orderReq.input('checkoutRequestHash', sql.Char(64), orderData.checkoutRequestHash || null);
    orderReq.input('customerVoucherId', sql.BigInt, orderData.customerVoucherId ? Number(orderData.customerVoucherId) : null);

    const orderInsertRes = await orderReq.query(`
      INSERT INTO orders (
        user_id, order_code, total_amount, discount_amount, shipping_fee,
        shipping_address, phone_number, payment_method, payment_status,
        tracking_code, status, created_at, paid_at, completed_at, checkout_request_key, checkout_request_hash, customer_voucher_id
      )
      OUTPUT INSERTED.id
      VALUES (
        @userId, @orderCode, @totalAmount, @discountAmount, @shippingFee,
        @shippingAddress, @phoneNumber, @paymentMethod, @paymentStatus,
        @trackingCode, @status, SYSDATETIME(),
        CASE WHEN @paymentStatus = 'PAID' THEN SYSDATETIME() ELSE NULL END,
        CASE WHEN @status = 'COMPLETED' THEN SYSDATETIME() ELSE NULL END,
        @checkoutRequestKey, @checkoutRequestHash, @customerVoucherId
      )
    `);

    const orderId = orderInsertRes.recordset[0].id;

    if (orderData.customerVoucherId) {
      await VouchersRepository.consumeForOrder(transaction, {
        voucherId: orderData.customerVoucherId,
        userId: orderData.userId,
        orderId,
        orderCode: orderData.orderCode
      });
    }

    await new sql.Request(transaction)
      .input('orderId', sql.Int, orderId)
      .input('toStatus', sql.NVarChar(30), orderData.status)
      .input('changedBy', sql.Int, orderData.userId || null)
      .input('note', sql.NVarChar(500), 'Khởi tạo đơn hàng')
      .query(`
        IF OBJECT_ID('dbo.order_status_history', 'U') IS NOT NULL
          INSERT INTO dbo.order_status_history (order_id, from_status, to_status, changed_by, note)
          VALUES (@orderId, NULL, @toStatus, @changedBy, @note)
      `);

    const itemBindings = [];
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const itemReq = new sql.Request(transaction);
      itemReq.input('orderId', sql.Int, orderId);
      itemReq.input('variantId', sql.Int, item.variant_id || null);
      itemReq.input('quantity', sql.Int, item.quantity);
      itemReq.input('price', sql.Decimal(18, 2), item.price);
      itemReq.input('unitCost', sql.Decimal(18, 2), item.unit_cost !== undefined && item.unit_cost !== null ? Number(item.unit_cost) : null);
      itemReq.input('productName', sql.NVarChar(200), item.product_name || null);
      itemReq.input('productImage', sql.NVarChar(sql.MAX), item.product_image_url || null);
      itemReq.input('sku', sql.NVarChar(50), item.sku || null);
      itemReq.input('size', sql.NVarChar(20), item.size || null);
      itemReq.input('color', sql.NVarChar(100), item.color || null);

      const itemResult = await itemReq.query(`
        INSERT INTO order_items (order_id, variant_id, quantity, price, unit_cost, product_name, sku, size, color, product_image_url)
        OUTPUT INSERTED.id
        VALUES (@orderId, @variantId, @quantity, @price, @unitCost, @productName, @sku, @size, @color, @productImage)
      `);
      itemBindings.push({
        lineNo: Number.isInteger(Number(item.line_no)) ? Number(item.line_no) : index,
        orderItemId: itemResult.recordset[0].id
      });
    }
    await InventoryUnitsRepository.attachReservationByItemIds(transaction, {
      sourceRef: orderData.orderCode,
      orderId,
      itemBindings,
      sourceType: orderData.inventoryReservationSourceType || null
    });
    if (String(orderData.status).toUpperCase() === 'COMPLETED') {
      await InventoryUnitsRepository.markOrderSold(transaction, { orderId, actorId: orderData.userId || null });
    }
    return orderId;
  }

  static async reserveCheckout(transaction, items, couponId, ref = {}) {
    for (const item of [...items].sort((left, right) => left.variant_id - right.variant_id)) {
      if (item.variant_id) {
        const stockReq = new sql.Request(transaction);
        stockReq.input('variantId', sql.Int, item.variant_id);
        stockReq.input('quantity', sql.Int, item.quantity);

        // UPDLOCK & ROWLOCK để tránh Deadlock và Race condition
        const stockRes = await stockReq.query(`
          UPDATE product_variants WITH (UPDLOCK, ROWLOCK)
          SET stock_quantity = stock_quantity - @quantity
          OUTPUT DELETED.product_id, DELETED.stock_quantity AS stock_before, INSERTED.stock_quantity AS stock_after
          WHERE id = @variantId AND stock_quantity >= @quantity
        `);

        if (stockRes.rowsAffected[0] === 0) {
          throw new Error(`Sản phẩm "${item.product_name}" (Biến thể: ${item.size} / ${item.color}) hiện không đủ tồn kho để đặt hàng.`);
        }
        const movementRow = stockRes.recordset[0];
        await new sql.Request(transaction)
          .input('variantId', sql.Int, item.variant_id)
          .input('productId', sql.Int, movementRow.product_id)
          .input('delta', sql.Int, -Number(item.quantity))
          .input('before', sql.Int, movementRow.stock_before)
          .input('after', sql.Int, movementRow.stock_after)
          .input('sourceType', sql.NVarChar(50), ref.sourceType || 'ORDER')
          .input('sourceRef', sql.NVarChar(100), ref.sourceRef || null)
          .input('actorId', sql.Int, ref.actorId || null)
          .query(`
            IF OBJECT_ID('dbo.inventory_movements', 'U') IS NOT NULL
              INSERT INTO dbo.inventory_movements
                (variant_id, product_id, movement_type, quantity_delta, stock_before, stock_after, source_type, source_ref, note, actor_id)
              VALUES (@variantId, @productId, N'RESERVE', @delta, @before, @after, @sourceType, @sourceRef, N'Giữ tồn kho khi đặt hàng', @actorId)
          `);
        await InventoryUnitsRepository.reserveUnits(transaction, item, {
          sourceType: ref.sourceType || 'ORDER',
          sourceRef: ref.sourceRef,
          actorId: ref.actorId || null
        });
      }
    }

    if (couponId) {
      const cpReq = new sql.Request(transaction);
      cpReq.input('couponId', sql.Int, couponId);
      const cpRes = await cpReq.query(`
        UPDATE coupons WITH (UPDLOCK, ROWLOCK)
        SET used_count = ISNULL(used_count, 0) + 1
        WHERE id = @couponId AND (usage_limit IS NULL OR ISNULL(used_count, 0) < usage_limit)
      `);

      if (cpRes.rowsAffected[0] === 0) {
        throw new Error('Mã ưu đãi đã hết lượt sử dụng trong khi bạn đang đặt hàng.');
      }
    }

    if (ref.customerVoucherId) {
      await VouchersRepository.reserveForCheckout(transaction, {
        voucherId: ref.customerVoucherId,
        userId: ref.userId || ref.actorId,
        orderCode: ref.sourceRef
      });
    }
  }

  /**
   * Hủy đơn hàng và Hoàn lại tồn kho (Chống hoàn kho trùng lặp)
   */
  static async cancelAndRestockOrder(orderId, reason = 'Khách hủy hoặc hết hạn thanh toán', { refundEligible = true, refundExclusionReason = null } = {}) {
    reason = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 500) : 'Hủy đơn hàng';
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
      // 1. Kiểm tra trạng thái hiện tại (chỉ hoàn kho nếu đơn đang PENDING hoặc CONFIRMED)
      const checkReq = new sql.Request(transaction);
      checkReq.input('orderId', sql.Int, orderId);
      const checkRes = await checkReq.query(`
        SELECT id, status, payment_status, order_code, total_amount
        FROM orders WITH (UPDLOCK, ROWLOCK)
        WHERE id = @orderId
      `);

      if (checkRes.recordset.length === 0) {
        throw new Error(`Không tìm thấy đơn hàng #${orderId}`);
      }

      const order = checkRes.recordset[0];
      const refundAllowedAtCancellation = Boolean(
        ['CONFIRMED', 'PROCESSING'].includes(String(order.status).toUpperCase())
        && ['PAID', 'PARTIALLY_PAID'].includes(String(order.payment_status).toUpperCase())
      );
      if (order.status === 'CANCELLED') {
        // Đã hủy trước đó rồi, không hoàn kho thêm lần nào nữa
        await OrderRepository.safeRollback(transaction, 'cancelAndRestockOrder: already cancelled');
        return { alreadyCancelled: true, orderCode: order.order_code };
      }

      // Nếu đơn đã được thanh toán thành công qua Webhook, ngăn job hết hạn tự động hủy đơn
      if (order.payment_status === 'PAID' && reason && (reason.includes('Hết hạn') || reason.includes('hết hạn'))) {
        await OrderRepository.safeRollback(transaction, 'cancelAndRestockOrder: paid order');
        return { skippedDueToPayment: true, orderCode: order.order_code };
      }

      if (order.status === 'COMPLETED' || order.status === 'SHIPPED') {
        throw new Error(`Đơn hàng ${order.order_code} đã ở trạng thái ${order.status}, không thể tự động hủy hoàn kho.`);
      }

      // 2. Đổi trạng thái sang CANCELLED và lưu lịch sử
      const cancelReq = new sql.Request(transaction);
      cancelReq.input('orderId', sql.Int, orderId);
      cancelReq.input('refundEligible', sql.Bit, refundAllowedAtCancellation ? 1 : 0);
      cancelReq.input('refundExclusionReason', sql.NVarChar(500), refundExclusionReason);
      await cancelReq.query(`
        UPDATE orders 
        SET status = 'CANCELLED',
            refund_eligible = @refundEligible,
            refund_exclusion_reason = @refundExclusionReason
        WHERE id = @orderId
      `);

      await new sql.Request(transaction)
        .input('orderId', sql.Int, orderId)
        .input('fromStatus', sql.NVarChar(30), order.status)
        .input('note', sql.NVarChar(500), reason || 'Hủy đơn hàng')
        .query(`
          IF OBJECT_ID('dbo.order_status_history', 'U') IS NOT NULL
            INSERT INTO dbo.order_status_history (order_id, from_status, to_status, note)
            VALUES (@orderId, @fromStatus, N'CANCELLED', @note)
        `);

      // 3. Lấy danh sách item để cộng lại kho và ghi sổ biến động
      const itemsReq = new sql.Request(transaction);
      itemsReq.input('orderId', sql.Int, orderId);
      const itemsRes = await itemsReq.query(`
        SELECT variant_id, quantity 
        FROM order_items 
        WHERE order_id = @orderId AND variant_id IS NOT NULL
      `);

      for (const it of itemsRes.recordset) {
        const restockReq = new sql.Request(transaction);
        restockReq.input('variantId', sql.Int, it.variant_id);
        restockReq.input('qty', sql.Int, it.quantity);
        const restockRes = await restockReq.query(`
          UPDATE product_variants 
          SET stock_quantity = stock_quantity + @qty 
          OUTPUT DELETED.product_id, DELETED.stock_quantity AS stock_before, INSERTED.stock_quantity AS stock_after
          WHERE id = @variantId
        `);
        const mv = restockRes.recordset[0];
        if (mv) {
          await new sql.Request(transaction)
            .input('variantId', sql.Int, it.variant_id)
            .input('productId', sql.Int, mv.product_id)
            .input('delta', sql.Int, Number(it.quantity))
            .input('before', sql.Int, mv.stock_before)
            .input('after', sql.Int, mv.stock_after)
            .input('sourceRef', sql.NVarChar(100), order.order_code)
            .input('note', sql.NVarChar(500), reason || 'Hoàn kho do hủy đơn')
            .query(`
              IF OBJECT_ID('dbo.inventory_movements', 'U') IS NOT NULL
                INSERT INTO dbo.inventory_movements
                  (variant_id, product_id, movement_type, quantity_delta, stock_before, stock_after, source_type, source_ref, note)
                VALUES (@variantId, @productId, N'RETURN', @delta, @before, @after, N'ORDER', @sourceRef, @note)
            `);
        }
      }

      await InventoryUnitsRepository.releaseReservation(transaction, {
        sourceRef: order.order_code,
        orderId,
        reason
      });

      const refund = await new sql.Request(transaction)
        .input('orderId', sql.Int, orderId)
        .input('total', sql.Decimal(18, 2), order.payment_status === 'PAID' ? order.total_amount : 0)
        .input('reason', sql.NVarChar(500), reason)
        .input('refundEligible', sql.Bit, refundAllowedAtCancellation ? 1 : 0)
        .query(`
          DECLARE @received decimal(18,2) = (
            SELECT COALESCE(SUM(amount), 0) FROM payment_transactions
            WHERE order_id = @orderId AND status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')
          );
          IF @received = 0 SET @received = @total;
          DECLARE @remaining decimal(18,2) = @received - (
            SELECT COALESCE(SUM(amount), 0) FROM dbo.refund_records
            WHERE order_id = @orderId AND status IN ('PENDING', 'APPROVED', 'CONFIRMED')
          );
          -- Hủy đơn chỉ mở điều kiện hoàn tiền; khách hàng phải gửi yêu cầu hoàn tiền riêng sau đó.
          IF 1 = 0 AND @remaining > 0 AND @refundEligible = 1
            INSERT INTO dbo.refund_records (refund_code, order_id, amount, reason, request_type, status)
            VALUES (CONCAT('RF-CANCEL-', @orderId), @orderId, @remaining, @reason, N'ORDER_CANCELLATION', 'PENDING');
          SELECT CASE WHEN EXISTS (
            SELECT 1 FROM dbo.refund_records WHERE order_id = @orderId AND status = 'PENDING'
          ) THEN 1 ELSE 0 END AS refund_pending;
        `);
      await transaction.commit();
      emitRevenueChanged({ source: 'order_cancelled', orderId: Number(orderId), orderCode: order.order_code });
      return {
        success: true,
        orderCode: order.order_code,
        refundPending: false,
        refundEligible: refundAllowedAtCancellation
      };
    } catch (err) {
      await OrderRepository.safeRollback(transaction, 'cancelAndRestockOrder');
      throw err;
    }
  }

  /**
   * Quét và hủy các đơn hàng SePay đã hết lease dự phòng (heartbeat không còn hoạt động)
   * Bao gồm cả đơn hàng chưa thanh toán (UNPAID) và chưa thanh toán đủ (PARTIALLY_PAID)
   */
  static async releaseExpiredOrders(ttlMinutes = 15) {
    const expiredOrders = await query(`
      SELECT id, order_code, created_at
      FROM orders WITH (UPDLOCK, READPAST)
      WHERE payment_method = 'SEPAY_QR'
        AND payment_status IN ('UNPAID', 'PARTIALLY_PAID')
        AND status = 'PENDING'
        AND created_at < DATEADD(minute, -@ttlMinutes, SYSDATETIME())
    `, { ttlMinutes });

    const results = [];
    for (const ord of expiredOrders.recordset) {
      try {
        const res = await this.cancelAndRestockOrder(ord.id, `Hết hạn thanh toán ${ttlMinutes} phút`);
        results.push({ id: ord.id, orderCode: ord.order_code, success: res.success });
      } catch (err) {
        console.error(`[OrderRepository] Lỗi hoàn kho đơn hết hạn #${ord.id}:`, err.message);
      }
    }
    return results;
  }

  /**
   * Lấy chi tiết đơn hàng theo ID
   */
  static async findById(orderId) {
    const res = await query(`
      SELECT o.*, u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      WHERE o.id = @orderId
    `, { orderId: Number(orderId) });
    return res.recordset[0] || null;
  }

  /**
   * Lấy danh sách đơn hàng của khách hàng theo userId (có phân trang)
   */
  static async findOrdersByUserId(userId, { page = 1, limit = 10, status = null } = {}) {
    const pool = await poolPromise;
    const pg = parsePagination({ page, limit }, 10, 100);
    const statusClause = status === 'CONFIRMED'
      ? " AND status IN ('CONFIRMED', 'PROCESSING')"
      : status ? ' AND status = @status' : '';
    const countRequest = pool.request().input('userId', sql.Int, Number(userId));
    if (status && status !== 'CONFIRMED') countRequest.input('status', sql.NVarChar(30), status);

    const countRes = await countRequest.query(`SELECT COUNT(*) AS total FROM orders WHERE user_id = @userId${statusClause}`);
    const total = countRes.recordset[0].total;

    return {
      items: await this.findOrderSummaries(userId, { offset: pg.offset, limit: pg.limit, status }),
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  static async findOrderSummaries(userId, { offset = 0, limit, status = null } = {}) {
    const params = { userId: Number(userId) };
    const statusClause = status === 'CONFIRMED'
      ? " AND o.status IN ('CONFIRMED', 'PROCESSING')"
      : status ? ' AND o.status = @status' : '';
    if (status && status !== 'CONFIRMED') params.status = status;
    if (limit !== undefined) Object.assign(params, { offset, limit });
    const dataRes = await query(`
        SELECT o.id, o.user_id, o.order_code, o.total_amount, o.discount_amount, o.shipping_fee,
          o.shipping_address, o.phone_number, o.payment_method, o.payment_status,
          o.status, o.tracking_code, o.created_at,
          CASE WHEN o.status = 'CANCELLED'
                     AND o.tracking_code IS NULL
                     AND o.payment_status IN ('PAID', 'PARTIALLY_PAID')
                THEN 1 ELSE COALESCE(o.refund_eligible, 1) END AS refund_eligible,
          CASE WHEN (
            CASE WHEN paid.total_paid > 0 THEN paid.total_paid
                 WHEN o.payment_status = 'PAID' THEN o.total_amount ELSE 0 END
            - refunds.total_refunded
          ) > 0 THEN (
            CASE WHEN paid.total_paid > 0 THEN paid.total_paid
                 WHEN o.payment_status = 'PAID' THEN o.total_amount ELSE 0 END
            - refunds.total_refunded
          ) ELSE 0 END AS refundable_amount,
          (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS items_count,
          firstItem.product_name, firstItem.product_image_url, firstItem.category_name,
          CASE WHEN EXISTS (SELECT 1 FROM dbo.refund_records rr WHERE rr.order_id = o.id AND rr.status IN ('PENDING', 'APPROVED'))
            THEN 1 ELSE 0 END AS refund_pending,
          (SELECT TOP (1) rr.status FROM dbo.refund_records rr WHERE rr.order_id = o.id ORDER BY rr.created_at DESC, rr.id DESC) AS refund_status
        FROM orders o
        OUTER APPLY (
          SELECT TOP (1) COALESCE(NULLIF(oi.product_name, ''), p.name) AS product_name,
            COALESCE(oi.product_image_url, picture.image_url) AS product_image_url, c.name AS category_name
          FROM order_items oi
          LEFT JOIN product_variants pv ON oi.variant_id = pv.id
          LEFT JOIN products p ON pv.product_id = p.id
          LEFT JOIN categories c ON c.id = p.category_id
          OUTER APPLY (
            SELECT TOP (1) image_url FROM product_images WHERE product_id = p.id
              AND (NULLIF(oi.product_name, '') IS NULL OR oi.product_name = p.name)
            ORDER BY is_thumbnail DESC, id ASC
          ) picture
          WHERE oi.order_id = o.id
          ORDER BY oi.id
        ) firstItem
        OUTER APPLY (
          SELECT COALESCE(SUM(pt.amount), 0) AS total_paid
          FROM payment_transactions pt
          WHERE pt.order_id = o.id AND pt.status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')
        ) paid
        OUTER APPLY (
          SELECT COALESCE(SUM(rr.amount), 0) AS total_refunded
          FROM dbo.refund_records rr
          WHERE rr.order_id = o.id AND rr.status IN ('PENDING', 'APPROVED', 'CONFIRMED')
        ) refunds
        WHERE o.user_id = @userId${statusClause}
        ORDER BY o.created_at DESC, o.id DESC
        ${limit !== undefined ? 'OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY' : ''}
      `, params);

    return dataRes.recordset;
  }

  /**
   * Lấy đơn hàng theo mã order_code
   */
  static async findByOrderCode(orderCode) {
    const res = await query(`
      SELECT o.*, u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      WHERE o.order_code = @orderCode
    `, { orderCode: String(orderCode).trim().toUpperCase() });
    return res.recordset[0] || null;
  }

  static async findByCheckoutRequest(userId, requestKey) {
    const pool = await poolPromise;
    const result = await pool.request()
      .input('userId', sql.Int, userId)
      .input('requestKey', sql.UniqueIdentifier, requestKey)
      .query('SELECT * FROM orders WHERE user_id = @userId AND checkout_request_key = @requestKey');
    return result.recordset[0] || null;
  }

  /**
   * Lấy chi tiết các items của đơn hàng
   */
  static async getOrderItems(orderId) {
    const unitsEnabled = await InventoryUnitsRepository.isEnabled();
    const unitAssignmentsSelect = unitsEnabled
      ? `COALESCE((
          SELECT iu.unit_code, a.allocation_status, iu.status AS unit_status
          FROM dbo.inventory_unit_allocations a
          JOIN dbo.inventory_units iu ON iu.id = a.unit_id
          WHERE a.order_item_id = oi.id
          ORDER BY a.id
          FOR JSON PATH
        ), N'[]') AS unit_assignments_json`
      : `N'[]' AS unit_assignments_json`;
    const res = await query(`
      SELECT 
        oi.id,
        oi.order_id,
        oi.variant_id,
        pv.product_id,
        oi.quantity,
        oi.price,
        COALESCE(oi.size, pv.size) AS size,
        COALESCE(oi.color, pv.color) AS color,
        COALESCE(oi.sku, pv.sku) AS sku,
        COALESCE(NULLIF(oi.product_name, ''), p.name) AS product_name,
        COALESCE(oi.product_image_url, picture.image_url) AS product_image_url, c.name AS category_name,
        ${unitAssignmentsSelect}
      FROM order_items oi
      LEFT JOIN product_variants pv ON oi.variant_id = pv.id
      LEFT JOIN products p ON pv.product_id = p.id
      LEFT JOIN categories c ON c.id = p.category_id
      OUTER APPLY (
        SELECT TOP (1) image_url FROM product_images WHERE product_id = p.id
          AND (NULLIF(oi.product_name, '') IS NULL OR oi.product_name = p.name)
        ORDER BY is_thumbnail DESC, id ASC
      ) picture
      WHERE oi.order_id = @orderId
      ORDER BY oi.id
    `, { orderId });
    return res.recordset.map(item => {
      let unitAssignments = [];
      try {
        unitAssignments = JSON.parse(item.unit_assignments_json || '[]');
      } catch {
        unitAssignments = [];
      }
      const { unit_assignments_json: ignored, ...cleanItem } = item;
      return { ...cleanItem, unit_assignments: unitAssignments };
    });
  }

  /**
   * Lấy danh sách đơn hàng cho Admin với tìm kiếm, bộ lọc và phân trang chuyên nghiệp
   */
  static async getAdminOrders({
    page = 1,
    limit = 10,
    search = '',
    status = '',
    paymentStatus = '',
    paymentMethod = '',
    startDate = '',
    endDate = ''
  } = {}) {
    const pool = await poolPromise;
    const pg = parsePagination({ page, limit }, 10, 100);

    const baseWhereClauses = ['1=1'];
    const req = pool.request();

    if (search && search.trim()) {
      baseWhereClauses.push('(o.order_code LIKE @search OR o.phone_number LIKE @search OR u.full_name LIKE @search OR o.shipping_address LIKE @search)');
      req.input('search', sql.NVarChar(100), `%${search.trim()}%`);
    }

    if (paymentStatus && paymentStatus.trim()) {
      const cleanPayStatus = paymentStatus.trim().toUpperCase();
      if (cleanPayStatus === 'UNPAID') {
        baseWhereClauses.push("UPPER(COALESCE(o.payment_status, 'UNPAID')) <> 'PAID'");
      } else {
        baseWhereClauses.push('o.payment_status = @paymentStatus');
        req.input('paymentStatus', sql.NVarChar(30), cleanPayStatus);
      }
    }

    if (paymentMethod && paymentMethod.trim()) {
      baseWhereClauses.push('o.payment_method = @paymentMethod');
      req.input('paymentMethod', sql.NVarChar(30), paymentMethod.trim().toUpperCase());
    }

    if (startDate && startDate.trim()) {
      baseWhereClauses.push('o.created_at >= @startDate');
      req.input('startDate', sql.DateTime2, new Date(startDate));
    }

    if (endDate && endDate.trim()) {
      const end = new Date(endDate);
      end.setDate(end.getDate() + 1);
      baseWhereClauses.push('o.created_at < @endDate');
      req.input('endDate', sql.DateTime2, end);
    }

    const baseWhereSql = baseWhereClauses.join(' AND ');
    const whereClauses = [...baseWhereClauses];
    if (status && status.trim()) {
      const requestedStatus = status.trim().toUpperCase();
      // PROCESSING là trạng thái nội bộ cũ; trên giao diện được gộp vào Đã xác nhận.
      whereClauses.push(requestedStatus === 'CONFIRMED'
        ? "o.status IN ('CONFIRMED', 'PROCESSING')"
        : 'o.status = @status');
      if (requestedStatus !== 'CONFIRMED') req.input('status', sql.NVarChar(30), requestedStatus);
    }
    const whereSql = whereClauses.join(' AND ');

    const countRes = await req.query(`
      SELECT COUNT(*) AS total
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      WHERE ${whereSql};
      SELECT UPPER(o.status) AS status, COUNT(*) AS count
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      WHERE ${baseWhereSql}
      GROUP BY UPPER(o.status);
    `);
    const total = countRes.recordsets[0][0].total;
    const statusCounts = { ALL: 0, PENDING: 0, CONFIRMED: 0, PROCESSING: 0, SHIPPED: 0, COMPLETED: 0, CANCELLED: 0 };
    for (const row of countRes.recordsets[1] || []) {
      const cnt = Number(row.count || 0);
      statusCounts.ALL += cnt;
      if (row.status === 'PROCESSING') {
        statusCounts.CONFIRMED += cnt;
      } else if (row.status && Object.hasOwn(statusCounts, row.status)) {
        statusCounts[row.status] = cnt;
      }
    }

    req.input('offset', sql.Int, pg.offset);
    req.input('limitNum', sql.Int, pg.limit);
    const dataRes = await req.query(`
      SELECT o.*, u.full_name AS customer_name, u.phone AS customer_phone, u.email AS customer_email,
        CASE WHEN EXISTS (SELECT 1 FROM dbo.refund_records rr WHERE rr.order_id = o.id AND rr.status = 'PENDING')
          THEN 1 ELSE 0 END AS refund_pending,
        (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS items_count
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      WHERE ${whereSql}
      ORDER BY o.created_at DESC, o.id DESC
      OFFSET @offset ROWS FETCH NEXT @limitNum ROWS ONLY
    `);

    return {
      items: dataRes.recordset,
      statusCounts,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  /**
   * Lấy tất cả đơn hàng (Admin backward compatible)
   */
  static async getAllOrders() {
    const res = await query(`
      SELECT o.*, u.full_name AS customer_name, u.phone AS customer_phone
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      ORDER BY o.created_at DESC
    `);
    return res.recordset;
  }

  /**
   * Lấy danh sách lịch sử giao dịch thanh toán (Admin)
   */
  static async getAllPaymentTransactions({ page = 1, limit = 10 } = {}) {
    const pool = await poolPromise;
    const pg = parsePagination({ page, limit }, 10, 100);

    const countRes = await pool.request().query('SELECT COUNT(*) AS total FROM payment_transactions');
    const total = countRes.recordset[0].total;

    const res = await pool.request()
      .input('offset', sql.Int, pg.offset)
      .input('limitNum', sql.Int, pg.limit)
      .query(`
        SELECT pt.*, o.order_code, o.total_amount AS order_total, o.status AS order_status
        FROM payment_transactions pt
        LEFT JOIN orders o ON pt.order_id = o.id
        ORDER BY pt.paid_at DESC
        OFFSET @offset ROWS FETCH NEXT @limitNum ROWS ONLY
      `);

    return {
      items: res.recordset,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  /**
   * Cập nhật trạng thái đơn hàng (Admin) - Ghi lịch sử trạng thái, mốc hoàn tất và thu tiền COD
   */
  static async updateStatus(id, status, actor = null, trackingCode = null) {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const currentRes = await new sql.Request(transaction)
        .input('id', sql.Int, id)
        .query(`SELECT id, order_code, status, payment_method, payment_status, total_amount, completed_at, paid_at FROM orders WITH (UPDLOCK, ROWLOCK) WHERE id = @id`);
      const order = currentRes.recordset[0];
      if (!order) {
        await OrderRepository.safeRollback(transaction, 'updateStatus: missing order');
        return false;
      }

      // Không được chuyển sang ĐANG GIAO nếu đơn đã có khoản hoàn đang chờ,
      // đã duyệt hoặc đã xác nhận hoàn tất.
      if (status === 'SHIPPED') {
        const refundRes = await new sql.Request(transaction)
          .input('orderId', sql.Int, id)
          .query(`
            SELECT COUNT(*) AS refund_count
            FROM dbo.refund_records WITH (UPDLOCK, HOLDLOCK)
            WHERE order_id = @orderId AND status IN ('PENDING', 'APPROVED', 'CONFIRMED')
          `);
        if (Number(refundRes.recordset[0]?.refund_count || 0) > 0) {
          await OrderRepository.safeRollback(transaction, 'updateStatus: refund blocks shipment');
          const err = new Error('Đơn hàng đang có yêu cầu hoàn tiền, không thể chuyển sang Đang giao hàng.');
          err.statusCode = 400;
          throw err;
        }
      }

      const isCompleting = status === 'COMPLETED';
      OrderStateMachine.validateTransition(order.status, status, order);
      const shouldCollectCod = isCompleting && order.payment_method === 'COD' && order.payment_status === 'UNPAID';

      await new sql.Request(transaction)
        .input('id', sql.Int, id)
        .input('status', sql.NVarChar(30), status)
        .input('trackingCode', sql.NVarChar(50), trackingCode ? String(trackingCode).trim() : null)
        .input('isCompleting', sql.Bit, isCompleting ? 1 : 0)
        .input('collectCod', sql.Bit, shouldCollectCod ? 1 : 0)
        .query(`
          UPDATE orders
          SET status = @status,
              tracking_code = COALESCE(NULLIF(@trackingCode, N''), tracking_code),
              completed_at = CASE WHEN @isCompleting = 1 THEN COALESCE(completed_at, SYSDATETIME()) ELSE completed_at END,
              payment_status = CASE WHEN @collectCod = 1 THEN N'PAID' ELSE payment_status END,
              paid_at = CASE WHEN @collectCod = 1 THEN COALESCE(paid_at, SYSDATETIME()) ELSE paid_at END
          WHERE id = @id
        `);

      if (order.status !== status) {
        await new sql.Request(transaction)
          .input('orderId', sql.Int, id)
          .input('fromStatus', sql.NVarChar(30), order.status)
          .input('toStatus', sql.NVarChar(30), status)
          .input('changedBy', sql.Int, actor?.id || null)
          .input('note', sql.NVarChar(500), shouldCollectCod
            ? 'Hoàn thành đơn & Xác nhận thu tiền COD'
            : status === 'CONFIRMED'
              ? 'Kho đã kiểm tra đủ hàng, xác nhận đơn và xuất kho'
              : status === 'SHIPPED'
                ? 'Bên vận chuyển đã nhận hàng'
                : 'Cập nhật trạng thái đơn hàng')
          .query(`
            IF OBJECT_ID('dbo.order_status_history', 'U') IS NOT NULL
              INSERT INTO dbo.order_status_history (order_id, from_status, to_status, changed_by, note)
              VALUES (@orderId, @fromStatus, @toStatus, @changedBy, @note)
          `);
      }

      if (status === 'CONFIRMED' || status === 'SHIPPED' || isCompleting) {
        await InventoryUnitsRepository.markOrderSold(transaction, {
          orderId: id,
          actorId: actor?.id || null
        });

        // RESERVE đã trừ tồn khả dụng lúc đặt hàng để chống bán vượt tồn.
        // Khi kho xác nhận, đổi bản ghi giữ kho thành EXPORT để sổ kho thể hiện
        // đúng thời điểm xuất hàng mà không trừ tồn lần thứ hai.
        await new sql.Request(transaction)
          .input('orderId', sql.Int, id)
          .query(`
            IF OBJECT_ID('dbo.inventory_movements', 'U') IS NOT NULL
              UPDATE im
              SET movement_type = N'EXPORT',
                  note = N'Kho xác nhận đơn hàng và xuất kho'
              FROM dbo.inventory_movements im
              JOIN dbo.orders o ON o.id = @orderId
              WHERE im.source_type IN (N'ORDER', N'SEPAY_SESSION')
                AND im.source_ref = o.order_code
                AND im.movement_type = N'RESERVE'
          `);
      }

      if (shouldCollectCod && Number(order.total_amount) > 0) {
        await new sql.Request(transaction)
          .input('transCode', sql.NVarChar(64), `COD-${order.order_code}`)
          .input('orderId', sql.Int, order.id)
          .input('amount', sql.Decimal(18, 2), Number(order.total_amount))
          .query(`
            IF NOT EXISTS (SELECT 1 FROM payment_transactions WHERE transaction_code = @transCode)
              INSERT INTO payment_transactions (transaction_code, order_id, payment_method, amount, gateway_response_code, status, paid_at)
              VALUES (@transCode, @orderId, N'COD', @amount, N'00', N'SUCCESS', SYSDATETIME())
          `);
      }

      await transaction.commit();
      emitRevenueChanged({ source: 'order_status_changed', orderId: Number(id), orderCode: order.order_code, status });
      return true;
    } catch (err) {
      await OrderRepository.safeRollback(transaction, 'updateStatus');
      throw err;
    }
  }

  /**
   * Tra cứu giao dịch thanh toán theo transaction_code
   */
  static async findTransactionByCode(transactionCode) {
    if (!transactionCode) return null;
    const res = await query(`
      SELECT * FROM payment_transactions 
      WHERE transaction_code = @transactionCode
    `, { transactionCode: String(transactionCode).trim() });
    return res.recordset[0] || null;
  }

  /**
   * Tính tổng số tiền đã thanh toán thành công của đơn hàng
   */
  static async getPaidAmountForOrder(orderId) {
    const res = await query(`
      SELECT ISNULL(SUM(amount), 0) AS total_paid
      FROM payment_transactions
      WHERE order_id = @orderId AND status = 'SUCCESS'
    `, { orderId });
    return Number(res.recordset[0].total_paid) || 0;
  }

  /**
   * Ghi nhận giao dịch và cập nhật trạng thái đơn hàng nguyên tử (Atomic SQL Transaction & Idempotency)
   */
  static async recordPaymentAndProcessOrder({
    orderId,
    transactionCode,
    paymentMethod = 'SEPAY_QR',
    amount,
    gatewayResponseCode = '00',
    txStatus = 'SUCCESS',
    newPaymentStatus,
    newOrderStatus
  }) {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const current = await new sql.Request(transaction).input('orderId', sql.Int, orderId)
        .query('SELECT status FROM orders WITH (UPDLOCK, ROWLOCK) WHERE id = @orderId');
      const order = current.recordset[0];
      if (!order) throw Object.assign(new Error('Không tìm thấy đơn giao dịch.'), { statusCode: 404 });
      const late = order.status === 'CANCELLED';
      // 1. Kiểm tra sự tồn tại của transaction_code với UPDLOCK, ROWLOCK để chống xử lý đồng thời
      const checkTxReq = new sql.Request(transaction);
      checkTxReq.input('transCode', sql.NVarChar(64), transactionCode);
      const checkTxRes = await checkTxReq.query(`
        SELECT id, transaction_code, order_id, amount, status 
        FROM payment_transactions WITH (UPDLOCK, ROWLOCK)
        WHERE transaction_code = @transCode
      `);

      if (checkTxRes.recordset.length > 0) {
        await OrderRepository.safeRollback(transaction, 'recordPaymentAndProcessOrder: duplicate transaction');
        return {
          duplicate: true,
          existingTransaction: checkTxRes.recordset[0]
        };
      }

      // 2. Chèn vào payment_transactions (Được bảo vệ bởi UNIQUE constraint UQ__payment___DD5740BEE83CA53E)
      const insTxReq = new sql.Request(transaction);
      insTxReq.input('transCode', sql.NVarChar(64), transactionCode);
      insTxReq.input('orderId', sql.Int, orderId);
      insTxReq.input('paymentMethod', sql.NVarChar(30), paymentMethod);
      insTxReq.input('amount', sql.Decimal(18, 2), amount);
      insTxReq.input('gatewayResponseCode', sql.NVarChar(20), gatewayResponseCode);
      insTxReq.input('status', sql.NVarChar(30), late ? 'LATE_PAYMENT' : txStatus);

      const inserted = await insTxReq.query(`
        INSERT INTO payment_transactions (
          transaction_code, order_id, payment_method, amount, gateway_response_code, status, paid_at
        )
        OUTPUT INSERTED.id
        VALUES (
          @transCode, @orderId, @paymentMethod, @amount, @gatewayResponseCode, @status, SYSDATETIME()
        )
      `);

      if (late) {
        await new sql.Request(transaction)
          .input('orderId', sql.Int, orderId)
          .input('transactionId', sql.Int, inserted.recordset[0].id)
          .input('amount', sql.Decimal(18, 2), amount)
          .query(`
            INSERT INTO dbo.refund_records (refund_code, order_id, payment_transaction_id, amount, reason, request_type, status)
            VALUES (CONCAT('RF-LATE-', @transactionId), @orderId, @transactionId, @amount,
              N'Đã nhận chuyển khoản sau khi đơn bị hủy. Cần đối soát và hoàn tiền.', N'OVERPAYMENT', 'PENDING');
          `);
        await transaction.commit();
        emitRevenueChanged({ source: 'payment_recorded', orderId: Number(orderId), transactionCode, late: true });
        return { success: true, late: true, transactionCode };
      }

      // 3. Khóa hàng và cập nhật đơn hàng (nếu có yêu cầu đổi trạng thái)
      if (newPaymentStatus || newOrderStatus) {
        const updateOrderReq = new sql.Request(transaction);
        updateOrderReq.input('orderId', sql.Int, orderId);
        updateOrderReq.input('newPaymentStatus', sql.NVarChar(30), newPaymentStatus || null);
        updateOrderReq.input('newOrderStatus', sql.NVarChar(30), order.status === 'PENDING' ? newOrderStatus || null : null);
        updateOrderReq.input('paymentMethod', sql.NVarChar(30), paymentMethod);

        const prevRes = await updateOrderReq.query(`
          UPDATE orders WITH (UPDLOCK, ROWLOCK)
          SET 
            payment_status = ISNULL(@newPaymentStatus, payment_status),
            status = ISNULL(@newOrderStatus, status),
            payment_method = @paymentMethod,
            paid_at = CASE WHEN @newPaymentStatus = 'PAID' THEN COALESCE(paid_at, SYSDATETIME()) ELSE paid_at END
          OUTPUT DELETED.status AS old_status, INSERTED.status AS new_status
          WHERE id = @orderId
        `);
        const statusRow = prevRes.recordset[0];
        if (statusRow && statusRow.old_status !== statusRow.new_status) {
          await new sql.Request(transaction)
            .input('orderId', sql.Int, orderId)
            .input('fromStatus', sql.NVarChar(30), statusRow.old_status)
            .input('toStatus', sql.NVarChar(30), statusRow.new_status)
            .input('note', sql.NVarChar(500), `Tự động cập nhật từ giao dịch ${transactionCode}`)
            .query(`
              IF OBJECT_ID('dbo.order_status_history', 'U') IS NOT NULL
                INSERT INTO dbo.order_status_history (order_id, from_status, to_status, note)
                VALUES (@orderId, @fromStatus, @toStatus, @note)
            `);
        }
      }

      await transaction.commit();
      emitRevenueChanged({ source: 'payment_recorded', orderId: Number(orderId), transactionCode });
      return { success: true, duplicate: false, transactionCode };
    } catch (err) {
      await OrderRepository.safeRollback(transaction, 'recordPaymentAndProcessOrder: error');
      // Bắt lỗi vi phạm khóa duy nhất SQL Server (Error code 2627 hoặc 2601)
      if (err.number === 2627 || err.number === 2601) {
        return { duplicate: true, constraintViolated: true };
      }
      throw err;
    }
  }

  /**
   * Lưu giao dịch SePay hợp lệ nhưng chưa khớp được mã đơn hàng / phiên để đối soát
   */
  static async recordUnmatchedSepayTransaction({ transactionCode, gateway = null, transferType = 'in', amount, content = '', rawPayload = null }) {
    try {
      const pool = await poolPromise;
      await pool.request()
        .input('transactionCode', sql.NVarChar(64), transactionCode)
        .input('gateway', sql.NVarChar(64), gateway)
        .input('transferType', sql.NVarChar(20), transferType)
        .input('amount', sql.Decimal(18, 2), amount)
        .input('content', sql.NVarChar(sql.MAX), content)
        .input('rawPayload', sql.NVarChar(sql.MAX), rawPayload ? JSON.stringify(rawPayload) : null)
        .query(`
          IF OBJECT_ID('dbo.sepay_unmatched_transactions', 'U') IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM dbo.sepay_unmatched_transactions WHERE transaction_code = @transactionCode)
            INSERT INTO dbo.sepay_unmatched_transactions (transaction_code, gateway, transfer_type, amount, content, raw_payload)
            VALUES (@transactionCode, @gateway, @transferType, @amount, @content, @rawPayload)
        `);
      return { recorded: true };
    } catch (err) {
      if (err.number === 2627 || err.number === 2601) {
        return { duplicate: true };
      }
      throw err;
    }
  }
}

module.exports = OrderRepository;


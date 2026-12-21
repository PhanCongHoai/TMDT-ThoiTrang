const OrderRepository = require('./orders.repository');
const SepayCheckoutRepository = require('./sepay-checkout.repository');
const VouchersRepository = require('../vouchers/vouchers.repository');
const { VouchersService } = require('../vouchers/vouchers.service');
const { SEPAY } = require('../../config/env');
const { createHash } = require('node:crypto');
const {
  ORDER_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHOD,
  ORDER_HOLD_MINUTES
} = require('./orders.constants');
const { OrderStateMachine } = require('./orders.state-machine');
const { query } = require('../../config/db');
const TrackingRepository = require('../tracking/tracking.repository');
const { emitBehaviorEvent } = require('../analytics/analytics.events');
const { vietnamDateKey } = require('../../utils/time');

/**
 * OrderService - Xử lý Business Logic cho Đơn Hàng & Tồn Kho & SePay
 */
class OrderService {
  static getSepayConfig() {
    return SEPAY;
  }

  static resolveSepayTarget(sepayCfg = this.getSepayConfig()) {
    const useVa = Boolean(sepayCfg?.vaEnabled && sepayCfg?.staticVaNumber);
    const bankCode = sepayCfg?.bankCode || 'MBBank';
    const bankShortName = sepayCfg?.bankShortName || (bankCode === 'MBBank' ? 'MB' : bankCode);
    const bankName = sepayCfg?.bankName || bankCode;
    const rawAccountNumber = sepayCfg?.accountNumber || '0388888888';
    const accountNumber = useVa ? sepayCfg.staticVaNumber : rawAccountNumber;
    const accountName = sepayCfg?.accountName || 'AURALIE HAUTE COUTURE';
    const qrTemplate = (useVa ? sepayCfg?.vaQrTemplate : sepayCfg?.qrTemplate) || 'compact';
    return {
      bankCode,
      bankShortName,
      bankName,
      accountNumber,
      rawAccountNumber,
      isVirtualAccount: useVa,
      accountName,
      qrTemplate
    };
  }

  static generateOrderCode(sepayCfg = this.getSepayConfig()) {
    const prefix = String(sepayCfg?.orderCodePrefix || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const dateStr = vietnamDateKey();
    const randSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
    if (prefix) {
      const yyMMdd = dateStr.slice(2).replace(/-/g, '');
      return `${prefix}${yyMMdd}${randSuffix}`;
    }
    return `AUR-${dateStr.replace(/-/g, '')}-${randSuffix}`;
  }

  static extractOrderCodeCandidates(content = '', bodyCode = '') {
    const found = new Set();
    const cleanBodyCode = String(bodyCode || '').trim().toUpperCase();
    if (cleanBodyCode && cleanBodyCode.length >= 4) found.add(cleanBodyCode);

    const text = String(content || '');
    const cfg = this.getSepayConfig();
    const prefix = String(cfg?.orderCodePrefix || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const patterns = [/AUR-\d{8}-[A-Za-z0-9]+/gi, /AUR-\d{4}-\d+/gi, /(?:^|[^A-Z0-9])(DH[-_]?[A-Z0-9]{4,24})(?=$|[^A-Z0-9])/gi];
    if (prefix && prefix !== 'DH') {
      const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      patterns.push(new RegExp(`(?:^|[^A-Z0-9])(${escaped}[-_]?[A-Z0-9]{4,24})(?=$|[^A-Z0-9])`, 'gi'));
    }
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        const token = (match[1] || match[0] || '').trim().toUpperCase();
        if (token) found.add(token);
      }
    }
    return [...found];
  }

  /**
   * Ghi nhận sự kiện purchase phía server-side (idempotent theo orderId, không làm lỗi luồng thanh toán)
   */
  static async recordPurchaseEvent({ orderId, orderCode, userId = null, totalAmount, paymentMethod, items = [], trackingSessionId = null, trackingAnonymousId = null }) {
    try {
      let sessionId = trackingSessionId ? String(trackingSessionId).slice(0, 100) : null;
      let anonymousId = trackingAnonymousId ? String(trackingAnonymousId).slice(0, 100) : null;

      if (!sessionId && userId) {
        const recentSess = await query(`
          SELECT TOP 1 session_id, anonymous_id
          FROM user_sessions
          WHERE user_id = @userId
            AND session_id NOT LIKE 'srv-order-%'
            AND last_activity_at >= DATEADD(HOUR, -24, SYSUTCDATETIME())
          ORDER BY last_activity_at DESC
        `, { userId });
        if (recentSess.recordset[0]) {
          sessionId = recentSess.recordset[0].session_id;
          anonymousId = anonymousId || recentSess.recordset[0].anonymous_id;
        }
      }

      sessionId = sessionId || `srv-order-${orderId}`;
      anonymousId = anonymousId || (userId ? `user-${userId}` : `guest-order-${orderId}`);

      await TrackingRepository.upsertSession({
        sessionId,
        anonymousId,
        userId: userId || null,
        deviceType: 'server',
        browser: 'backend-order-hook',
        operatingSystem: 'server',
        landingPage: '/checkout'
      });

      const firstItem = Array.isArray(items) && items.length > 0 ? items[0] : null;
      const eventProps = {
        order_id: orderId,
        order_code: orderCode,
        total_amount: Number(totalAmount || 0),
        payment_method: paymentMethod,
        item_count: Array.isArray(items) ? items.length : 0,
        source: 'server_verified'
      };
      await TrackingRepository.insertEventsBatch([{
        eventId: `purchase-order-${orderId}`,
        eventName: 'purchase',
        userId: userId || null,
        anonymousId,
        sessionId,
        productId: firstItem && firstItem.product_id ? Number(firstItem.product_id) : null,
        categoryId: null,
        eventTimestamp: new Date(),
        pageUrl: '/checkout/success',
        referrerUrl: null,
        deviceType: 'server',
        browser: 'backend-order-hook',
        operatingSystem: 'server',
        eventProperties: eventProps
      }]);

      emitBehaviorEvent({
        event_name: 'purchase',
        user_id: userId || null,
        anonymous_id: anonymousId,
        session_id: sessionId,
        product_id: firstItem && firstItem.product_id ? Number(firstItem.product_id) : null,
        page_url: '/checkout/success',
        device_type: 'server',
        event_properties: eventProps
      });

      if (userId || anonymousId) {
        await query(`
          UPDATE abandoned_carts
          SET status = N'RECOVERED'
          WHERE status = N'PENDING'
            AND (
              (@userId IS NOT NULL AND user_id = @userId)
              OR (@anonymousId IS NOT NULL AND anonymous_id = @anonymousId)
            )
        `, { userId: userId || null, anonymousId: anonymousId || null });
      }
    } catch (err) {
      console.error(`[Tracking] Non-blocking purchase event error for order ${orderCode}:`, err.message);
    }
  }

  /**
   * Tạo Đơn Hàng & Giữ Tồn Kho (Phase 3.3.1)
   * - Tính giá 100% từ database, không tin tưởng giá từ Frontend.
   * - Xác thực biến thể, tồn kho và trạng thái kích hoạt của sản phẩm.
   * - Xác thực mã giảm giá (coupon) từ CSDL.
   * - Thực thi trong SQL Transaction nguyên tử với UPDLOCK / ROWLOCK.
    * - Giữ hàng khi cửa sổ QR còn mở; 15 phút là lease dự phòng nếu trình duyệt mất kết nối.
   */
  static async createOrder(input) {
    const { checkoutRequestKey, user } = input;
    if (!checkoutRequestKey || !user?.id) return this.createNewOrder(input);
    if (typeof checkoutRequestKey !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(checkoutRequestKey)) {
      const error = new Error('Mã yêu cầu đặt hàng không hợp lệ.');
      error.statusCode = 400;
      throw error;
    }
    const { fullName, phone, address, cartItems, items, paymentMethod, couponCode, customerVoucherId } = input;
    const requestItems = (cartItems || items || []).map(item => ({
      variantId: item.variantId ?? item.variant_id, productId: item.productId ?? item.id,
      name: item.name, size: item.size, color: item.color, quantity: item.quantity ?? item.qty
    }));
    const checkoutRequestHash = createHash('sha256').update(JSON.stringify([
      fullName, phone, address, paymentMethod, couponCode, customerVoucherId, requestItems
    ])).digest('hex');

    const readExisting = async () => {
      const order = await OrderRepository.findByCheckoutRequest(Number(user.id), checkoutRequestKey);
      const session = !order && await SepayCheckoutRepository.findByRequest(Number(user.id), checkoutRequestKey);
      if (!order && !session) return null;
      if ((order?.checkout_request_hash ?? session?.request_hash) !== checkoutRequestHash) {
        const error = new Error('Mã yêu cầu này đã được dùng với thông tin đặt hàng khác.');
        error.statusCode = 409;
        throw error;
      }
      if (order) return this.checkoutResponse(order, await OrderRepository.getOrderItems(order.id));
      return this.checkoutSessionResponse(session);
    };
    const existing = await readExisting();
    if (existing) return existing;
    try {
      return await this.createNewOrder({ ...input, checkoutRequestHash });
    } catch (error) {
      const replay = await readExisting();
      if (replay) return replay;
      throw error;
    }
  }

  static async createNewOrder({ fullName, phone, address, cartItems, items, paymentMethod, couponCode, customerVoucherId, user, checkoutRequestKey, checkoutRequestHash, trackingSessionId, trackingAnonymousId }) {
    if (!user || !user.id) {
      const err = new Error('Vui lòng đăng nhập trước khi đặt hàng.');
      err.statusCode = 401;
      throw err;
    }
    const rawItems = cartItems || items || [];
    if (!rawItems.length) {
      const err = new Error('Giỏ hàng không có sản phẩm');
      err.statusCode = 400;
      throw err;
    }

    // 1. Xác thực và tính giá từng sản phẩm từ Database
    const resolvedItems = [];
    let subtotal = 0;

    for (const rawItem of rawItems) {
      const resolved = await OrderRepository.resolveItemDetails(rawItem);
      if (!resolved) {
        const itemIdentifier = rawItem.name || rawItem.id || rawItem.variantId;
        const err = new Error(`Không tìm thấy sản phẩm "${itemIdentifier}" trong hệ thống.`);
        err.statusCode = 400;
        throw err;
      }

      if (resolved.product_active === false || resolved.product_active === 0) {
        const err = new Error(`Sản phẩm "${resolved.product_name}" hiện đã ngừng kinh doanh.`);
        err.statusCode = 400;
        throw err;
      }

      const qty = Number(rawItem.quantity !== undefined ? rawItem.quantity : rawItem.qty) || 1;
      const currentStock = resolved.stock_quantity !== null && resolved.stock_quantity !== undefined ? Number(resolved.stock_quantity) : 0;
      if (currentStock < qty) {
        const err = new Error(`Sản phẩm "${resolved.product_name}" (${resolved.size} / ${resolved.color}) không đủ tồn kho (còn ${currentStock}, yêu cầu ${qty}).`);
        err.statusCode = 400;
        throw err;
      }

      // Giá chuẩn lấy từ biến thể hoặc giá gốc của sản phẩm
      const itemPrice = Number(resolved.variant_price);
      if (!Number.isFinite(itemPrice) || itemPrice <= 0) {
        const err = new Error(`Sản phẩm "${resolved.product_name}" chưa có giá bán cho size / màu đã chọn.`);
        err.statusCode = 400;
        throw err;
      }
      subtotal += itemPrice * qty;

      resolvedItems.push({
        line_no: resolvedItems.length,
        variant_id: resolved.variant_id,
        product_id: resolved.product_id,
        category_id: resolved.category_id,
        product_name: resolved.product_name,
        product_image_url: resolved.product_image_url,
        size: resolved.size,
        color: resolved.color,
        sku: resolved.sku,
        price: itemPrice,
        unit_cost: resolved.unit_cost !== undefined && resolved.unit_cost !== null ? Number(resolved.unit_cost) : null,
        quantity: qty
      });
    }

    // 2. Kiểm tra Coupon giảm giá từ Database (nếu có)
    let discountAmount = 0;
    let couponId = null;
    let voucherFreeShipping = false;

    if (customerVoucherId !== undefined && customerVoucherId !== null && customerVoucherId !== '') {
      if (couponCode && String(couponCode).trim()) {
        const err = new Error('Chỉ được sử dụng một mã công khai hoặc một voucher trong Ví cho mỗi đơn hàng.');
        err.statusCode = 400;
        throw err;
      }
      if (!Number.isInteger(Number(customerVoucherId)) || Number(customerVoucherId) <= 0) {
        const err = new Error('Voucher khách hàng không hợp lệ.');
        err.statusCode = 400;
        throw err;
      }
      const voucher = await VouchersRepository.findWalletVoucher(Number(user.id), Number(customerVoucherId));
      if (!voucher) {
        const err = new Error('Không tìm thấy voucher trong Ví ưu đãi của tài khoản này.');
        err.statusCode = 404;
        throw err;
      }
      if (voucher.status !== 'AVAILABLE' || voucher.starts_at > new Date() || voucher.expires_at <= new Date() || voucher.template_status !== 'ACTIVE') {
        const err = new Error('Voucher không còn khả dụng hoặc đã hết hạn.');
        err.statusCode = 409;
        throw err;
      }
      const voucherDiscount = VouchersService.calculateDiscount(voucher, resolvedItems, subtotal);
      discountAmount = voucherDiscount.discountAmount;
      voucherFreeShipping = voucherDiscount.freeShipping;
    }

    if (couponCode && String(couponCode).trim()) {
      const coupon = await OrderRepository.findCouponByCode(couponCode);
      if (!coupon) {
        const err = new Error(`Mã giảm giá "${couponCode}" không tồn tại hoặc đã bị vô hiệu hóa.`);
        err.statusCode = 400;
        throw err;
      }

      if (coupon.expiry_date && new Date(coupon.expiry_date) < new Date()) {
        const err = new Error(`Mã giảm giá "${couponCode}" đã hết hạn sử dụng.`);
        err.statusCode = 400;
        throw err;
      }

      if (coupon.usage_limit !== null && coupon.usage_limit !== undefined
        && (coupon.used_count || 0) >= coupon.usage_limit) {
        const err = new Error(`Mã giảm giá "${couponCode}" đã đạt giới hạn lượt sử dụng.`);
        err.statusCode = 400;
        throw err;
      }

      const minOrder = Number(coupon.min_order_amount) || 0;
      if (subtotal < minOrder) {
        const err = new Error(`Đơn hàng phải từ ${minOrder.toLocaleString('vi-VN')} đ để áp dụng mã giảm giá này.`);
        err.statusCode = 400;
        throw err;
      }

      couponId = coupon.id;
      if (coupon.discount_type === 'PERCENT') {
        const percentDiscount = Math.round((subtotal * Number(coupon.discount_value)) / 100);
        discountAmount = coupon.max_discount_amount 
          ? Math.min(percentDiscount, Number(coupon.max_discount_amount)) 
          : percentDiscount;
      } else {
        discountAmount = Number(coupon.discount_value);
      }
      discountAmount = Math.min(discountAmount, subtotal);
    }

    // 3. Không gọi dịch vụ vận chuyển bên ngoài trong luồng đặt hàng.
    // Phí vận chuyển được miễn trong luồng đặt hàng; xử lý đơn vị giao hàng thực hiện sau.
    const shippingFee = 0;
    const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

    // 4. Sinh mã đơn hàng. Mã vận đơn được cập nhật thủ công theo đơn vị vận chuyển.
    const orderCode = this.generateOrderCode();
    const trackingCode = null;

    // 5. Xác định User ID: Nếu đã đăng nhập thì lưu ID, nếu khách vãng lai thì lưu NULL (không mặc định id=2)
    const userId = (user && user.id) ? Number(user.id) : null;

    // 6. Xác định Phương thức & Trạng thái thanh toán
    const effectivePaymentMethod = paymentMethod || PAYMENT_METHOD.SEPAY_QR;
    let paymentStatus = PAYMENT_STATUS.UNPAID;
    let orderStatus = ORDER_STATUS.PENDING;

    if (effectivePaymentMethod === PAYMENT_METHOD.SEPAY_QR && totalAmount === 0) {
      paymentStatus = PAYMENT_STATUS.PAID;
      orderStatus = ORDER_STATUS.PENDING;
    } else if (effectivePaymentMethod === PAYMENT_METHOD.COD) {
      paymentStatus = PAYMENT_STATUS.UNPAID;
      orderStatus = ORDER_STATUS.PENDING;
    } else {
      // SEPAY_QR: Giữ trạng thái PENDING chờ Webhook SePay
      paymentStatus = PAYMENT_STATUS.UNPAID;
      orderStatus = ORDER_STATUS.PENDING;
    }

    const orderData = {
      userId,
      orderCode,
      totalAmount,
      discountAmount,
      shippingFee,
      shippingAddress: address.trim(),
      phoneNumber: phone.trim(),
      paymentMethod: effectivePaymentMethod,
      paymentStatus,
      trackingCode,
      status: orderStatus,
      checkoutRequestKey,
      checkoutRequestHash,
      customerVoucherId: customerVoucherId ? Number(customerVoucherId) : null
    };

    if (effectivePaymentMethod === PAYMENT_METHOD.SEPAY_QR && paymentStatus === PAYMENT_STATUS.UNPAID) {
      return this.checkoutSessionResponse(await SepayCheckoutRepository.create(orderData, resolvedItems, couponId, customerVoucherId));
    }
    const orderId = await OrderRepository.createOrderWithReservation({ orderData, items: resolvedItems, couponId, customerVoucherId });

    const persistedItems = await OrderRepository.getOrderItems(orderId);
    return this.checkoutResponse({
      id: orderId, order_code: orderCode, tracking_code: trackingCode, total_amount: totalAmount,
      discount_amount: discountAmount, shipping_fee: shippingFee, payment_method: effectivePaymentMethod,
      payment_status: paymentStatus, status: orderStatus, created_at: new Date()
    }, persistedItems.length ? persistedItems : resolvedItems);
  }

  static checkoutSessionResponse(session) {
    const data = JSON.parse(session.order_data);
    const response = this.checkoutResponse({
      id: session.order_id || null,
      order_code: session.code,
      tracking_code: session.order_id ? data.trackingCode : null,
      total_amount: data.totalAmount,
      discount_amount: data.discountAmount,
      shipping_fee: data.shippingFee,
      payment_method: data.paymentMethod,
      payment_status: session.order_id ? PAYMENT_STATUS.PAID
        : Number(session.received_amount) > 0 ? PAYMENT_STATUS.PARTIALLY_PAID : PAYMENT_STATUS.UNPAID,
      status: session.order_id ? ORDER_STATUS.PENDING
        : session.past_deadline ? ORDER_STATUS.CANCELLED : ORDER_STATUS.PENDING,
      created_at: session.created_at
    }, JSON.parse(session.items));
    return { ...response, holdExpiresAt: new Date(session.expires_at).toISOString() };
  }

  static checkoutResponse(order, items) {
    const orderCode = order.order_code;
    const totalAmount = Number(order.total_amount);
    const discountAmount = Number(order.discount_amount || 0);
    const shippingFee = Number(order.shipping_fee || 0);
    const createdAt = new Date(order.created_at);
    const sepayTarget = this.resolveSepayTarget();
    const qrCodeUrl = `https://qr.sepay.vn/img?acc=${encodeURIComponent(sepayTarget.accountNumber)}&bank=${encodeURIComponent(sepayTarget.bankShortName)}&amount=${totalAmount}&des=${encodeURIComponent(orderCode)}&template=${encodeURIComponent(sepayTarget.qrTemplate)}`;

    return {
      orderId: order.id,
      orderCode,
      trackingCode: order.tracking_code,
      subtotal: totalAmount + discountAmount - shippingFee,
      discountAmount,
      shippingFee,
      totalAmount,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      status: order.status,
      qrCodeUrl,
      bankInfo: {
        bankCode: sepayTarget.bankCode,
        bankShortName: sepayTarget.bankShortName,
        bankName: sepayTarget.bankName,
        accountNumber: sepayTarget.accountNumber,
        rawAccountNumber: sepayTarget.rawAccountNumber,
        isVirtualAccount: sepayTarget.isVirtualAccount,
        accountName: sepayTarget.accountName,
        transferAmount: totalAmount,
        transferContent: orderCode
      },
      items: items.map(it => ({
        variantId: it.variant_id,
        name: it.product_name,
        image: it.product_image_url || null,
        size: it.size,
        color: it.color,
        price: it.price,
        quantity: it.quantity,
        lineTotal: it.price * it.quantity,
        unitAssignments: it.unit_assignments || it.unitAssignments || []
      })),
      holdExpiresAt: new Date(createdAt.getTime() + ORDER_HOLD_MINUTES * 60 * 1000).toISOString(),
      createdAt: createdAt.toISOString()
    };
  }

  static async syncSepayTransactionsIfNeeded(orderCode) {
    const cfg = this.getSepayConfig();
    if (!cfg?.apiToken || !orderCode || typeof fetch !== 'function') return false;
    const now = Date.now();
    if (this._lastSepaySyncAt && now - this._lastSepaySyncAt < 4000) return false;
    this._lastSepaySyncAt = now;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch('https://my.sepay.vn/userapi/transactions/list?limit=15', {
        headers: { Authorization: `Bearer ${cfg.apiToken}` },
        signal: controller.signal
      });
      if (!res.ok) return false;
      const data = await res.json();
      const targetUpper = String(orderCode).toUpperCase();
      const targetCompact = targetUpper.replace(/[^A-Z0-9]/g, '');
      let synced = false;
      for (const tx of data?.transactions || []) {
        const amountIn = Number(tx.amount_in || 0);
        if (!Number.isFinite(amountIn) || amountIn <= 0) continue;
        if (cfg.vaEnabled && cfg.staticVaNumber && tx.sub_account && String(tx.sub_account).toUpperCase() !== cfg.staticVaNumber.toUpperCase()) {
          continue;
        }
        const txText = `${tx.code || ''} ${tx.transaction_content || ''}`.toUpperCase();
        const txCompact = txText.replace(/[^A-Z0-9]/g, '');
        if (!txText.includes(targetUpper) && !txCompact.includes(targetCompact)) continue;

        const result = await this.processSepayTransaction({
          id: tx.id,
          referenceCode: tx.reference_number || (tx.id ? `SEPAY-${tx.id}` : ''),
          gateway: tx.bank_brand_name || cfg.bankCode,
          transferType: 'in',
          transferAmount: amountIn,
          code: tx.code || orderCode,
          content: tx.transaction_content || tx.code || orderCode,
          subAccount: tx.sub_account || null
        });
        if (result?.success && !result?.ignored) synced = true;
      }
      return synced;
    } catch (_) {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Lấy trạng thái thanh toán đơn hàng (Client Polling)
   */
  static async getPaymentStatus(orderCode, user) {
    let order = await OrderRepository.findByOrderCode(orderCode);
    let session = !order && await SepayCheckoutRepository.findByCode(orderCode);
    if (!order && (!session || Number(session.user_id) !== Number(user?.id))) {
      const err = new Error(`Không tìm thấy đơn hàng ${orderCode}`);
      err.statusCode = 404;
      throw err;
    }

    const needsSync = session
      ? (!session.order_id && !session.past_deadline && !session.expired)
      : (order.payment_method === PAYMENT_METHOD.SEPAY_QR && order.payment_status !== PAYMENT_STATUS.PAID && order.status !== ORDER_STATUS.CANCELLED);

    if (needsSync && await this.syncSepayTransactionsIfNeeded(orderCode)) {
      order = await OrderRepository.findByOrderCode(orderCode);
      session = !order && await SepayCheckoutRepository.findByCode(orderCode);
    }

    if (session) {
      const checkout = this.checkoutSessionResponse(session);
      return {
        orderId: checkout.orderId,
        orderCode: checkout.orderCode,
        paymentMethod: checkout.paymentMethod,
        paymentStatus: checkout.paymentStatus,
        isPaid: checkout.paymentStatus === PAYMENT_STATUS.PAID,
        status: checkout.status,
        totalAmount: checkout.totalAmount
      };
    }
    return {
      orderId: order.id,
      orderCode: order.order_code,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      isPaid: order.payment_status === PAYMENT_STATUS.PAID,
      status: order.status,
      totalAmount: Number(order.total_amount)
    };
  }

  /**
   * Hủy đơn hàng và hoàn lại tồn kho
   */
  static async cancelAndRestock(orderId, reason) {
    return OrderRepository.cancelAndRestockOrder(orderId, reason);
  }

  /**
   * Quét và hủy các phiên/đơn SePay mất heartbeat quá thời gian lease dự phòng
   */
  static async releaseExpiredReservations() {
    const sessions = await SepayCheckoutRepository.releaseExpired();
    return [...sessions, ...await OrderRepository.releaseExpiredOrders(ORDER_HOLD_MINUTES)];
  }

  /**
   * Xác thực SePay Webhook Header
   */
  static authenticateSepayWebhook(headers = {}) {
    const cfg = this.getSepayConfig();
    if (cfg?.webhookRequireSecret === false) return true;

    const expectedKeys = [cfg?.apiKey, cfg?.webhookSecret].filter(Boolean);
    if (!expectedKeys.length) {
      const err = new Error('Webhook SePay chưa được cấu hình khóa xác thực.');
      err.statusCode = 503;
      throw err;
    }
    const authHeader = headers['authorization'] || headers['Authorization'] || '';
    const customSecret = headers['x-sepay-secret'] || headers['x-webhook-secret'] || '';
    const candidate = String(authHeader || customSecret || '').trim();
    const matched = expectedKeys.some(key => (
      candidate === key
      || candidate === `Apikey ${key}`
      || candidate === `Bearer ${key}`
    ));
    if (!matched) {
      const err = new Error('Unauthorized SePay Webhook: API Key không hợp lệ hoặc bị thiếu.');
      err.statusCode = 401;
      throw err;
    }
    return true;
  }

  /**
   * Xử lý SePay Webhook (Phase 3.3.2 - Enterprise Grade)
   * - Xác thực API Key (hoặc chế độ SEPAY_WEBHOOK_REQUIRE_SECRET=false)
   * - Kiểm tra Transaction ID & Tiền vào
   * - Đối chiếu đơn hàng chính xác (hỗ trợ AUR-* và prefix SEPAY_ORDER_CODE_PREFIX như DH*)
   * - Idempotency với Database UNIQUE Constraint
   * - Xử lý chuyển thiếu (PARTIALLY_PAID) / chuyển đúng / chuyển thừa
   * - Xử lý giao dịch đến muộn khi đơn đã bị hủy (LATE_PAYMENT)
   */
  static async handleSepayWebhook(headers, body) {
    this.authenticateSepayWebhook(headers);
    return this.processSepayTransaction(body);
  }

  static async processSepayTransaction(body) {
    const { id, referenceCode, gateway, transferType, transferAmount, content, code } = body || {};

    // 2. Kiểm tra giao dịch tiền vào
    if (transferType && String(transferType).toLowerCase() !== 'in') {
      return {
        success: true,
        ignored: true,
        message: 'Bỏ qua giao dịch vì không phải tiền vào tài khoản (transferType != in)'
      };
    }

    // 3. Kiểm tra Transaction ID
    const rawTxId = referenceCode || id;
    if (!rawTxId) {
      const err = new Error('Thiếu thông tin định danh giao dịch SePay (id hoặc referenceCode)');
      err.statusCode = 400;
      throw err;
    }
    const transactionCode = String(referenceCode || `SEPAY-${id}`).trim();

    // 4. Kiểm tra Idempotency trước (nếu giao dịch đã được ghi nhận trước đó)
    const existingTx = await OrderRepository.findTransactionByCode(transactionCode);
    if (existingTx) {
      return {
        success: true,
        idempotent: true,
        duplicate: true,
        transactionCode,
        message: `Giao dịch ${transactionCode} đã được ghi nhận trước đó. Bỏ qua để bảo đảm Idempotency.`
      };
    }

    // 5. Kiểm tra nội dung chuyển khoản và tìm mã đơn
    const effectiveContent = String(content || code || '').trim();
    if (!effectiveContent) {
      const err = new Error('Nội dung chuyển khoản rỗng');
      err.statusCode = 400;
      throw err;
    }

    let matchedOrder = null;
    for (const checkoutCode of this.extractOrderCodeCandidates(effectiveContent, code)) {
      const session = await SepayCheckoutRepository.findByCode(checkoutCode);
      if (session && !session.order_id) return this.processCheckoutTransfer(checkoutCode, transactionCode, Number(transferAmount));
      matchedOrder = await OrderRepository.findByOrderCode(checkoutCode);
      if (session && matchedOrder?.status !== ORDER_STATUS.CANCELLED) {
        return this.processCheckoutTransfer(checkoutCode, transactionCode, Number(transferAmount));
      }
      if (matchedOrder?.payment_method === PAYMENT_METHOD.SEPAY_QR) break;
      matchedOrder = null;
    }

    if (!matchedOrder) {
      const upperContent = effectiveContent.toUpperCase();
      const compactContent = upperContent.replace(/[^A-Z0-9]/g, '');

      const pendingSessions = await query(`
        SELECT TOP 20 code FROM dbo.sepay_checkout_sessions
        WHERE expired = 0 AND order_id IS NULL
        ORDER BY created_at DESC
      `);
      for (const s of pendingSessions.recordset) {
        const sCode = String(s.code || '').toUpperCase();
        if (sCode && (upperContent.includes(sCode) || compactContent.includes(sCode.replace(/[^A-Z0-9]/g, '')))) {
          return this.processCheckoutTransfer(sCode, transactionCode, Number(transferAmount));
        }
      }

      const pendingOrders = await query(`
        SELECT TOP 20 * FROM orders 
        WHERE payment_method = 'SEPAY_QR' AND payment_status IN ('UNPAID', 'PARTIALLY_PAID')
        ORDER BY created_at DESC
      `);
      for (const ord of pendingOrders.recordset) {
        const oCode = String(ord.order_code || '').toUpperCase();
        if (oCode && (upperContent.includes(oCode) || compactContent.includes(oCode.replace(/[^A-Z0-9]/g, '')))) {
          matchedOrder = ord;
          break;
        }
      }
    }

    if (!matchedOrder) {
      const incomingAmount = Number(transferAmount);
      if (Number.isFinite(incomingAmount) && incomingAmount > 0) {
        await OrderRepository.recordUnmatchedSepayTransaction({
          transactionCode,
          gateway: gateway || null,
          transferType: transferType || 'in',
          amount: incomingAmount,
          content: effectiveContent,
          rawPayload: body
        });
      }
      return {
        success: false,
        notFound: true,
        unmatchedRecorded: Number.isFinite(incomingAmount) && incomingAmount > 0,
        transactionCode,
        message: 'Không tìm thấy đơn hàng khớp với nội dung chuyển khoản ngân hàng. Giao dịch đã được lưu để đối soát.'
      };
    }

    // 6. Kiểm tra số tiền giao dịch
    const currentTransfer = Number(transferAmount);
    if (!Number.isFinite(currentTransfer) || currentTransfer <= 0) {
      const err = new Error('Số tiền chuyển khoản không hợp lệ');
      err.statusCode = 400;
      throw err;
    }

    // 7. Xử lý Giao Dịch Đến Muộn (Late Arrival) khi đơn đã bị hủy / hết hạn
    if (matchedOrder.status === ORDER_STATUS.CANCELLED) {
      // Đơn đã bị hủy (ví dụ hết hạn 15 phút tồn kho đã hoàn lại).
      // TUYỆT ĐỐI KHÔNG tự động chuyển CONFIRMED hay hồi sinh đơn vì kho đã hoàn!
      const recordResult = await OrderRepository.recordPaymentAndProcessOrder({
        orderId: matchedOrder.id,
        transactionCode,
        paymentMethod: PAYMENT_METHOD.SEPAY_QR,
        amount: currentTransfer,
        gatewayResponseCode: '00',
        txStatus: 'LATE_PAYMENT',
        newPaymentStatus: null, // Không đổi sang PAID tự động
        newOrderStatus: null    // Giữ nguyên CANCELLED
      });

      if (recordResult.duplicate) {
        return {
          success: true,
          idempotent: true,
          duplicate: true,
          transactionCode,
          message: `Giao dịch ${transactionCode} đã được ghi nhận trước đó.`
        };
      }

      return {
        success: true,
        latePayment: true,
        orderCode: matchedOrder.order_code,
        status: matchedOrder.status,
        message: `Đơn hàng ${matchedOrder.order_code} đã bị hủy trước đó do hết hạn 15 phút. Giao dịch đã được ghi nhận (LATE_PAYMENT) để bộ phận kế toán đối soát hoàn tiền cho khách.`
      };
    }

    // 8. Đơn đã được PAID trước đó
    if (matchedOrder.payment_status === PAYMENT_STATUS.PAID) {
      const recordResult = await OrderRepository.recordPaymentAndProcessOrder({
        orderId: matchedOrder.id,
        transactionCode,
        paymentMethod: PAYMENT_METHOD.SEPAY_QR,
        amount: currentTransfer,
        gatewayResponseCode: '00',
        txStatus: 'OVERPAYMENT_OR_EXTRA',
        newPaymentStatus: PAYMENT_STATUS.PAID,
        newOrderStatus: null
      });

      return {
        success: true,
        alreadyPaid: true,
        orderCode: matchedOrder.order_code,
        message: `Đơn hàng ${matchedOrder.order_code} đã được thanh toán hoàn tất trước đó. Giao dịch mới được ghi nhận bổ sung.`
      };
    }

    // 9. Tính tổng tiền đã trả và kiểm tra Chuyển thiếu / Chuyển đúng / Chuyển thừa
    const previousPaid = await OrderRepository.getPaidAmountForOrder(matchedOrder.id);
    const totalPaid = previousPaid + currentTransfer;
    const orderTotal = Number(matchedOrder.total_amount);

    let newPaymentStatus = PAYMENT_STATUS.UNPAID;
    let newOrderStatus = matchedOrder.status;
    let paymentDetail = {};

    if (totalPaid < orderTotal) {
      // CHUYỂN THIẾU
      newPaymentStatus = PAYMENT_STATUS.PARTIALLY_PAID;
      newOrderStatus = ORDER_STATUS.PENDING; // Giữ nguyên PENDING, không duyệt đơn
      paymentDetail = {
        type: 'UNDERPAID',
        missingAmount: orderTotal - totalPaid,
        totalPaid,
        orderTotal
      };
    } else if (totalPaid === orderTotal) {
      // CHUYỂN ĐÚNG
      newPaymentStatus = PAYMENT_STATUS.PAID;
      newOrderStatus = null;
      paymentDetail = {
        type: 'EXACT',
        totalPaid,
        orderTotal
      };
    } else {
      // CHUYỂN THỪA
      newPaymentStatus = PAYMENT_STATUS.PAID;
      newOrderStatus = null;
      const overpaidAmount = totalPaid - orderTotal;
      paymentDetail = {
        type: 'OVERPAID',
        overpaidAmount,
        totalPaid,
        orderTotal
      };
    }

    // 10. Ghi nhận giao dịch và cập nhật đơn hàng trong Transaction nguyên tử
    const recordResult = await OrderRepository.recordPaymentAndProcessOrder({
      orderId: matchedOrder.id,
      transactionCode,
      paymentMethod: PAYMENT_METHOD.SEPAY_QR,
      amount: currentTransfer,
      gatewayResponseCode: '00',
      txStatus: 'SUCCESS',
      newPaymentStatus,
      newOrderStatus
    });

    if (recordResult.duplicate) {
      return {
        success: true,
        idempotent: true,
        duplicate: true,
        transactionCode,
        message: `Giao dịch ${transactionCode} đã được ghi nhận trước đó (Idempotent).`
      };
    }

    if (recordResult.late) return { success: true, latePayment: true, orderCode: matchedOrder.order_code };

    if (newPaymentStatus === PAYMENT_STATUS.PAID) {
      await this.recordPurchaseEvent({
        orderId: matchedOrder.id,
        orderCode: matchedOrder.order_code,
        userId: matchedOrder.user_id || null,
        totalAmount: Number(matchedOrder.total_amount || 0),
        paymentMethod: PAYMENT_METHOD.SEPAY_QR
      });
    }

    return {
      success: true,
      orderCode: matchedOrder.order_code,
      paymentStatus: newPaymentStatus,
      orderStatus: newOrderStatus || matchedOrder.status,
      paymentDetail,
      message: newPaymentStatus === PAYMENT_STATUS.PAID
        ? `Đơn hàng ${matchedOrder.order_code} đã thanh toán thành công qua SePay (${paymentDetail.type === 'OVERPAID' ? 'Thừa ' + paymentDetail.overpaidAmount.toLocaleString('vi-VN') + ' đ' : 'Đủ tiền'})!`
        : `Đã ghi nhận thanh toán một phần cho đơn ${matchedOrder.order_code}. Còn thiếu ${paymentDetail.missingAmount.toLocaleString('vi-VN')} đ.`
    };
  }

  static async processCheckoutTransfer(code, transactionCode, amount) {
    if (!Number.isFinite(amount) || amount <= 0) {
      const err = new Error('Số tiền chuyển khoản không hợp lệ');
      err.statusCode = 400;
      throw err;
    }
    const transfer = await SepayCheckoutRepository.recordTransfer(code, transactionCode, amount);
    if (transfer.duplicate) return { success: true, duplicate: true, transactionCode };
    if (transfer.late) return { success: true, latePayment: true, orderCode: code };
    if (transfer.created) {
      await this.recordPurchaseEvent({
        orderId: transfer.orderId, orderCode: code, userId: transfer.userId,
        totalAmount: transfer.total, paymentMethod: PAYMENT_METHOD.SEPAY_QR
      });
    }
    return {
      success: true, orderCode: code, orderId: transfer.orderId || null,
      paymentStatus: transfer.paid ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.PARTIALLY_PAID,
      orderStatus: ORDER_STATUS.PENDING
    };
  }

  /**
   * Lấy danh sách đơn hàng của khách hàng hiện tại (my-orders)
   */
  static async getMyOrders(userId, { page = 1, limit = 10, status = 'ALL' } = {}) {
    if (!userId) {
      const err = new Error('Yêu cầu đăng nhập để xem danh sách đơn hàng.');
      err.statusCode = 401;
      throw err;
    }
    const normalizedStatus = String(status || 'ALL').trim().toUpperCase();
    const validStatuses = new Set(['ALL', ...Object.values(ORDER_STATUS)]);
    if (!validStatuses.has(normalizedStatus)) {
      const err = new Error('Bộ lọc trạng thái đơn hàng không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }
    return OrderRepository.findOrdersByUserId(userId, {
      page,
      limit,
      status: normalizedStatus === 'ALL' ? null : normalizedStatus
    });
  }

  /**
   * Lấy chi tiết đơn hàng (có kiểm tra quyền sở hữu IDOR)
   */
  static async getOrderDetails(orderId, user = null, phoneVerification = null) {
    const order = await OrderRepository.findById(orderId);
    if (!order) {
      const err = new Error(`Không tìm thấy đơn hàng #${orderId}`);
      err.statusCode = 404;
      throw err;
    }

    // Kiểm tra quyền sở hữu
    if (user) {
      const isOwner = order.user_id && Number(order.user_id) === Number(user.id);
      const isAdmin = user.role === 'ADMIN';
      if (!isOwner && !isAdmin) {
        const err = new Error('Bạn không có quyền truy cập thông tin đơn hàng này.');
        err.statusCode = 403;
        throw err;
      }
    } else {
      // Khách vãng lai: bắt buộc khớp số điện thoại
      if (!phoneVerification || String(order.phone_number).trim() !== String(phoneVerification).trim()) {
        const err = new Error('Vui lòng cung cấp số điện thoại đặt hàng để xác minh danh tính.');
        err.statusCode = 401;
        throw err;
      }
    }

    const items = await OrderRepository.getOrderItems(order.id);
    return {
      id: order.id,
      orderCode: order.order_code,
      totalAmount: Number(order.total_amount),
      discountAmount: Number(order.discount_amount || 0),
      shippingFee: Number(order.shipping_fee || 0),
      shippingAddress: order.shipping_address,
      phoneNumber: order.phone_number,
      customerName: order.customer_name || 'Khách Vãng Lai',
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      trackingCode: order.tracking_code,
      status: order.status,
      createdAt: order.created_at,
      items: items.map(it => ({
        id: it.id,
        variantId: it.variant_id,
        productId: it.product_id,
        productName: it.product_name,
        categoryName: it.category_name,
        image: it.product_image_url || null,
        size: it.size,
        color: it.color,
        sku: it.sku,
        quantity: it.quantity,
        price: Number(it.price),
        subtotal: Number(it.price) * it.quantity,
        unitAssignments: it.unit_assignments || []
      }))
    };
  }

  /**
   * Tra cứu đơn hàng an toàn (Track order có bảo vệ dữ liệu cá nhân)
   */
  static async trackOrder(code, phoneVerification = null, user = null) {
    const order = await OrderRepository.findByOrderCode(code);
    if (!order) {
      const err = new Error(`Không tìm thấy mã đơn hàng ${code}`);
      err.statusCode = 404;
      throw err;
    }

    const items = await OrderRepository.getOrderItems(order.id);

    // Kiểm tra xác minh số điện thoại
    const isOwner = Boolean(user && (user.role === 'ADMIN' || (order.user_id && Number(order.user_id) === Number(user.id))));
    const isPhoneVerified = isOwner || Boolean(phoneVerification && String(order.phone_number).trim() === String(phoneVerification).trim());

    // Masking dữ liệu cá nhân nếu chưa xác minh số điện thoại
    const maskedPhone = isPhoneVerified 
      ? order.phone_number 
      : (order.phone_number ? String(order.phone_number).slice(0, 3) + '****' + String(order.phone_number).slice(-3) : null);
    
    const maskedAddress = isPhoneVerified
      ? order.shipping_address
      : (order.shipping_address?.includes(',') ? order.shipping_address.split(',').slice(-2).join(', ').trim() : 'Cần xác minh số điện thoại');

    return {
      orderCode: order.order_code,
      userId: isOwner ? order.user_id : null,
      customerName: isPhoneVerified ? order.customer_name : null,
      totalAmount: Number(order.total_amount),
      status: order.status,
      statusText: order.status === ORDER_STATUS.SHIPPED
        ? 'Đang giao hàng'
        : (order.status === ORDER_STATUS.COMPLETED ? 'Giao hàng thành công' : (order.status === ORDER_STATUS.CANCELLED ? 'Đã hủy' : (order.status === ORDER_STATUS.CONFIRMED ? 'Đã xác nhận' : 'Đang chờ kho xác nhận'))),
      trackingCode: order.tracking_code || null,
      carrier: null,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      shippingAddress: maskedAddress,
      phoneNumber: maskedPhone,
      isFullyVerified: isPhoneVerified,
      items: items.map(it => ({
        name: it.product_name,
        categoryName: it.category_name,
        image: it.product_image_url || null,
        size: it.size,
        color: it.color,
        quantity: it.quantity,
        price: Number(it.price),
        unitAssignments: isPhoneVerified ? (it.unit_assignments || []) : []
      }))
    };
  }

  /**
   * Khách hàng / Admin yêu cầu hủy đơn hàng (có kiểm tra quyền sở hữu và luồng trạng thái)
   */
  static async cancelOrderWithOwnership(orderId, user = null, reason = 'Khách hàng yêu cầu hủy đơn', { reasonType = null } = {}) {
    const order = await OrderRepository.findById(orderId);
    if (!order) {
      const err = new Error(`Không tìm thấy đơn hàng #${orderId}`);
      err.statusCode = 404;
      throw err;
    }

    // Kiểm tra quyền sở hữu
    if (user) {
      const isOwner = order.user_id && Number(order.user_id) === Number(user.id);
      const isAdmin = user.role === 'ADMIN';
      if (!isOwner && !isAdmin) {
        const err = new Error('Bạn không có quyền hủy đơn hàng này.');
        err.statusCode = 403;
        throw err;
      }
    }

    // Đơn đang giao/đã hoàn thành không thể bị khách hàng tự hủy.
    if (order.status === ORDER_STATUS.SHIPPED) {
      const err = new Error('Đơn hàng đang giao, không thể hủy. Vui lòng liên hệ bộ phận chăm sóc khách hàng nếu cần hỗ trợ.');
      err.statusCode = 400;
      throw err;
    }
    if ([ORDER_STATUS.PROCESSING, ORDER_STATUS.COMPLETED].includes(order.status)) {
      const err = new Error(`Đơn hàng đang ở trạng thái "${order.status}", không thể tự hủy qua hệ thống. Vui lòng liên hệ bộ phận chăm sóc khách hàng.`);
      err.statusCode = 400;
      throw err;
    }

    // Đơn chỉ cho khách tự hủy khi chưa chuyển sang giao hàng, vì vậy lý do
    // hủy không được dùng để loại quyền hoàn tiền.
    return OrderRepository.cancelAndRestockOrder(order.id, reason, {
      refundEligible: true,
      refundExclusionReason: null
    });
  }

  static async cancelCheckoutSessionWithOwnership(code, user = null) {
    if (!user?.id) {
      const err = new Error('Vui lòng đăng nhập để hủy phiên thanh toán.');
      err.statusCode = 401;
      throw err;
    }
    return SepayCheckoutRepository.cancelByCode(String(code).trim(), user.id);
  }

  static async heartbeatCheckoutSession(code, user = null) {
    if (!user?.id) {
      const err = new Error('Vui lòng đăng nhập để duy trì phiên thanh toán.');
      err.statusCode = 401;
      throw err;
    }
    return SepayCheckoutRepository.heartbeat(String(code).trim(), user.id);
  }

  /**
   * Cập nhật trạng thái đơn hàng (Admin State Machine Guard)
   */
  static async updateOrderStatus(id, newStatus, actor = null, trackingCode = null) {
    const order = await OrderRepository.findById(id);
    if (!order) {
      const err = new Error(`Không tìm thấy đơn hàng #${id}`);
      err.statusCode = 404;
      throw err;
    }

    // Kích hoạt Guard State Machine
    OrderStateMachine.validateTransition(order.status, newStatus, order);

    if (newStatus === ORDER_STATUS.SHIPPED && !String(trackingCode || order.tracking_code || '').trim()) {
      const err = new Error('Chưa có mã vận đơn. Vui lòng nhập mã vận đơn trước khi chuyển sang Đang giao hàng.');
      err.statusCode = 400;
      throw err;
    }

    // Nếu chuyển sang CANCELLED thì thực hiện hoàn kho
    if (newStatus === ORDER_STATUS.CANCELLED) {
      return OrderRepository.cancelAndRestockOrder(id, 'Admin hủy đơn hàng');
    }

    const updated = await OrderRepository.updateStatus(id, newStatus, actor, trackingCode);
    if (updated && newStatus === ORDER_STATUS.COMPLETED && order.payment_method === PAYMENT_METHOD.COD) {
      await this.recordPurchaseEvent({
        orderId: order.id,
        orderCode: order.order_code,
        userId: order.user_id || null,
        totalAmount: Number(order.total_amount || 0),
        paymentMethod: PAYMENT_METHOD.COD,
        items: await OrderRepository.getOrderItems(order.id)
      });
    }
    return updated;
  }

  /**
   * Lấy danh sách đơn hàng Admin (Phân trang và bộ lọc chuyên nghiệp)
   */
  static async getAdminOrders(params) {
    return OrderRepository.getAdminOrders(params);
  }

  /**
   * Lấy tất cả đơn hàng (Admin backward compatible)
   */
  static async getAllOrders() {
    return OrderRepository.getAllOrders();
  }

  /**
   * Lấy danh sách lịch sử giao dịch (Admin)
   */
  static async getPaymentTransactions(params) {
    return OrderRepository.getAllPaymentTransactions(params);
  }
}

module.exports = OrderService;

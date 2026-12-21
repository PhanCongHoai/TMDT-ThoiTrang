const OrderService = require('./orders.service');
const AdminReportsRepository = require('../admin/reports.repository');
const ApiResponse = require('../../utils/response');
const cache = require('../../utils/memoryCache');

function invalidateOrderSideCaches() {
  cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'analytics:', 'recommendations:');
}

/**
 * OrderController - Điều hướng HTTP Request cho Đơn Hàng & SePay
 */
class OrderController {
  static async createOrder(req, res, next) {
    try {
      const {
        fullName, phone, address, cartItems, items, paymentMethod, couponCode, customerVoucherId,
        trackingSessionId, trackingAnonymousId
      } = req.body;
      const user = req.user || null;

      const orderData = await OrderService.createOrder({
        fullName,
        phone,
        address,
        cartItems,
        items,
        paymentMethod,
        couponCode,
        customerVoucherId,
        trackingSessionId,
        trackingAnonymousId,
        checkoutRequestKey: req.get('Idempotency-Key'),
        user
      });

      invalidateOrderSideCaches();
      return ApiResponse.success(res, orderData, orderData.orderId ? 'Đã ghi nhận đơn hàng.' : 'Đã tạo phiên thanh toán.', 201);
    } catch (err) {
      next(err);
    }
  }

  static async getPaymentStatus(req, res, next) {
    try {
      const { orderCode } = req.params;
      const statusData = await OrderService.getPaymentStatus(orderCode, req.user);
      return ApiResponse.success(res, statusData, 'Lấy trạng thái thanh toán thành công');
    } catch (err) {
      next(err);
    }
  }

  static async heartbeatCheckoutSession(req, res, next) {
    try {
      const result = await OrderService.heartbeatCheckoutSession(req.params.orderCode, req.user);
      return ApiResponse.success(res, result, 'Đã duy trì phiên giữ tồn kho QR');
    } catch (err) {
      next(err);
    }
  }

  static async getSepayConfig(req, res, next) {
    try {
      const cfg = OrderService.resolveSepayTarget();
      return ApiResponse.success(res, {
        bankCode: cfg.bankCode,
        bankShortName: cfg.bankShortName,
        bankName: cfg.bankName,
        accountNumber: cfg.accountNumber,
        isVirtualAccount: cfg.isVirtualAccount,
        accountName: cfg.accountName
      });
    } catch (err) {
      next(err);
    }
  }

  static async sepayWebhook(req, res, next) {
    try {
      const result = await OrderService.handleSepayWebhook(req.headers, req.body);
      invalidateOrderSideCaches();
      return res.json(result);
    } catch (err) {
      next(err);
    }
  }

  static async getMyOrders(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit, status } = req.query;
      const result = await OrderService.getMyOrders(userId, { page, limit, status });
      return ApiResponse.success(res, result.items, 'Lấy danh sách đơn hàng cá nhân thành công', 200, {
        pagination: result.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async getOrderDetails(req, res, next) {
    try {
      const { id } = req.params;
      const user = req.user || null;
      const { phone } = req.query;
      const order = await OrderService.getOrderDetails(id, user, phone);
      return ApiResponse.success(res, order, 'Lấy chi tiết đơn hàng thành công');
    } catch (err) {
      next(err);
    }
  }

  static async trackOrder(req, res, next) {
    try {
      const code = req.params.orderCode || req.params.code;
      const { phone } = req.query;
      const order = await OrderService.trackOrder(code, phone, req.user || null);
      return ApiResponse.success(res, order, 'Tra cứu đơn hàng thành công');
    } catch (err) {
      next(err);
    }
  }

  static async createRefundRequest(req, res, next) {
    try {
      const result = await AdminReportsRepository.createCustomerRefundRequest(req.params.id, req.body || {}, req.user);
      return ApiResponse.success(res, result, 'Đã gửi yêu cầu hoàn tiền, vui lòng chờ admin duyệt.', 201);
    } catch (err) {
      next(err);
    }
  }

  static async getRefundRequests(req, res, next) {
    try {
      const result = await AdminReportsRepository.getCustomerRefundRequests(req.params.id, req.user);
      return ApiResponse.success(res, result, 'Lấy lịch sử yêu cầu hoàn tiền thành công');
    } catch (err) {
      next(err);
    }
  }

  static async cancelOrder(req, res, next) {
    try {
      const { id } = req.params;
      const user = req.user || null;
      const { reason, reasonType } = req.body || {};
      const result = /^\d+$/.test(String(id))
        ? await OrderService.cancelOrderWithOwnership(id, user, reason, { reasonType })
        : await OrderService.cancelCheckoutSessionWithOwnership(id, user);
      invalidateOrderSideCaches();
      return ApiResponse.success(res, result, `Đã hủy đơn hàng #${id} và hoàn tồn kho thành công!`);
    } catch (err) {
      next(err);
    }
  }

  static async releaseExpiredOrders(req, res, next) {
    try {
      const results = await OrderService.releaseExpiredReservations();
      invalidateOrderSideCaches();
      return ApiResponse.success(res, results, `Đã quét và hoàn kho các đơn hàng hết hạn.`);
    } catch (err) {
      next(err);
    }
  }

  static async getAllOrders(req, res, next) {
    try {
      const { page, limit, search, status, paymentStatus, paymentMethod, startDate, endDate } = req.query;
      const result = await OrderService.getAdminOrders({
        page,
        limit,
        search,
        status,
        paymentStatus,
        paymentMethod,
        startDate,
        endDate
      });
      return ApiResponse.success(res, result.items, 'Lấy danh sách đơn hàng thành công', 200, {
        pagination: result.pagination,
        statusCounts: result.statusCounts
      });
    } catch (err) {
      next(err);
    }
  }

  static async getPaymentTransactions(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await OrderService.getPaymentTransactions({ page, limit });
      return ApiResponse.success(res, result.items, 'Lấy danh sách giao dịch thanh toán thành công', 200, {
        pagination: result.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async updateStatus(req, res, next) {
    try {
      const { id } = req.params;
      const { status, trackingCode } = req.body || {};
      const result = await OrderService.updateOrderStatus(id, status, req.user || null, trackingCode);
      invalidateOrderSideCaches();
      return ApiResponse.success(res, typeof result === 'object' ? result : null, `Đã cập nhật trạng thái đơn #${id} sang ${status} thành công!`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = OrderController;

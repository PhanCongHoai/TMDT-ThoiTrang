const express = require('express');
const router = express.Router();
const OrderController = require('./orders.controller');
const OrderValidation = require('./orders.validation');
const { verifyToken, requireAdmin, optionalAuth } = require('../../middlewares/auth.middleware');

const ApiResponse = require('../../utils/response');

// Khách hàng xem danh sách đơn hàng của chính mình (My Orders)
router.get(
  '/orders/my-orders',
  verifyToken,
  OrderController.getMyOrders
);

// Admin xem lịch sử giao dịch thanh toán
router.get(
  '/orders/transactions',
  verifyToken,
  requireAdmin,
  OrderController.getPaymentTransactions
);

// Khách hàng gửi và xem lịch sử yêu cầu hoàn tiền thủ công của đơn hàng
router.post(
  '/orders/:id/refund-requests',
  verifyToken,
  OrderController.createRefundRequest
);
router.get(
  '/orders/:id/refund-requests',
  verifyToken,
  OrderController.getRefundRequests
);

// Chi tiết đơn hàng (hỗ trợ kiểm tra quyền sở hữu IDOR)
router.get(
  '/orders/:id',
  optionalAuth,
  OrderController.getOrderDetails
);

// Creating an order always requires an authenticated customer.
router.post(
  '/orders',
  verifyToken,
  OrderValidation.validateCreateOrder,
  OrderController.createOrder
);

router.get(
  '/orders/:orderCode/payment-status',
  optionalAuth,
  OrderValidation.validateOrderCode,
  OrderController.getPaymentStatus
);

router.post(
  '/orders/:orderCode/checkout-heartbeat',
  verifyToken,
  OrderValidation.validateOrderCode,
  OrderController.heartbeatCheckoutSession
);

router.get(
  '/orders/track/:code',
  optionalAuth,
  OrderValidation.validateOrderCode,
  OrderController.trackOrder
);

// Hủy đơn hàng và hoàn kho (Khách hàng hoặc Quản trị viên)
router.post(
  '/orders/:id/cancel',
  verifyToken,
  OrderController.cancelOrder
);

// SePay endpoints
router.get('/sepay/config', OrderController.getSepayConfig);
router.post('/sepay/webhook', OrderController.sepayWebhook);

// Admin-only endpoints
router.get('/orders', verifyToken, requireAdmin, OrderController.getAllOrders);
router.put('/orders/:id/status', verifyToken, requireAdmin, OrderController.updateStatus);
router.post('/orders/cleanup-expired', verifyToken, requireAdmin, OrderController.releaseExpiredOrders);

module.exports = router;

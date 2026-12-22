const express = require('express');
const router = express.Router();
const { verifyToken, requireAdmin } = require('../../middlewares/auth.middleware');
const AdminController = require('./admin.controller');
const voucherAdminRoutes = require('../vouchers/vouchers.admin.routes');

router.use(verifyToken, requireAdmin);
router.use('/vouchers', voucherAdminRoutes);

router.get('/products/:id/variants', AdminController.getProductVariants);
router.get('/inventory/product-options', AdminController.getInventoryProductOptions);
router.post('/inventory/adjust', AdminController.adjustInventory);
router.get('/products', AdminController.listProducts);
router.patch('/products/:id/visibility', AdminController.setProductVisibility);
router.get('/products/inventory', AdminController.getInventory);
router.get('/inventory/units', AdminController.getInventoryUnits);
router.get('/inventory/units/:unitCode/history', AdminController.getInventoryUnitHistory);
router.post('/inventory/units/return', AdminController.returnInventoryUnits);
router.get('/products/:id', AdminController.getProductDetail);
router.get('/stats', AdminController.getStats);
router.get('/revenue/stream', AdminController.streamRevenue);
router.get('/revenue', AdminController.getRevenue);

router.get('/reports/cash-flow', AdminController.getCashFlowReport);
router.get('/reports/payment-reconciliation', AdminController.getPaymentReconciliation);
router.post('/reports/payment-reconciliation/unmatched/:id/resolve', AdminController.resolveUnmatchedSepay);
router.get('/reports/refunds', AdminController.getRefundsReport);
router.post('/reports/refunds', AdminController.createRefundRecord);
router.patch('/reports/refunds/:id', AdminController.updateRefundWorkflowStatus);
router.get('/reports/revenue/export', AdminController.exportRevenue);
router.get('/reports/orders', AdminController.getOrdersReport);
router.get('/reports/inventory-movements', AdminController.getInventoryMovementsReport);
router.get('/reports/reviews', AdminController.getReviewsReport);
router.get('/reports/memberships', AdminController.getMembershipsReport);
router.get('/reports/ai-feedback', AdminController.getAiFeedbackReport);
router.get('/reports/ai-audit', AdminController.getAiAuditReport);

router.get('/inventory/batches', AdminController.getInventoryBatches);
router.get('/inventory/batches/:batchCode/history', AdminController.getInventoryBatchHistory);
router.post('/inventory/batch-import', AdminController.createInventoryBatch);

module.exports = router;

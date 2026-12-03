const express = require('express');
const router = express.Router();
const { verifyToken, requireAdmin } = require('../../middlewares/auth.middleware');
const AdminController = require('./admin.controller');

router.use(verifyToken, requireAdmin);

router.get('/products/:id/variants', AdminController.getProductVariants);
router.post('/inventory/adjust', AdminController.adjustInventory);
router.get('/products', AdminController.listProducts);
router.patch('/products/:id/category', AdminController.updateProductCategory);
router.get('/products/inventory', AdminController.getInventory);
router.get('/stats', AdminController.getStats);
router.get('/revenue', AdminController.getRevenue);

router.get('/reports/cash-flow', AdminController.getCashFlowReport);
router.get('/reports/payment-reconciliation', AdminController.getPaymentReconciliation);
router.post('/reports/payment-reconciliation/unmatched/:id/resolve', AdminController.resolveUnmatchedSepay);
router.get('/reports/refunds', AdminController.getRefundsReport);
router.post('/reports/refunds', AdminController.createRefundRecord);
router.patch('/reports/refunds/:id', AdminController.updateRefundStatus);
router.get('/reports/revenue/export', AdminController.exportRevenue);
router.get('/reports/orders', AdminController.getOrdersReport);
router.get('/reports/inventory-movements', AdminController.getInventoryMovementsReport);
router.get('/reports/reviews', AdminController.getReviewsReport);
router.get('/reports/memberships', AdminController.getMembershipsReport);

router.get('/inventory/batches', AdminController.getInventoryBatches);
router.post('/inventory/batch-import', AdminController.createInventoryBatch);

module.exports = router;

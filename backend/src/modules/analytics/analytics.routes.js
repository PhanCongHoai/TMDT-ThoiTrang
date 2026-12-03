const express = require('express');
const router = express.Router();
const { verifyToken, requireAdmin } = require('../../middlewares/auth.middleware');
const AnalyticsController = require('./analytics.controller');

router.use(verifyToken, requireAdmin);

router.get('/analytics/overview', AnalyticsController.getOverview);
router.get('/analytics/conversion-funnel', AnalyticsController.getConversionFunnel);
router.get('/analytics/timeline', AnalyticsController.getTimeline);
router.get('/analytics/audience', AnalyticsController.getAudience);
router.get('/analytics/search', AnalyticsController.getSearch);
router.get('/analytics/top-products', AnalyticsController.getTopProducts);
router.get('/analytics/abandoned-carts', AnalyticsController.getAbandonedCarts);
router.get('/analytics/export', AnalyticsController.exportCsv);
router.get('/analytics/realtime', AnalyticsController.getRealtime);
router.get('/analytics/realtime/stream', AnalyticsController.streamRealtime);
router.post('/analytics/aggregate', AnalyticsController.aggregateDaily);
router.get('/analytics/product/:id', AnalyticsController.getProductDetail);
router.get('/analytics/customer/:id', AnalyticsController.getCustomerJourney);

router.get('/ai/forecast', AnalyticsController.getForecast);
router.get('/ai/top-predicted-products', AnalyticsController.getTopPredictedProducts);
router.get('/ai/product/:id/forecast', AnalyticsController.getProductForecast);
router.get('/ai/low-stock-risk', AnalyticsController.getLowStockRisk);
router.get('/ai/model-performance', AnalyticsController.getModelPerformance);
router.post('/ai/model/rollback', AnalyticsController.rollbackModel);
router.post('/ai/run-aggregation', AnalyticsController.runAggregation);
router.post('/ai/trigger-predict', AnalyticsController.triggerPredict);
router.post('/ai/trigger-train', AnalyticsController.triggerTrain);
router.post('/ai/trigger-evaluate', AnalyticsController.triggerEvaluate);

module.exports = router;

const app = require('./app');
const { PORT, NODE_ENV } = require('./config/env');
const { poolPromise } = require('./config/db');
const logger = require('./utils/logger');
const { startExpiredOrdersCron } = require('./jobs/expiredOrders.job');
const { startMLLifecycleCron } = require('./jobs/mlLifecycle.job');
const AnalyticsService = require('./modules/analytics/analytics.service');
const ProductService = require('./modules/products/products.service');
const AdminRepository = require('./modules/admin/admin.repository');
const cache = require('./utils/memoryCache');

// Kiểm tra kết nối CSDL và lắng nghe port
poolPromise
  .then(() => {
    app.listen(PORT, () => {
      logger.info(`[AURALIÈ Enterprise Server] Đang chạy tại http://localhost:${PORT}`);
      logger.info(`[Environment] Mode: ${NODE_ENV}`);
      
      // Bắt đầu Background Worker giải phóng đơn hàng SePay hết hạn 15 phút
      startExpiredOrdersCron(60000);
      // Bắt đầu Scheduler vòng đời dữ liệu & mô hình AI (6 giờ/lần)
      startMLLifecycleCron(6 * 60 * 60 * 1000);
      // Làm ấm cache danh mục / sản phẩm chính ngay sau khi khởi động để khách đầu không phải chờ cold query
      setTimeout(async () => {
        try {
          await Promise.all([
            cache.getOrSet('products:categories', 15000, () => ProductService.getCategories()),
            cache.getOrSet('products:filters:all', 15000, () => ProductService.getFilters('all')),
            cache.getOrSet(`products:list:${JSON.stringify({ category: 'all', page: '1', limit: '10' })}`, 15000, () => ProductService.getProducts({ category: 'all', page: '1', limit: '10' })),
            cache.getOrSet('admin:stats', 5000, () => AdminRepository.getDashboardStats())
          ]);
        } catch (_) {}
      }, 1500).unref();
      setInterval(() => {
        AnalyticsService.runDailyAggregation().catch(err => logger.warn(`[Analytics Cron] ${err.message}`));
      }, 15 * 60 * 1000).unref();
    });
  })
  .catch((err) => {
    logger.error('[Fatal Error] Không thể kết nối cơ sở dữ liệu khi khởi động:', err);
    process.exit(1);
  });

// Xử lý các ngoại lệ chưa bắt được (Process Hardening)
process.on('unhandledRejection', (reason, promise) => {
  logger.error('[Unhandled Rejection] Tại promise:', reason);
});

process.on('uncaughtException', (error) => {
  logger.error('[Uncaught Exception] Lỗi nghiêm trọng:', error);
  process.exit(1);
});

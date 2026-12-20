const app = require('./app');
const { PORT, NODE_ENV } = require('./config/env');
const { poolPromise } = require('./config/db');
const logger = require('./utils/logger');
const { startExpiredOrdersCron } = require('./jobs/expiredOrders.job');
const { startMLLifecycleCron } = require('./jobs/mlLifecycle.job');
const AnalyticsService = require('./modules/analytics/analytics.service');
const ProductService = require('./modules/products/products.service');
const AdminRepository = require('./modules/admin/admin.repository');
const { listCacheKey } = require('./modules/products/products-cache');
const cache = require('./utils/memoryCache');
const cacheTtl = require('./config/cache');

const CACHE_TTL = {
  categories: cacheTtl.categories,
  filters: cacheTtl.catalogFilters,
  firstCatalogPage: cacheTtl.catalog,
  adminStats: cacheTtl.adminStats
};

async function warmReadCaches() {
  const CategoryService = require('./modules/categories/categories.service');
  const initialCatalogFilters = {
    searchTerms: [],
    page: '1',
    limit: '10',
    includeInactive: false
  };
  await Promise.all([
    cache.getOrSet('products:categories', CACHE_TTL.categories, () => ProductService.getCategories()),
    cache.getOrSet('categories:all', CACHE_TTL.categories, () => CategoryService.getAll({ includeEmpty: true })),
    cache.getOrSet('products:filters:all', CACHE_TTL.filters, () => ProductService.getFilters('all')),
    cache.getOrSet(
      listCacheKey(initialCatalogFilters),
      CACHE_TTL.firstCatalogPage,
      () => ProductService.getProducts(initialCatalogFilters)
    )
  ]);
}

// Kiểm tra kết nối CSDL và lắng nghe port
poolPromise
  .then(() => {
    try {
      // Làm ấm trước khi nhận request để lượt truy cập đầu tiên không phải chờ cold-start.
      warmReadCaches().catch(err => logger.warn(`[Cache Warm-up] Bỏ qua làm ấm cache: ${err.message}`));
    } catch (err) {
      logger.warn(`[Cache Warm-up] Bỏ qua làm ấm cache: ${err.message}`);
    }

    app.listen(PORT, () => {
      logger.info(`[AURALIÈ Enterprise Server] Đang chạy tại http://localhost:${PORT}`);
      logger.info(`[Environment] Mode: ${NODE_ENV}`);
      
      // Bắt đầu Background Worker giải phóng đơn hàng SePay hết hạn 15 phút
      startExpiredOrdersCron(60000);
      // Bắt đầu Scheduler vòng đời dữ liệu & mô hình AI (6 giờ/lần)
      startMLLifecycleCron(6 * 60 * 60 * 1000);
      // Làm ấm cache danh mục / sản phẩm chính ngay sau khi khởi động để khách đầu không phải chờ cold query
      // Thống kê admin không chặn thời điểm mở server; làm ấm nền sau khi API đã sẵn sàng.
      setTimeout(() => {
        cache.getOrSet('admin:stats', CACHE_TTL.adminStats, () => AdminRepository.getDashboardStats())
          .catch(err => logger.warn(`[Cache Warm-up] Không làm ấm được admin stats: ${err.message}`));
      }, 1000).unref();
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

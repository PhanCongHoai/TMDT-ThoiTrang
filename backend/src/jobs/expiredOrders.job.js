const OrderService = require('../modules/orders/orders.service');
const logger = require('../utils/logger');

let timer = null;
let isRunning = false;

/**
 * Worker tự động quét và giải phóng tồn kho các phiên/đơn SePay mất heartbeat
 */
async function runCleanupTask() {
  if (isRunning) return; // Tránh overlapping nếu một vòng quét chạy quá 60s
  isRunning = true;
  try {
    const releasedOrders = await OrderService.releaseExpiredReservations();
    if (releasedOrders && releasedOrders.length > 0) {
      logger.info(`[ExpiredOrdersJob] Đã tự động hủy và hoàn kho cho ${releasedOrders.length} phiên/đơn SePay hết lease:`, {
        orders: releasedOrders.map(o => o.orderCode)
      });
    }
  } catch (err) {
    logger.error('[ExpiredOrdersJob Error] Lỗi trong quá trình quét đơn hết hạn:', err);
  } finally {
    isRunning = false;
  }
}

function startExpiredOrdersCron(intervalMs = 60000) {
  if (timer) return;
  logger.info(`[ExpiredOrdersJob] Khởi động Background Worker kiểm tra đơn hết hạn (chu kỳ ${intervalMs / 1000}s)`);
  // Chạy lần đầu sau 5 giây khởi động server
  setTimeout(runCleanupTask, 5000);
  timer = setInterval(runCleanupTask, intervalMs);
}

function stopExpiredOrdersCron() {
  if (timer) {
    clearInterval(timer);
    timer = null;
    logger.info('[ExpiredOrdersJob] Đã dừng Background Worker');
  }
}

module.exports = {
  startExpiredOrdersCron,
  stopExpiredOrdersCron,
  runCleanupTask
};


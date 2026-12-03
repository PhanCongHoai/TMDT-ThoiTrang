const ApiResponse = require('../../utils/response');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const ProductRepository = require('../products/products.repository');
const InventoryService = require('./inventory.service');
const { revenueReport } = require('./revenue.repository');
const AdminReportsRepository = require('./reports.repository');
const AdminRepository = require('./admin.repository');
const cache = require('../../utils/memoryCache');

/**
 * AdminController - Điều hướng HTTP cho phân hệ Quản trị, Tồn kho và Báo cáo tài chính.
 */
class AdminController {
  static async getProductVariants(req, res, next) {
    try {
      return ApiResponse.success(res, await InventoryService.getVariants(req.params.id), 'Lấy biến thể sản phẩm thành công');
    } catch (err) {
      next(err);
    }
  }

  static async adjustInventory(req, res, next) {
    try {
      const data = await InventoryService.adjust(req.body, req.user);
      cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'recommendations:');
      return ApiResponse.success(res, data, 'Đã cập nhật tồn kho thành công');
    } catch (err) {
      next(err);
    }
  }

  static async listProducts(req, res, next) {
    try {
      const { category, search, tag, page, limit } = req.query;
      const result = await ProductRepository.findPaginated({ category, search, tag, page, limit, includeOutOfStock: true });
      return ApiResponse.success(res, result.items, 'Lấy sản phẩm quản trị thành công', 200, {
        total: result.pagination.total,
        pagination: result.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async updateProductCategory(req, res, next) {
    try {
      const productId = Number(req.params.id);
      const categoryId = req.body?.categoryId;
      if (![productId, categoryId].every(id => Number.isInteger(id) && id > 0 && id <= 2147483647)) {
        return ApiResponse.error(res, 'Mã sản phẩm hoặc danh mục không hợp lệ.', 400);
      }
      const updated = await AdminRepository.updateProductCategory(productId, categoryId);
      if (!updated) return ApiResponse.error(res, 'Không tìm thấy sản phẩm đang bán hoặc danh mục đã chọn.', 404);
      cache.invalidatePrefix('products:', 'categories:', 'admin:stats');
      return ApiResponse.success(res, updated, 'Đã đổi danh mục sản phẩm.');
    } catch (err) {
      next(err);
    }
  }

  static async getInventory(req, res, next) {
    try {
      if (req.query.productIds) {
        const ids = String(req.query.productIds).split(',').map(Number).filter(id => Number.isInteger(id) && id > 0);
        return ApiResponse.success(res, await ProductRepository.getInventoryByProductIds(ids), 'Lấy số lượng tồn kho thành công');
      }
      const { page, limit, search } = req.query;
      const result = await ProductRepository.getInventoryPaginated({ page, limit, search });
      return ApiResponse.success(res, result.items, 'Lấy số lượng tồn kho thành công', 200, {
        total: result.pagination.total,
        pagination: result.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async getStats(req, res, next) {
    try {
      const stats = await cache.getOrSet('admin:stats', 5000, () => AdminRepository.getDashboardStats());
      return ApiResponse.success(res, stats, 'Lấy thống kê admin thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getRevenue(req, res, next) {
    try {
      return ApiResponse.success(res, await revenueReport(req.query));
    } catch (err) {
      next(err);
    }
  }

  static async getCashFlowReport(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getCashFlowReport(req.query), 'Lấy báo cáo dòng tiền thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getPaymentReconciliation(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getPaymentReconciliation(req.query), 'Lấy báo cáo đối soát SePay thành công');
    } catch (err) {
      next(err);
    }
  }

  static async resolveUnmatchedSepay(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.resolveUnmatchedSepay(req.params.id, req.body, req.user), 'Đã cập nhật trạng thái đối soát giao dịch');
    } catch (err) {
      next(err);
    }
  }

  static async getRefundsReport(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getRefundsReport(req.query), 'Lấy báo cáo hoàn tiền và doanh thu sau hoàn thành công');
    } catch (err) {
      next(err);
    }
  }

  static async createRefundRecord(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.createRefundRecord(req.body, req.user), 'Đã ghi nhận bản ghi hoàn tiền', 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateRefundStatus(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.updateRefundStatus(req.params.id, req.body?.status, req.user), 'Đã cập nhật trạng thái hoàn tiền');
    } catch (err) {
      next(err);
    }
  }

  static async exportRevenue(req, res, next) {
    try {
      const exported = await AdminReportsRepository.exportRevenueCsv(req.query);
      if (String(req.query.format || '').toLowerCase() === 'json') {
        return ApiResponse.success(res, exported, 'Xuất báo cáo doanh thu thành công');
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
      return res.status(200).send(exported.csv);
    } catch (err) {
      next(err);
    }
  }

  static async getOrdersReport(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getOrdersReport(req.query), 'Lấy báo cáo đơn hàng theo kỳ thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getInventoryMovementsReport(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getInventoryMovementsReport(req.query), 'Lấy sổ biến động tồn kho thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getReviewsReport(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getReviewsReport(req.query), 'Lấy báo cáo đánh giá theo thời gian thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getMembershipsReport(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getMembershipsReport(req.query), 'Lấy báo cáo thành viên theo thời gian thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getInventoryBatches(req, res, next) {
    try {
      const pg = parsePagination(req.query, 10, 100);
      const { items, total } = await AdminRepository.getInventoryBatches({ offset: pg.offset, limit: pg.limit });
      return ApiResponse.success(res, items, 'Lấy danh sách lô hàng thành công', 200, {
        total,
        pagination: buildPaginationMeta(total, pg.page, pg.limit)
      });
    } catch (err) {
      next(err);
    }
  }

  static async createInventoryBatch(req, res, next) {
    try {
      const { batchCode, supplier, quantity, totalCost, notes, items } = req.body || {};
      const normalizedItems = Array.isArray(items) && items.length
        ? items
        : (req.body?.variantId ? [{ variantId: req.body.variantId, quantity, unitCost: req.body.unitCost }] : []);
      if (!batchCode || !normalizedItems.length) {
        return ApiResponse.error(res, 'Mã lô hàng và danh sách biến thể nhập là bắt buộc', 400);
      }
      const result = await AdminRepository.createInventoryBatch({ batchCode, supplier, items: normalizedItems, totalCost, notes }, req.user);
      cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'recommendations:');
      return ApiResponse.success(res, result, `Đã nhập thành công lô hàng ${result.batchCode} (${result.quantity} sản phẩm).`, 201);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = AdminController;

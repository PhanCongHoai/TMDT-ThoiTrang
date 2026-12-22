const ApiResponse = require('../../utils/response');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const ProductRepository = require('../products/products.repository');
const InventoryService = require('./inventory.service');
const { revenueReport } = require('./revenue.repository');
const AdminReportsRepository = require('./reports.repository');
const AdminRepository = require('./admin.repository');
const InventoryUnitsRepository = require('../inventory/inventory-units.repository');
const { revenueBus } = require('./revenue.events');
const cache = require('../../utils/memoryCache');
const cacheTtl = require('../../config/cache');
const { vietnamIso } = require('../../utils/time');

/**
 * AdminController - Điều hướng HTTP cho phân hệ Quản trị, Tồn kho và Báo cáo tài chính.
 */
class AdminController {
  static async getInventoryProductOptions(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminRepository.getInventoryProductOptions());
    } catch (err) {
      next(err);
    }
  }

  static async getProductDetail(req, res, next) {
    try {
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        return ApiResponse.error(res, 'Mã sản phẩm không hợp lệ.', 400);
      }
      const product = await ProductRepository.findById(productId, { includeOutOfStock: true, includeInactive: true });
      if (!product) return ApiResponse.error(res, 'Không tìm thấy sản phẩm.', 404);
      return ApiResponse.success(res, product, 'Lấy chi tiết sản phẩm quản trị thành công');
    } catch (err) {
      next(err);
    }
  }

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
      const result = await ProductRepository.findPaginated({ category, search, tag, page, limit, includeOutOfStock: true, includeInactive: true });
      return ApiResponse.success(res, result.items, 'Lấy sản phẩm quản trị thành công', 200, {
        total: result.pagination.total,
        pagination: result.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async setProductVisibility(req, res, next) {
    try {
      const productId = Number(req.params.id);
      const rawValue = req.body?.isActive;
      if (!Number.isInteger(productId) || productId <= 0) {
        return ApiResponse.error(res, 'Mã sản phẩm không hợp lệ.', 400);
      }
      if (typeof rawValue !== 'boolean' && rawValue !== 0 && rawValue !== 1) {
        return ApiResponse.error(res, 'isActive phải là true hoặc false.', 400);
      }
      const updated = await ProductRepository.setActive(productId, rawValue === true || rawValue === 1);
      if (!updated) return ApiResponse.error(res, 'Không tìm thấy sản phẩm.', 404);
      cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'recommendations:');
      return ApiResponse.success(
        res,
        updated,
        updated.is_active ? 'Đã hiện sản phẩm trên cửa hàng.' : 'Đã ẩn sản phẩm khỏi cửa hàng.'
      );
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

  static async getInventoryUnits(req, res, next) {
    try {
      if (!(await InventoryUnitsRepository.isEnabled())) {
        return ApiResponse.error(res, 'Chưa cài migration truy vết từng đơn vị tồn kho.', 503);
      }
      const result = await InventoryUnitsRepository.list(req.query);
      return ApiResponse.success(res, result.items, 'Lấy danh sách đơn vị tồn kho thành công', 200, {
        total: result.total,
        page: result.page,
        limit: result.limit
      });
    } catch (err) {
      next(err);
    }
  }

  static async getInventoryUnitHistory(req, res, next) {
    try {
      if (!(await InventoryUnitsRepository.isEnabled())) {
        return ApiResponse.error(res, 'Chưa cài migration truy vết từng đơn vị tồn kho.', 503);
      }
      const result = await InventoryUnitsRepository.history(req.params.unitCode);
      if (!result) return ApiResponse.error(res, 'Không tìm thấy mã đơn vị tồn kho.', 404);
      return ApiResponse.success(res, result, 'Lấy lịch sử đơn vị tồn kho thành công');
    } catch (err) {
      next(err);
    }
  }

  static async returnInventoryUnits(req, res, next) {
    try {
      const result = await InventoryUnitsRepository.returnUnits({
        unitCodes: req.body?.unitCodes,
        orderId: req.body?.orderId,
        restock: req.body?.restock !== false,
        actorId: req.user?.id || null,
        note: req.body?.note || 'Hoàn hàng về kho'
      });
      cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'recommendations:');
      return ApiResponse.success(res, result, 'Đã hoàn các unit về kho thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getStats(req, res, next) {
    try {
      const stats = await cache.getOrSet('admin:stats', cacheTtl.adminStats, () => AdminRepository.getDashboardStats());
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

  static streamRevenue(req, res) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, serverTime: vietnamIso() })}\n\n`);

    const onRevenueChanged = payload => {
      try {
        res.write(`event: revenue_changed\ndata: ${JSON.stringify(payload)}\n\n`);
      } catch (_) {}
    };
    revenueBus.on('revenue_changed', onRevenueChanged);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch (_) {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      revenueBus.off('revenue_changed', onRevenueChanged);
    });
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

  static async updateRefundWorkflowStatus(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.updateRefundStatus(
        req.params.id,
        req.body?.status,
        req.user,
        {
          transferReference: req.body?.transferReference,
          rejectionReason: req.body?.rejectionReason
        }
      ), 'Đã cập nhật trạng thái hoàn tiền');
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

  static async getAiFeedbackReport(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getAiFeedbackReport(req.query), 'Lấy báo cáo chất lượng tư vấn AI thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getAiAuditReport(req, res, next) {
    try {
      return ApiResponse.success(res, await AdminReportsRepository.getAiAuditReport(req.query), 'Lấy báo cáo audit truy vấn AI thành công');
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

  static async getInventoryBatchHistory(req, res, next) {
    try {
      const result = await AdminRepository.getInventoryBatchHistory(req.params.batchCode);
      return ApiResponse.success(res, result, 'Lấy lịch sử nhập kho thành công');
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

const express = require('express');
const router = express.Router();
const { query } = require('../../config/db');
const { verifyToken, requireAdmin } = require('../../middlewares/auth.middleware');
const ApiResponse = require('../../utils/response');
const ProductRepository = require('../products/products.repository');
const InventoryService = require('./inventory.service');
const { revenueReport, revenueOrders } = require('./revenue.repository');
const AdminReportsRepository = require('./reports.repository');

router.get('/products/:id/variants', verifyToken, requireAdmin, async (req,res,next) => {
  try {return ApiResponse.success(res,await InventoryService.getVariants(req.params.id),'Lấy biến thể sản phẩm thành công');}
  catch(error){next(error);}
});
router.post('/inventory/adjust', verifyToken, requireAdmin, async (req,res,next) => {
  try {return ApiResponse.success(res,await InventoryService.adjust(req.body,req.user),'Đã cập nhật tồn kho thành công');}
  catch(error){next(error);}
});

router.get('/products', verifyToken, requireAdmin, async (req, res, next) => {
  try {
    const { category, search, tag, page, limit } = req.query;
    const result = await ProductRepository.findPaginated({ category, search, tag, page, limit, includeOutOfStock: true });
    return ApiResponse.success(res, result.items, 'Lấy sản phẩm quản trị thành công', 200, {
      total: result.pagination.total,
      pagination: result.pagination
    });
  } catch (error) { next(error); }
});

router.patch('/products/:id/category', verifyToken, requireAdmin, async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const categoryId = req.body?.categoryId;
    if (![productId, categoryId].every(id => Number.isInteger(id) && id > 0 && id <= 2147483647)) {
      return ApiResponse.error(res, 'Mã sản phẩm hoặc danh mục không hợp lệ.', 400);
    }
    const result = await query(`
      UPDATE p SET category_id = c.id OUTPUT INSERTED.id, INSERTED.category_id
      FROM products p JOIN categories c ON c.id = @categoryId
      WHERE p.id = @productId AND p.is_active = 1
    `, { productId, categoryId });
    if (!result.recordset.length) return ApiResponse.error(res, 'Không tìm thấy sản phẩm đang bán hoặc danh mục đã chọn.', 404);
    return ApiResponse.success(res, result.recordset[0], 'Đã đổi danh mục sản phẩm.');
  } catch (error) { next(error); }
});

router.get('/products/inventory', verifyToken, requireAdmin, async (req, res, next) => {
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
  } catch (error) { next(error); }
});

// GET Admin Dashboard Stats
router.get('/stats', verifyToken, requireAdmin, async (req, res, next) => {
  try {
    const revResult = await query(`SELECT COALESCE(SUM(CASE WHEN ${revenueOrders} THEN o.total_amount END), 0) AS total_revenue,
      COUNT(*) AS total_orders, COUNT(CASE WHEN o.status = 'PENDING' THEN 1 END) AS pending_orders FROM orders o`);
    const prodResult = await query(`SELECT COUNT(*) AS total_products FROM products WHERE is_active = 1`);
    const stockResult = await query('SELECT COALESCE(SUM(pv.stock_quantity),0) AS total_stock FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.is_active=1');
    const userResult = await query(`SELECT COUNT(*) AS total_users FROM users`);
    const reviewResult = await query(`SELECT COUNT(*) AS total_reviews, AVG(CAST(rating AS FLOAT)) AS avg_rating FROM product_reviews`);
    const refundResult = await query(`
      IF OBJECT_ID('dbo.refund_records', 'U') IS NOT NULL
        SELECT COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN amount ELSE 0 END), 0) AS total_refunded FROM dbo.refund_records
      ELSE
        SELECT CAST(0 AS DECIMAL(18,2)) AS total_refunded
    `);
    const catResult = await query(`
      SELECT c.name, COUNT(p.id) AS product_count 
      FROM categories c 
      LEFT JOIN products p ON c.id = p.category_id AND p.is_active = 1 
      GROUP BY c.name
    `);

    const revSummary = revResult.recordset[0];
    const reviewSummary = reviewResult.recordset[0];
    const totalRevenue = Number(revSummary.total_revenue);
    const totalRefunded = Number(refundResult.recordset[0]?.total_refunded || 0);

    return ApiResponse.success(res, {
      totalRevenue,
      totalRefunded,
      netRevenue: totalRevenue - totalRefunded,
      totalOrders: Number(revSummary.total_orders),
      pendingOrders: Number(revSummary.pending_orders),
      totalProducts: Number(prodResult.recordset[0].total_products),
      totalStock: Number(stockResult.recordset[0].total_stock),
      totalCustomers: Number(userResult.recordset[0].total_users),
      totalReviews: Number(reviewSummary.total_reviews),
      avgRating: reviewSummary.avg_rating === null ? null : Math.round(reviewSummary.avg_rating * 10) / 10,
      categories: catResult.recordset
    }, 'Lấy thống kê admin thành công');
  } catch (err) {
    next(err);
  }
});

router.get('/revenue', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await revenueReport(req.query)); }
  catch (error) { next(error); }
});

// ====================================================================
// BÁO CÁO TÀI CHÍNH & VẬN HÀNH MỞ RỘNG (/api/v1/admin/reports/*)
// ====================================================================
router.get('/reports/cash-flow', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.getCashFlowReport(req.query), 'Lấy báo cáo dòng tiền thành công'); }
  catch (error) { next(error); }
});

router.get('/reports/payment-reconciliation', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.getPaymentReconciliation(req.query), 'Lấy báo cáo đối soát SePay thành công'); }
  catch (error) { next(error); }
});

router.post('/reports/payment-reconciliation/unmatched/:id/resolve', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.resolveUnmatchedSepay(req.params.id, req.body, req.user), 'Đã cập nhật trạng thái đối soát giao dịch'); }
  catch (error) { next(error); }
});

router.get('/reports/refunds', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.getRefundsReport(req.query), 'Lấy báo cáo hoàn tiền và doanh thu sau hoàn thành công'); }
  catch (error) { next(error); }
});

router.post('/reports/refunds', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.createRefundRecord(req.body, req.user), 'Đã ghi nhận bản ghi hoàn tiền', 201); }
  catch (error) { next(error); }
});

router.patch('/reports/refunds/:id', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.updateRefundStatus(req.params.id, req.body?.status, req.user), 'Đã cập nhật trạng thái hoàn tiền'); }
  catch (error) { next(error); }
});

router.get('/reports/revenue/export', verifyToken, requireAdmin, async (req, res, next) => {
  try {
    const exported = await AdminReportsRepository.exportRevenueCsv(req.query);
    if (String(req.query.format || '').toLowerCase() === 'json') {
      return ApiResponse.success(res, exported, 'Xuất báo cáo doanh thu thành công');
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    return res.status(200).send(exported.csv);
  } catch (error) { next(error); }
});

router.get('/reports/orders', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.getOrdersReport(req.query), 'Lấy báo cáo đơn hàng theo kỳ thành công'); }
  catch (error) { next(error); }
});

router.get('/reports/inventory-movements', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.getInventoryMovementsReport(req.query), 'Lấy sổ biến động tồn kho thành công'); }
  catch (error) { next(error); }
});

router.get('/reports/reviews', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.getReviewsReport(req.query), 'Lấy báo cáo đánh giá theo thời gian thành công'); }
  catch (error) { next(error); }
});

router.get('/reports/memberships', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await AdminReportsRepository.getMembershipsReport(req.query), 'Lấy báo cáo thành viên theo thời gian thành công'); }
  catch (error) { next(error); }
});

// GET Inventory Batches
router.get('/inventory/batches', verifyToken, requireAdmin, async (req, res, next) => {
  try {
    const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
    const pg = parsePagination(req.query, 10, 100);
    const countRes = await query(`SELECT COUNT(*) AS total FROM inventory_imports`);
    const total = Number(countRes.recordset[0]?.total || 0);
    const result = await query(
      `SELECT * FROM inventory_imports ORDER BY created_at DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
      { offset: pg.offset, limit: pg.limit }
    );
    return ApiResponse.success(res, result.recordset, 'Lấy danh sách lô hàng thành công', 200, {
      total,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    });
  } catch (err) {
    next(err);
  }
});

// POST Inventory Batch Import
router.post('/inventory/batch-import', verifyToken, requireAdmin, async (req, res, next) => {
  try {
    const { batchCode, supplier, quantity, totalCost, notes } = req.body;
    if (!batchCode || !quantity) {
      return ApiResponse.error(res, 'Mã lô hàng và số lượng nhập là bắt buộc', 400);
    }

    await query(`
      INSERT INTO inventory_imports (batch_code, supplier_name, total_quantity, total_cost, imported_by, notes)
      VALUES (@batchCode, @supplier, @quantity, @totalCost, 'Admin System', @notes)
    `, {
      batchCode,
      supplier: supplier || 'Nhà Cung Cấp Milano (Ý)',
      quantity: Number(quantity),
      totalCost: Number(totalCost) || (Number(quantity) * 9000000),
      notes: notes || 'Nhập kho phục vụ BST Haute Couture'
    });

    return ApiResponse.success(res, null, `Đã nhập thành công lô hàng ${batchCode} (${quantity} items) vào Cơ Sở Dữ Liệu!`, 201);
  } catch (err) {
    next(err);
  }
});

module.exports = router;


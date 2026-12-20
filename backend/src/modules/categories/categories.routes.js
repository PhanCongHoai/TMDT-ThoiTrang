const express = require('express');
const router = express.Router();
const CategoryController = require('./categories.controller');
const { verifyToken, requireAdmin } = require('../../middlewares/auth.middleware');
const CategoryService = require('./categories.service');
const ApiResponse = require('../../utils/response');

// Public endpoints
router.get('/', CategoryController.getAll);
router.get('/admin', verifyToken, requireAdmin, async (req, res, next) => {
  try {
    if (req.query.all === '1') {
      const items = await CategoryService.getAll({ includeEmpty: true, includeInactive: true });
      return ApiResponse.success(res, items, 'Lấy danh sách danh mục quản trị thành công', 200, { total: items.length });
    }
    const { page, limit } = req.query;
    const result = await CategoryService.getAdminPaginated({ page, limit });
    return ApiResponse.success(res, result.items, 'Lấy danh sách danh mục quản trị thành công', 200, {
      total: result.pagination.total,
      pagination: result.pagination
    });
  } catch (error) { next(error); }
});
router.get('/:id/attributes', verifyToken, requireAdmin, CategoryController.getAttributes);
router.post('/:id/attributes', verifyToken, requireAdmin, CategoryController.createAttribute);
router.put('/:id/attributes/:attributeId', verifyToken, requireAdmin, CategoryController.updateAttribute);
router.patch('/:id/attributes/:attributeId/status', verifyToken, requireAdmin, CategoryController.toggleAttribute);
router.get('/:id', CategoryController.getById);

// Admin-only endpoints (Yêu cầu quyền Quản trị viên)
router.post('/', verifyToken, requireAdmin, CategoryController.create);
router.put('/:id', verifyToken, requireAdmin, CategoryController.update);
router.patch('/:id/status', verifyToken, requireAdmin, CategoryController.toggleStatus);
router.delete('/:id', verifyToken, requireAdmin, CategoryController.delete);

module.exports = router;

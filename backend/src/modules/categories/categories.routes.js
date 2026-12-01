const express = require('express');
const router = express.Router();
const CategoryController = require('./categories.controller');
const { verifyToken, requireAdmin } = require('../../middlewares/auth.middleware');
const CategoryService = require('./categories.service');
const ApiResponse = require('../../utils/response');

// Public endpoints
router.get('/', CategoryController.getAll);
router.get('/admin', verifyToken, requireAdmin, async (req, res, next) => {
  try { return ApiResponse.success(res, await CategoryService.getAll({ includeEmpty: true, includeInactive: true })); }
  catch (error) { next(error); }
});
router.get('/:id', CategoryController.getById);

// Admin-only endpoints (Yêu cầu quyền Quản trị viên)
router.post('/', verifyToken, requireAdmin, CategoryController.create);
router.put('/:id', verifyToken, requireAdmin, CategoryController.update);
router.patch('/:id/status', verifyToken, requireAdmin, CategoryController.toggleStatus);
router.delete('/:id', verifyToken, requireAdmin, CategoryController.delete);

module.exports = router;

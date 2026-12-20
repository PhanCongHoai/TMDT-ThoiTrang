const CategoryService = require('./categories.service');
const ApiResponse = require('../../utils/response');
const cache = require('../../utils/memoryCache');
const cacheTtl = require('../../config/cache');

class CategoryController {
  static async getAll(req, res, next) {
    try {
      const categories = await cache.getOrSet('categories:all', cacheTtl.categories, () => CategoryService.getAll({ includeEmpty: true }));
      return ApiResponse.success(res, categories, 'Lấy danh sách danh mục thành công', 200, {
        total: categories.length
      });
    } catch (err) {
      next(err);
    }
  }

  static async getById(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return ApiResponse.error(res, 'ID danh mục không hợp lệ.', 400);
      }
      const category = await CategoryService.getById(id);
      if (!category) {
        return ApiResponse.error(res, 'Không tìm thấy danh mục.', 404);
      }
      return ApiResponse.success(res, category, 'Lấy thông tin danh mục thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getAttributes(req, res, next) {
    try {
      const categoryId = Number(req.params.id);
      if (!Number.isInteger(categoryId) || categoryId <= 0) {
        return ApiResponse.error(res, 'ID danh mục không hợp lệ.', 400);
      }
      const attributes = await CategoryService.getAttributes(categoryId, {
        includeInactive: req.query.includeInactive === '1',
        includeSystem: req.query.includeSystem !== '0'
      });
      return ApiResponse.success(res, attributes, 'Lấy thuộc tính danh mục thành công', 200, {
        total: attributes.length
      });
    } catch (err) {
      next(err);
    }
  }

  static async createAttribute(req, res, next) {
    try {
      const categoryId = Number(req.params.id);
      if (!Number.isInteger(categoryId) || categoryId <= 0) {
        return ApiResponse.error(res, 'ID danh mục không hợp lệ.', 400);
      }
      const attribute = await CategoryService.createAttribute(categoryId, req.body || {});
      return ApiResponse.success(res, attribute, `Đã thêm thuộc tính "${attribute.attribute_name}".`, 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateAttribute(req, res, next) {
    try {
      const categoryId = Number(req.params.id);
      const attributeId = Number(req.params.attributeId);
      if (!Number.isInteger(categoryId) || categoryId <= 0 || !Number.isInteger(attributeId) || attributeId <= 0) {
        return ApiResponse.error(res, 'ID danh mục hoặc thuộc tính không hợp lệ.', 400);
      }
      const attribute = await CategoryService.updateAttribute(categoryId, attributeId, req.body || {});
      return ApiResponse.success(res, attribute, 'Đã cập nhật thuộc tính danh mục.');
    } catch (err) {
      next(err);
    }
  }

  static async toggleAttribute(req, res, next) {
    try {
      const categoryId = Number(req.params.id);
      const attributeId = Number(req.params.attributeId);
      const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined;
      if (!Number.isInteger(categoryId) || categoryId <= 0 || !Number.isInteger(attributeId) || attributeId <= 0) {
        return ApiResponse.error(res, 'ID danh mục hoặc thuộc tính không hợp lệ.', 400);
      }
      const attribute = await CategoryService.toggleAttribute(categoryId, attributeId, isActive);
      return ApiResponse.success(res, attribute, `Đã ${attribute.is_active ? 'hiển thị' : 'ẩn'} thuộc tính.`);
    } catch (err) {
      next(err);
    }
  }

  static async create(req, res, next) {
    try {
      const { name, slug, description, isActive } = req.body;
      const category = await CategoryService.create({ name, slug, description, isActive });
      cache.invalidatePrefix('categories:', 'products:', 'admin:stats');
      return ApiResponse.success(res, category, `Đã thêm danh mục mới "${category.name}" thành công!`, 201);
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return ApiResponse.error(res, 'ID danh mục không hợp lệ.', 400);
      }
      const { name, slug, description, isActive } = req.body;
      const category = await CategoryService.update(id, { name, slug, description, isActive });
      cache.invalidatePrefix('categories:', 'products:', 'admin:stats');
      return ApiResponse.success(res, category, `Đã cập nhật danh mục "${category.name}" thành công!`);
    } catch (err) {
      next(err);
    }
  }

  static async toggleStatus(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return ApiResponse.error(res, 'ID danh mục không hợp lệ.', 400);
      }
      const { isActive } = req.body || {};
      const parsedActive = typeof isActive === 'boolean' ? isActive : undefined;
      const category = await CategoryService.toggleStatus(id, parsedActive);
      cache.invalidatePrefix('categories:', 'products:', 'admin:stats');
      const label = category.is_active ? 'hiển thị' : 'ẩn';
      return ApiResponse.success(res, category, `Đã ${label} danh mục "${category.name}" thành công!`);
    } catch (err) {
      next(err);
    }
  }

  static async delete(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return ApiResponse.error(res, 'ID danh mục không hợp lệ.', 400);
      }
      await CategoryService.delete(id);
      cache.invalidatePrefix('categories:', 'products:', 'admin:stats');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = CategoryController;

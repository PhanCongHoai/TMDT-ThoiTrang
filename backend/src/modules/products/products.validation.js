const ApiResponse = require('../../utils/response');
const { parseImage } = require('./product-image');

/**
 * Validation Middleware cho Module Products
 * Kiểm tra dữ liệu đầu vào cho việc thêm sản phẩm, truy vấn ID và query parameters
 */
class ProductValidation {
  static validateGetById(req, res, next) {
    const { id } = req.params;
    const numId = Number(id);
    if (!id || isNaN(numId) || numId <= 0 || !Number.isInteger(numId)) {
      return ApiResponse.error(res, 'Mã sản phẩm không hợp lệ (phải là số nguyên dương).', 400);
    }
    next();
  }

  static validateCreateProduct(req, res, next) {
    try {
      if (req.body.imageData) parseImage(req.body.imageData);
      if (Array.isArray(req.body.images)) {
        if (req.body.images.length > 5) {
          return ApiResponse.error(res, 'Chỉ hỗ trợ tối đa 5 ảnh cho mỗi sản phẩm.', 400);
        }
        for (const entry of req.body.images) {
          const item = typeof entry === 'string' ? { imageData: entry } : (entry || {});
          if (item.imageData) parseImage(item.imageData);
        }
      }
    }
    catch (error) { return ApiResponse.error(res, error.message, error.statusCode || 400); }
    if (req.body.basePrice === undefined && req.body.price !== undefined) {
      req.body.basePrice = req.body.price;
    }
    const { name, categoryId, basePrice, costPrice, tag, material, fit } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return ApiResponse.error(res, 'Tên sản phẩm là bắt buộc.', 400);
    }
    if (name.trim().length > 200) {
      return ApiResponse.error(res, 'Tên sản phẩm không được vượt quá 200 ký tự.', 400);
    }

    if (basePrice === undefined || basePrice === null || String(basePrice).trim() === '' || !Number.isFinite(Number(basePrice)) || Number(basePrice) <= 0) {
      return ApiResponse.error(res, 'Giá sản phẩm phải là một số dương hợp lệ.', 400);
    }

    if (costPrice !== undefined && costPrice !== null && String(costPrice).trim() !== '') {
      if (!Number.isFinite(Number(costPrice)) || Number(costPrice) < 0) {
        return ApiResponse.error(res, 'Giá vốn chế tác phải là số không âm hợp lệ.', 400);
      }
    }

    if (tag !== undefined && tag !== null && typeof tag === 'string' && tag.trim().length > 50) {
      return ApiResponse.error(res, 'Nhãn sản phẩm (Tag) không được vượt quá 50 ký tự.', 400);
    }

    if (categoryId !== undefined && categoryId !== null) {
      const numCat = Number(categoryId);
      if (!Number.isInteger(numCat) || numCat <= 0) {
        return ApiResponse.error(res, 'Danh mục sản phẩm không hợp lệ.', 400);
      }
    }

    if (material && typeof material === 'string' && material.length > 150) {
      return ApiResponse.error(res, 'Chất liệu không được vượt quá 150 ký tự.', 400);
    }

    if (fit && typeof fit === 'string' && fit.length > 150) {
      return ApiResponse.error(res, 'Form dáng không được vượt quá 150 ký tự.', 400);
    }

    const { lining, hardware, origin } = req.body;
    if (lining && typeof lining === 'string' && lining.length > 150) {
      return ApiResponse.error(res, 'Lớp lót không được vượt quá 150 ký tự.', 400);
    }
    if (hardware && typeof hardware === 'string' && hardware.length > 150) {
      return ApiResponse.error(res, 'Khóa / Hardware không được vượt quá 150 ký tự.', 400);
    }
    if (origin && typeof origin === 'string' && origin.length > 150) {
      return ApiResponse.error(res, 'Xuất xứ không được vượt quá 150 ký tự.', 400);
    }

    next();
  }

  static validateDeleteProduct(req, res, next) {
    const { id } = req.params;
    const numId = Number(id);
    if (!id || isNaN(numId) || numId <= 0 || !Number.isInteger(numId)) {
      return ApiResponse.error(res, 'Mã sản phẩm cần xóa không hợp lệ.', 400);
    }
    next();
  }
}

module.exports = ProductValidation;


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
    let { name, categoryId, basePrice, costPrice, tag, material, fit } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return ApiResponse.error(res, 'Tên sản phẩm là bắt buộc.', 400);
    }
    if (name.trim().length > 200) {
      return ApiResponse.error(res, 'Tên sản phẩm không được vượt quá 200 ký tự.', 400);
    }

    if ((basePrice === undefined || basePrice === null || String(basePrice).trim() === '') && Array.isArray(req.body.variants)) {
      const stockedVariants = req.body.variants.filter(variant => Number(variant?.stock ?? variant?.stock_quantity ?? 0) > 0);
      const pricedVariants = req.body.variants.filter(variant => Number(variant?.stock ?? variant?.stock_quantity ?? 0) > 0);
      const variantPrices = pricedVariants.map(variant => variant?.variantPrice ?? variant?.variant_price ?? variant?.price);
      if (!stockedVariants.length) {
        return ApiResponse.error(res, 'Phải có ít nhất một biến thể có tồn kho lớn hơn 0.', 400);
      }
      if (pricedVariants.length && variantPrices.some(value => value === undefined || value === null || String(value).trim() === '' || !Number.isFinite(Number(value)) || Number(value) <= 0)) {
        return ApiResponse.error(res, 'Mỗi size / màu có tồn kho lớn hơn 0 phải được nhập giá bán riêng hợp lệ.', 400);
      }
      if (variantPrices.length) {
        basePrice = Math.min(...variantPrices.map(Number));
        req.body.basePrice = basePrice;
      }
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

    if (req.body.attributes !== undefined) {
      if (!Array.isArray(req.body.attributes)) {
        return ApiResponse.error(res, 'Danh sách thuộc tính sản phẩm không hợp lệ.', 400);
      }
      for (const attribute of req.body.attributes) {
        if (!attribute || typeof attribute !== 'object'
          || (attribute.attributeId === undefined && attribute.attribute_id === undefined && !attribute.attributeCode)) {
          return ApiResponse.error(res, 'Mỗi thuộc tính sản phẩm phải có mã thuộc tính hợp lệ.', 400);
        }
      }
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

  static validateUpdateProduct(req, res, next) {
    const productId = Number(req.params.id);
    if (!req.params.id || !Number.isInteger(productId) || productId <= 0) {
      return ApiResponse.error(res, 'Mã sản phẩm cần sửa không hợp lệ.', 400);
    }

    const { name, categoryId, description, origin, material, fit, lining, hardware, variants, images } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      return ApiResponse.error(res, 'Tên sản phẩm là bắt buộc.', 400);
    }
    if (name.trim().length > 200) {
      return ApiResponse.error(res, 'Tên sản phẩm không được vượt quá 200 ký tự.', 400);
    }
    if (!Number.isInteger(Number(categoryId)) || Number(categoryId) <= 0) {
      return ApiResponse.error(res, 'Danh mục sản phẩm không hợp lệ.', 400);
    }
    if (images !== undefined) {
      if (!Array.isArray(images) || images.length > 5) {
        return ApiResponse.error(res, 'Chỉ hỗ trợ tối đa 5 ảnh cho mỗi sản phẩm.', 400);
      }
      try {
        for (const entry of images) {
          const item = typeof entry === 'string' ? { imageData: entry } : (entry || {});
          if (item.imageData) parseImage(item.imageData);
          if (item.imageUrl !== undefined && (typeof item.imageUrl !== 'string' || item.imageUrl.length > 255)) {
            return ApiResponse.error(res, 'Đường dẫn ảnh sản phẩm không hợp lệ.', 400);
          }
        }
      } catch (error) {
        return ApiResponse.error(res, error.message, error.statusCode || 400);
      }
    }

    let basePrice = req.body?.basePrice;
    if (Array.isArray(variants)) {
      if (!variants.length) return ApiResponse.error(res, 'Sản phẩm phải có ít nhất một biến thể.', 400);
      const pricedVariants = variants.filter(variant => Number(variant?.stock ?? variant?.stock_quantity ?? 0) > 0);
      if (pricedVariants.some(variant => {
        const value = variant?.variantPrice ?? variant?.variant_price ?? variant?.price;
        return value === undefined || value === null || String(value).trim() === '' || !Number.isFinite(Number(value)) || Number(value) <= 0;
      })) {
        return ApiResponse.error(res, 'Mỗi size / màu có tồn kho lớn hơn 0 phải được nhập giá bán tương ứng.', 400);
      }
      const allVariantPrices = variants
        .map(variant => variant?.variantPrice ?? variant?.variant_price ?? variant?.price)
        .map(Number)
        .filter(value => Number.isFinite(value) && value > 0);
      if (allVariantPrices.length) {
        basePrice = Math.min(...allVariantPrices);
        req.body.basePrice = basePrice;
      }
      const ids = new Set();
      for (const variant of variants) {
        if (!variant || typeof variant !== 'object') return ApiResponse.error(res, 'Danh sách biến thể không hợp lệ.', 400);
        if (variant.id !== undefined && variant.id !== null && variant.id !== '') {
          const variantId = Number(variant.id);
          if (!Number.isInteger(variantId) || variantId <= 0 || ids.has(variantId)) {
            return ApiResponse.error(res, 'Mã biến thể sản phẩm không hợp lệ hoặc bị trùng.', 400);
          }
          ids.add(variantId);
        }
        const stock = Number(variant.stock ?? variant.stock_quantity ?? 0);
        if (!Number.isInteger(stock) || stock < 0) return ApiResponse.error(res, 'Tồn kho từng biến thể phải là số nguyên không âm.', 400);
        if (!String(variant.size || '').trim() || String(variant.size).length > 20 || !String(variant.color || '').trim() || String(variant.color).length > 100) {
          return ApiResponse.error(res, 'Kích cỡ và màu của biến thể không hợp lệ.', 400);
        }
        const variantPrice = variant.variantPrice ?? variant.variant_price ?? variant.price;
        if (variantPrice !== undefined && variantPrice !== null && String(variantPrice).trim() !== ''
          && (!Number.isFinite(Number(variantPrice)) || Number(variantPrice) <= 0)) {
          return ApiResponse.error(res, 'Giá bán của biến thể phải lớn hơn 0.', 400);
        }
      }
    }
    if (Array.isArray(req.body.variants) && !req.body.variants.length) {
      return ApiResponse.error(res, 'Sản phẩm phải có ít nhất một biến thể.', 400);
    }

    const textFields = [
      ['description', description, 2000, 'Mô tả sản phẩm'],
      ['origin', origin, 150, 'Xuất xứ'],
      ['material', material, 150, 'Chất liệu'],
      ['fit', fit, 150, 'Form dáng'],
      ['lining', lining, 150, 'Lớp lót'],
      ['hardware', hardware, 150, 'Khóa / Hardware']
    ];
    for (const [, value, maxLength, label] of textFields) {
      if (value !== undefined && value !== null && typeof value !== 'string') {
        return ApiResponse.error(res, `${label} không hợp lệ.`, 400);
      }
      if (typeof value === 'string' && value.length > maxLength) {
        return ApiResponse.error(res, `${label} không được vượt quá ${maxLength} ký tự.`, 400);
      }
    }
    if (req.body.attributes !== undefined) {
      if (!Array.isArray(req.body.attributes)) {
        return ApiResponse.error(res, 'Danh sách thuộc tính sản phẩm không hợp lệ.', 400);
      }
      for (const attribute of req.body.attributes) {
        if (!attribute || typeof attribute !== 'object'
          || (attribute.attributeId === undefined && attribute.attribute_id === undefined && !attribute.attributeCode)) {
          return ApiResponse.error(res, 'Mỗi thuộc tính sản phẩm phải có mã thuộc tính hợp lệ.', 400);
        }
      }
    }
    next();
  }
}

module.exports = ProductValidation;


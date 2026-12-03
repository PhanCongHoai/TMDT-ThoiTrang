const ProductService = require('./products.service');
const ProductRepository = require('./products.repository');
const ApiResponse = require('../../utils/response');
const cache = require('../../utils/memoryCache');

class ProductController {
  static async getFilters(req, res, next) {
    try {
      const { category } = req.query;
      const data = await cache.getOrSet(
        `products:filters:${category || 'all'}`,
        15000,
        () => ProductService.getFilters(category)
      );
      return ApiResponse.success(res, data, 'Đã tải bộ lọc');
    } catch (error) {
      next(error);
    }
  }

  static async getProducts(req, res, next) {
    try {
      const { category, search, tag, page, limit, size, sizeGroup, color, material, fit, minPrice, maxPrice, sort } = req.query;
      if ([size, color, material, fit].some(value => value !== undefined && typeof value !== 'string')
          || size?.length > 50 || color?.length > 100 || material?.length > 100 || fit?.length > 100) {
        return ApiResponse.error(res, 'Thông số bộ lọc không hợp lệ.', 400);
      }
      const invalidPrice = value => value !== undefined && (typeof value !== 'string' || !value.trim() || !Number.isFinite(Number(value)) || Number(value) < 0);
      if ((sizeGroup !== undefined && !['shoe', 'apparel', 'other'].includes(sizeGroup))
          || [minPrice, maxPrice].some(invalidPrice)
          || (minPrice !== undefined && maxPrice !== undefined && Number(minPrice) > Number(maxPrice))) {
        return ApiResponse.error(res, 'Kích cỡ hoặc khoảng giá không hợp lệ.', 400);
      }
      const filters = {
        category,
        search,
        tag,
        page,
        limit,
        size: size?.trim(),
        sizeGroup,
        color: color?.trim(),
        material: material?.trim(),
        fit: fit?.trim(),
        minPrice,
        maxPrice,
        sort
      };
      const result = await cache.getOrSet(
        `products:list:${JSON.stringify(filters)}`,
        15000,
        () => ProductService.getProducts(filters)
      );
      return ApiResponse.success(res, result.items, 'Lấy danh sách sản phẩm thành công', 200, {
        total: result.pagination.total,
        pagination: result.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async getProductById(req, res, next) {
    try {
      const { id } = req.params;
      const product = await ProductService.getProductById(id);
      return ApiResponse.success(res, product, 'Lấy chi tiết sản phẩm thành công');
    } catch (err) {
      next(err);
    }
  }

  static async createProduct(req, res, next) {
    try {
      const {
        name, categoryId, basePrice, price, costPrice, tag, description,
        material, fit, lining, hardware, origin,
        variants, color, size, stockQuantity, imageData, imageUrl, images
      } = req.body;
      const trimmedName = typeof name === 'string' ? name.trim() : '';
      const resolvedPrice = basePrice !== undefined && basePrice !== '' ? basePrice : price;
      if (!trimmedName || resolvedPrice === undefined || resolvedPrice === '') {
        return ApiResponse.error(res, 'Tên và giá bán sản phẩm là bắt buộc.', 400);
      }
      if (trimmedName.length > 200) {
        return ApiResponse.error(res, 'Tên sản phẩm không được vượt quá 200 ký tự.', 400);
      }

      const numericBasePrice = Number(resolvedPrice);
      if (!Number.isFinite(numericBasePrice) || numericBasePrice <= 0) {
        return ApiResponse.error(res, 'Giá bán niêm yết phải là số dương hợp lệ.', 400);
      }

      let numericCostPrice = null;
      if (costPrice !== undefined && costPrice !== null && String(costPrice).trim() !== '') {
        numericCostPrice = Number(costPrice);
        if (!Number.isFinite(numericCostPrice) || numericCostPrice < 0) {
          return ApiResponse.error(res, 'Giá vốn phải là số không âm hợp lệ.', 400);
        }
      }

      const numericCategoryId = Number(categoryId);
      if (!Number.isInteger(numericCategoryId) || numericCategoryId <= 0) {
        return ApiResponse.error(res, 'Danh mục sản phẩm không hợp lệ.', 400);
      }
      const category = await ProductRepository.findCategoryById(numericCategoryId);
      if (!category) {
        return ApiResponse.error(res, 'Danh mục sản phẩm không tồn tại trong cơ sở dữ liệu.', 400);
      }

      if (Array.isArray(variants)) {
        for (const variant of variants) {
          if (!variant || typeof variant !== 'object') {
            return ApiResponse.error(res, 'Danh sách biến thể sản phẩm không hợp lệ.', 400);
          }
          const rawStock = variant.stock ?? variant.stock_quantity;
          if (rawStock !== undefined && (!Number.isInteger(Number(rawStock)) || Number(rawStock) < 0)) {
            return ApiResponse.error(res, 'Số lượng tồn kho của từng biến thể phải là số nguyên không âm.', 400);
          }
          const rawVariantPrice = variant.variantPrice ?? variant.variant_price ?? variant.price;
          if (rawVariantPrice !== undefined && rawVariantPrice !== null && String(rawVariantPrice).trim() !== '') {
            const numericVariantPrice = Number(rawVariantPrice);
            if (!Number.isFinite(numericVariantPrice) || numericVariantPrice <= 0) {
              return ApiResponse.error(res, 'Giá riêng của biến thể phải lớn hơn 0.', 400);
            }
          }
        }
      }

      const result = await ProductService.createProduct({
        name: trimmedName,
        categoryId: numericCategoryId,
        categorySlug: category.slug,
        basePrice: numericBasePrice,
        costPrice: numericCostPrice,
        tag,
        description,
        material,
        fit,
        lining,
        hardware,
        origin,
        variants,
        color,
        size,
        stockQuantity,
        imageData,
        imageUrl,
        images
      });

      cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'recommendations:');
      return ApiResponse.success(res, result, `Đã thêm sản phẩm "${trimmedName}" thành công vào Cơ Sở Dữ Liệu!`, 201);
    } catch (err) {
      next(err);
    }
  }

  static async deleteProduct(req, res, next) {
    try {
      const { id } = req.params;
      await ProductService.deleteProduct(id);
      cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'recommendations:');
      return ApiResponse.success(res, null, `Đã xóa/ẩn sản phẩm #${id} khỏi hệ thống thành công!`);
    } catch (err) {
      next(err);
    }
  }

  static async getCategories(req, res, next) {
    try {
      const categories = await cache.getOrSet('products:categories', 15000, () => ProductService.getCategories());
      return ApiResponse.success(res, categories, 'Lấy danh mục thành công', 200, {
        total: categories.length
      });
    } catch (err) {
      next(err);
    }
  }
}

module.exports = ProductController;


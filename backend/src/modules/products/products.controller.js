const ProductService = require('./products.service');
const ProductRepository = require('./products.repository');
const { parseSearchQuery } = require('./search-query.parser');
const VisualSearchService = require('./visual-search.service');
const { listCacheKey } = require('./products-cache');
const ApiResponse = require('../../utils/response');
const cache = require('../../utils/memoryCache');
const cacheTtl = require('../../config/cache');

class ProductController {
  static async getFilters(req, res, next) {
    try {
      const { category } = req.query;
      const data = await cache.getOrSet(
        `products:filters:${category || 'all'}`,
        cacheTtl.catalogFilters,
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
      if ([search, size, color, material, fit].some(value => value !== undefined && typeof value !== 'string')
          || search?.length > 120
          || size?.length > 50 || color?.length > 100 || material?.length > 100 || fit?.length > 100) {
        return ApiResponse.error(res, 'Thông số bộ lọc không hợp lệ.', 400);
      }
      const invalidPrice = value => value !== undefined && (typeof value !== 'string' || !value.trim() || !Number.isFinite(Number(value)) || Number(value) < 0);
      if ((sizeGroup !== undefined && !['shoe', 'apparel', 'other'].includes(sizeGroup))
          || [minPrice, maxPrice].some(invalidPrice)
          || (minPrice !== undefined && maxPrice !== undefined && Number(minPrice) > Number(maxPrice))) {
        return ApiResponse.error(res, 'Kích cỡ hoặc khoảng giá không hợp lệ.', 400);
      }
      const searchIntent = parseSearchQuery(search);
      const effectiveColor = color?.trim() || searchIntent.color;
      const effectiveSize = size?.trim() || searchIntent.size;
      const searchTerms = searchIntent.terms;
      const effectiveSearch = searchTerms.length
        ? searchTerms.join(' ')
        : (searchIntent.color || searchIntent.size ? undefined : search?.trim());
      const filters = {
        category,
        search: effectiveSearch,
        searchTerms,
        tag,
        page,
        limit,
        size: effectiveSize,
        sizeGroup,
        color: effectiveColor,
        material: material?.trim(),
        fit: fit?.trim(),
        minPrice,
        maxPrice,
        sort,
        includeInactive: false
      };
      const result = await cache.getOrSet(
        listCacheKey(filters),
        cacheTtl.catalog,
        () => ProductService.getProducts(filters)
      );
      return ApiResponse.success(res, result.items, 'Lấy danh sách sản phẩm thành công', 200, {
        total: result.pagination.total,
        pagination: result.pagination,
        searchIntent: {
          terms: searchIntent.terms,
          color: searchIntent.color,
          size: searchIntent.size
        }
      });
    } catch (err) {
      next(err);
    }
  }

  static async visualSearch(req, res, next) {
    try {
      const {
        imageData, search, category, tag, size, sizeGroup, color, material, fit,
        minPrice, maxPrice, sort, limit
      } = req.body || {};
      if (typeof imageData !== 'string' || !imageData.trim()) {
        return ApiResponse.error(res, 'Vui lòng tải lên hình ảnh để tìm kiếm.', 400);
      }
      if (search !== undefined && (typeof search !== 'string' || search.length > 120)) {
        return ApiResponse.error(res, 'Từ khóa tìm kiếm không hợp lệ.', 400);
      }
      const invalidPrice = value => value !== undefined && value !== ''
        && (typeof value !== 'string' && typeof value !== 'number' || !Number.isFinite(Number(value)) || Number(value) < 0);
      if ((sizeGroup !== undefined && !['shoe', 'apparel', 'other', ''].includes(sizeGroup))
          || [minPrice, maxPrice].some(invalidPrice)
          || (minPrice !== undefined && maxPrice !== undefined && minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice))) {
        return ApiResponse.error(res, 'Kích cỡ hoặc khoảng giá không hợp lệ.', 400);
      }
      const searchIntent = parseSearchQuery(search);
      const filters = {
        category,
        search: searchIntent.terms.length ? searchIntent.terms.join(' ') : (searchIntent.color || searchIntent.size ? undefined : search?.trim()),
        searchTerms: searchIntent.terms,
        tag,
        size: String(size || '').trim() || searchIntent.size,
        sizeGroup,
        color: String(color || '').trim() || searchIntent.color,
        material: String(material || '').trim(),
        fit: String(fit || '').trim(),
        minPrice,
        maxPrice,
        sort,
        includeInactive: false
      };
      const visualLimit = Math.min(Math.max(Number(limit) || 24, 1), 100);
      const vectorResult = await VisualSearchService.search({ imageData, category, limit: visualLimit });
      let products = [];
      let analysis = '';
      let aiProvider = null;
      let detectedCategory = null;

      if (vectorResult.mode === 'VECTOR' && vectorResult.productIds.length) {
        const rank = new Map(vectorResult.productIds.map((id, index) => [id, index]));
        const catalogMetadata = await ProductRepository.findAllByIds(vectorResult.productIds, {});
        const rankedMetadata = catalogMetadata.sort((a, b) => (rank.get(Number(a.id)) ?? 9999) - (rank.get(Number(b.id)) ?? 9999));
        const hasExplicitCategoryFilter = Boolean(category && category !== 'all');
        if (!hasExplicitCategoryFilter && rankedMetadata.length) {
          // Kết quả vector hạng 1 là mẫu gần ảnh nhất; dùng danh mục của nó
          // để tránh top-N bị lệch nhóm khi bộ lọc giá loại các mẫu đầu tiên.
          detectedCategory = vectorResult.detectedCategory || String(rankedMetadata[0].catSlug || '').trim() || null;
        }
        const matches = await ProductRepository.findAllByIds(vectorResult.productIds, filters);
        const rankedMatches = matches.sort((a, b) => (rank.get(Number(a.id)) ?? 9999) - (rank.get(Number(b.id)) ?? 9999));
        products = !hasExplicitCategoryFilter && detectedCategory
          ? rankedMatches.filter(product => product.catSlug === detectedCategory)
          : rankedMatches;
        const scoreByProduct = new Map((vectorResult.matches || []).map(match => [Number(match.productId), Number(match.score)]));
        products = products
          .slice(0, visualLimit)
          .map(product => ({
            ...product,
            visualScore: scoreByProduct.get(Number(product.id)) ?? null
          }));
      }

      // Khi đang tìm bằng hình ảnh, bộ lọc chỉ được thu hẹp các kết quả vector.
      // Không lấy danh sách theo bộ lọc chữ để thay thế, vì như vậy sản phẩm
      // không liên quan tới ảnh vẫn có thể xuất hiện khi người dùng đổi danh mục.
      detectedCategory = detectedCategory || vectorResult.detectedCategory || null;
      const categoryGateModes = ['CATEGORY_LOW_CONFIDENCE', 'CATEGORY_FILTER_MISMATCH', 'CATEGORY_UNAVAILABLE'];
      const visualMode = vectorResult.mode === 'VECTOR' && products.length
        ? 'VECTOR_HYBRID'
        : (products.length
          ? 'AI_FALLBACK_FILTERED'
          : (vectorResult.mode === 'VECTOR'
            ? 'VECTOR_NO_FILTER_MATCH'
            : (vectorResult.mode === 'VECTOR_UNAVAILABLE'
              ? 'VECTOR_UNAVAILABLE'
              : (categoryGateModes.includes(vectorResult.mode)
                ? vectorResult.mode
                : (vectorResult.mode === 'VECTOR_LOW_CONFIDENCE' ? 'VECTOR_LOW_CONFIDENCE' : 'VECTOR_NOT_CONFIGURED')))));
      const visualMessage = visualMode === 'VECTOR_NO_FILTER_MATCH'
        || ['VECTOR_LOW_CONFIDENCE', 'VECTOR_EMPTY', 'VECTOR_NO_FILTER_MATCH', ...categoryGateModes].includes(vectorResult.mode)
        ? 'Không tìm thấy sản phẩm tương đồng đủ tin cậy.'
        : 'Tìm kiếm hình ảnh thành công';
      return ApiResponse.success(res, products, visualMessage, 200, {
        meta: {
          mode: visualMode,
          vectorDimension: vectorResult.vectorDimension || null,
          matchedVectorIds: vectorResult.productIds.length,
          vectorReady: vectorResult.mode === 'VECTOR',
          minSimilarity: vectorResult.minSimilarity ?? null,
          topSimilarity: vectorResult.matches?.[0]?.score ?? null,
          detectedCategory,
          detectedCategoryName: vectorResult.detectedCategoryName || null,
          categoryConfidence: vectorResult.categoryConfidence ?? null,
          categoryThreshold: vectorResult.categoryThreshold ?? null,
          categoryModel: vectorResult.categoryModel || null,
          categoryFilter: vectorResult.categoryFilter || (category && category !== 'all' ? category : null),
          categoryCached: Boolean(vectorResult.categoryCached),
          vectorError: vectorResult.error || null,
          analysis,
          aiProvider,
          filters: {
            category: category || 'all',
            search: search || '',
            size: filters.size || '',
            color: filters.color || '',
            material: filters.material || '',
            fit: filters.fit || '',
            minPrice: minPrice || '',
            maxPrice: maxPrice || ''
          }
        },
        searchIntent: { terms: searchIntent.terms, color: searchIntent.color, size: searchIntent.size }
      });
    } catch (err) {
      next(err);
    }
  }

  static async indexVisualProduct(req, res, next) {
    try {
      const { productId, imageData, imageUrl, categorySlug, name } = req.body || {};
      const result = await VisualSearchService.indexProduct({ productId, imageData, imageUrl, categorySlug, name });
      return ApiResponse.success(res, result, 'Đã lập chỉ mục vector cho sản phẩm.');
    } catch (err) {
      next(err);
    }
  }

  static async getProductById(req, res, next) {
    try {
      const { id } = req.params;
      const product = await ProductService.getProductById(id, { includeInactive: true });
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
        variants, color, size, stockQuantity, imageData, imageUrl, images, attributes
      } = req.body;
      const trimmedName = typeof name === 'string' ? name.trim() : '';
      const firstVariantPrice = Array.isArray(variants)
        ? variants.map(variant => variant?.variantPrice ?? variant?.variant_price ?? variant?.price)
          .map(Number).find(value => Number.isFinite(value) && value > 0)
        : undefined;
      const resolvedPrice = basePrice !== undefined && basePrice !== '' ? basePrice : (price ?? firstVariantPrice);
      if (!trimmedName || resolvedPrice === undefined || resolvedPrice === '') {
        return ApiResponse.error(res, 'Tên và giá bán sản phẩm là bắt buộc.', 400);
      }
      if (trimmedName.length > 200) {
        return ApiResponse.error(res, 'Tên sản phẩm không được vượt quá 200 ký tự.', 400);
      }

      const numericBasePrice = Number(resolvedPrice);
      if (!Number.isFinite(numericBasePrice) || numericBasePrice <= 0) {
        return ApiResponse.error(res, 'Giá đại diện suy ra từ các biến thể phải là số dương hợp lệ.', 400);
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
          if (Number(rawStock || 0) > 0 && (rawVariantPrice === undefined || rawVariantPrice === null || String(rawVariantPrice).trim() === '' || !Number.isFinite(Number(rawVariantPrice)) || Number(rawVariantPrice) <= 0)) {
            return ApiResponse.error(res, 'Mỗi size / màu có tồn kho lớn hơn 0 phải được nhập giá bán tương ứng.', 400);
          }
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
        images,
        attributes
      });

      cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'recommendations:');
      return ApiResponse.success(res, result, `Đã thêm sản phẩm "${trimmedName}" thành công vào Cơ Sở Dữ Liệu!`, 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateProduct(req, res, next) {
    try {
      const productId = Number(req.params.id);
      const {
        name, categoryId, basePrice, description, origin,
        material, fit, lining, hardware, variants, images, attributes
      } = req.body;
      const category = await ProductRepository.findCategoryById(Number(categoryId));
      if (!category) {
        return ApiResponse.error(res, 'Danh mục sản phẩm không tồn tại hoặc đã bị khóa.', 400);
      }

      const updated = await ProductService.updateProduct(productId, {
        name: name.trim(),
        categoryId: Number(categoryId),
        basePrice: Number.isFinite(Number(basePrice)) ? Number(basePrice) : undefined,
        description: description ?? '',
        origin: origin ?? '',
        material: material ?? '',
        fit: fit ?? '',
        lining: lining ?? '',
        hardware: hardware ?? '',
        variants: Array.isArray(variants) ? variants : undefined,
        attributes: Array.isArray(attributes) ? attributes : undefined,
        ...(images !== undefined ? { images } : {})
      });
      if (!updated) return ApiResponse.error(res, 'Không tìm thấy sản phẩm đang bán.', 404);

      cache.invalidatePrefix('products:', 'categories:', 'admin:stats', 'recommendations:');
      return ApiResponse.success(res, updated, 'Đã cập nhật sản phẩm thành công.');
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
      const categories = await cache.getOrSet('products:categories', cacheTtl.categories, () => ProductService.getCategories());
      return ApiResponse.success(res, categories, 'Lấy danh mục thành công', 200, {
        total: categories.length
      });
    } catch (err) {
      next(err);
    }
  }
}

module.exports = ProductController;


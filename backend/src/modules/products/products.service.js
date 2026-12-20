const ProductRepository = require('./products.repository');
const ProductImage = require('./product-image');
const VisualSearchService = require('./visual-search.service');

function scheduleVisualIndex(productId) {
  const enabled = String(process.env.VISUAL_SEARCH_AUTO_INDEX || 'true').toLowerCase() !== 'false';
  if (!enabled || process.env.NODE_ENV === 'test' || !productId) return;
  setImmediate(() => {
    VisualSearchService.syncProduct(productId)
      .then(summary => {
        if (summary.failed || summary.skipped) {
          console.warn(`[VisualSearch] Product ${productId} indexed with warnings: ${JSON.stringify(summary)}`);
        }
      })
      .catch(error => console.warn(`[VisualSearch] Auto-index product ${productId} failed: ${error.message}`));
  });
}

class ProductService {
  static async getFilters(category) {
    const [variants, maxPrice] = await Promise.all([
      ProductRepository.findCatalogVariantOptions(category),
      ProductRepository.findMaxAvailablePrice()
    ]);
    const sizeGroups = { shoe: [], apparel: [], other: [] };
    for (const group of Object.keys(sizeGroups)) {
      sizeGroups[group] = [...new Set(variants.filter(variant => variant.size_group === group).map(variant => variant.size).filter(Boolean))];
    }
    return {
      maxPrice,
      sizeGroups,
      sizes: [...new Set(variants.map(variant => variant.size).filter(Boolean))],
      colors: [...new Set(variants.map(variant => variant.color).filter(Boolean))],
      materials: [...new Set(variants.map(variant => variant.material).filter(Boolean))],
      fits: [...new Set(variants.map(variant => variant.fit).filter(Boolean))]
    };
  }

  static async getProducts(filters) {
    return await ProductRepository.findPaginated(filters);
  }

  static async getProductById(id, options = {}) {
    const product = await ProductRepository.findById(id, options);
    if (!product) {
      const err = new Error('Không tìm thấy sản phẩm');
      err.statusCode = 404;
      throw err;
    }
    return product;
  }

  static async createProduct(data) {
    const rawItems = Array.isArray(data.images) && data.images.length
      ? data.images
      : (data.imageData ? [{ imageData: data.imageData, isThumbnail: true }] : []);

    if (rawItems.length > 5) {
      throw Object.assign(new Error('Chỉ hỗ trợ tối đa 5 ảnh cho mỗi sản phẩm.'), { statusCode: 400 });
    }

    const prepared = rawItems.map((entry, idx) => {
      const item = typeof entry === 'string' ? { imageData: entry } : (entry || {});
      const parsed = item.imageData ? ProductImage.parseImage(item.imageData) : null;
      const url = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : null;
      return {
        parsed,
        url,
        isThumbnail: Boolean(item.isThumbnail),
        index: idx
      };
    }).filter(item => item.parsed || item.url);

    const savedFiles = [];
    const resolvedImages = [];
    try {
      for (const item of prepared) {
        if (item.parsed) {
          const saved = await ProductImage.save(item.parsed);
          savedFiles.push(saved);
          resolvedImages.push({ url: saved.url, isThumbnail: item.isThumbnail });
        } else if (item.url) {
          resolvedImages.push({ url: item.url, isThumbnail: item.isThumbnail });
        }
      }

      if (resolvedImages.length > 0 && !resolvedImages.some(img => img.isThumbnail)) {
        resolvedImages[0].isThumbnail = true;
      }

      const primaryUrl = resolvedImages.find(img => img.isThumbnail)?.url || resolvedImages[0]?.url || data.imageUrl;
      const created = await ProductRepository.create({
        ...data,
        imageUrl: primaryUrl,
        images: resolvedImages
      });
      if (resolvedImages.length) scheduleVisualIndex(created?.id);
      return created;
    } catch (error) {
      await Promise.all(savedFiles.map(file => ProductImage.remove(file)));
      throw error;
    }
  }

  static async deleteProduct(id) {
    return await ProductRepository.softDelete(id);
  }

  static async updateProduct(id, data) {
    if (!Object.prototype.hasOwnProperty.call(data, 'images')) {
      return await ProductRepository.updateBasic(id, data);
    }

    const rawItems = Array.isArray(data.images) ? data.images : [];
    const savedFiles = [];
    const resolvedImages = [];
    try {
      for (const entry of rawItems) {
        const item = typeof entry === 'string' ? { imageData: entry } : (entry || {});
        if (item.imageData) {
          const saved = await ProductImage.save(ProductImage.parseImage(item.imageData));
          savedFiles.push(saved);
          resolvedImages.push({ url: saved.url, isThumbnail: Boolean(item.isThumbnail) });
        } else if (typeof item.imageUrl === 'string' && item.imageUrl.trim()) {
          resolvedImages.push({ url: item.imageUrl.trim(), isThumbnail: Boolean(item.isThumbnail) });
        }
      }
      if (resolvedImages.length > 0 && !resolvedImages.some(image => image.isThumbnail)) resolvedImages[0].isThumbnail = true;
      const updated = await ProductRepository.updateBasic(id, { ...data, images: resolvedImages });
      scheduleVisualIndex(id);
      return updated;
    } catch (error) {
      await Promise.all(savedFiles.map(file => ProductImage.remove(file)));
      throw error;
    }
  }

  static async getCategories() {
    return await ProductRepository.findAllCategories();
  }
}

module.exports = ProductService;


const ProductRepository = require('./products.repository');
const ProductImage = require('./product-image');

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
    return await ProductRepository.findAll(filters);
  }

  static async getProductById(id) {
    const product = await ProductRepository.findById(id);
    if (!product) {
      const err = new Error('Không tìm thấy sản phẩm');
      err.statusCode = 404;
      throw err;
    }
    return product;
  }

  static async createProduct(data) {
    const parsed = ProductImage.parseImage(data.imageData);
    const image = parsed ? await ProductImage.save(parsed) : null;
    try {
      return await ProductRepository.create({ ...data, imageUrl: image?.url || data.imageUrl });
    } catch (error) {
      await ProductImage.remove(image);
      throw error;
    }
  }

  static async deleteProduct(id) {
    return await ProductRepository.softDelete(id);
  }

  static async getCategories() {
    return await ProductRepository.findAllCategories();
  }
}

module.exports = ProductService;


const ApiResponse = require('../../utils/response');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const WishlistRepository = require('./wishlist.repository');

/**
 * WishlistController - Điều hướng HTTP cho danh sách sản phẩm yêu thích.
 */
class WishlistController {
  static async list(req, res, next) {
    try {
      const userId = req.user.id;
      const pg = parsePagination(req.query, 10, 100);
      const { category, sort } = req.query;
      const { items, total, allIds } = await WishlistRepository.listByUser(userId, {
        category,
        sort,
        offset: pg.offset,
        limit: pg.limit
      });
      return ApiResponse.success(res, items, 'Lấy danh sách yêu thích thành công', 200, {
        total,
        totalAll: allIds.length,
        allIds,
        pagination: buildPaginationMeta(total, pg.page, pg.limit)
      });
    } catch (err) {
      next(err);
    }
  }

  static async add(req, res, next) {
    try {
      const userId = req.user.id;
      const { productId } = req.body;
      if (!productId) return ApiResponse.error(res, 'productId là bắt buộc', 400);

      const product = await WishlistRepository.findActiveProduct(Number(productId));
      if (!product) return ApiResponse.error(res, 'Sản phẩm không tồn tại', 404);

      const inserted = await WishlistRepository.addItem(userId, Number(productId));
      if (!inserted) {
        return ApiResponse.success(res, null, 'Sản phẩm đã có trong danh sách yêu thích.');
      }
      return ApiResponse.success(res, null, `Đã thêm "${product.name}" vào danh sách yêu thích!`, 201);
    } catch (err) {
      next(err);
    }
  }

  static async remove(req, res, next) {
    try {
      await WishlistRepository.removeItem(req.user.id, Number(req.params.productId));
      return ApiResponse.success(res, null, 'Đã xóa sản phẩm khỏi danh sách yêu thích.');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = WishlistController;

const ReviewRepository = require('./reviews.repository');
const ApiResponse = require('../../utils/response');
const cache = require('../../utils/memoryCache');

class ReviewController {
  static async getProductReviews(req, res, next) {
    try {
      const { id } = req.params;
      const { page, limit, rating, hasImage } = req.query;
      const data = await ReviewRepository.findByProductId(id, { page, limit, rating, hasImage });
      return res.json({
        status: 'success',
        summary: data.summary,
        reviews: data.reviews,
        pagination: data.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async checkEligibility(req, res, next) {
    try {
      const { id } = req.params;
      const eligible = await ReviewRepository.checkPurchaseEligibility(id, req.user.id);
      return ApiResponse.success(res, {
        eligible,
        reason: eligible
          ? 'Đủ điều kiện đánh giá'
          : 'Chỉ khách hàng đã mua sản phẩm này và đơn hàng đã hoàn tất (COMPLETED) mới được quyền đánh giá.'
      });
    } catch (err) {
      next(err);
    }
  }

  static async createReview(req, res, next) {
    try {
      const { productId, rating, comment, variantInfo } = req.body;
      if (typeof comment !== 'string' || !comment.trim()) {
        return ApiResponse.error(res, 'Nội dung đánh giá là bắt buộc', 400);
      }

      const eligible = await ReviewRepository.checkPurchaseEligibility(productId, req.user.id);
      if (!eligible) {
        return ApiResponse.error(res, 'Chỉ khách hàng đã mua sản phẩm này và đơn hàng đã hoàn tất (COMPLETED) mới được quyền đánh giá.', 403);
      }

      const existing = await ReviewRepository.findByUserAndProduct(req.user.id, productId);
      if (existing) {
        return ApiResponse.error(res, 'Bạn đã đánh giá sản phẩm này rồi. Mỗi tài khoản chỉ được đánh giá một lần cho mỗi sản phẩm.', 409);
      }

      await ReviewRepository.create({
        productId, userId: req.user.id, userName: req.user.fullName, userEmail: req.user.email, rating, comment, variantInfo
      });
      cache.invalidatePrefix('products:', 'admin:stats');
      return ApiResponse.success(res, null, 'Cảm ơn bạn! Đánh giá đã được lưu vào Cơ sở dữ liệu và xuất bản thành công!', 201);
    } catch (err) {
      next(err);
    }
  }

  static async likeReview(req, res, next) {
    try {
      const { id } = req.params;
      const result = await ReviewRepository.like(id, req.user.id);
      if (!result.reviewExists) {
        return ApiResponse.error(res, 'Không tìm thấy đánh giá.', 404);
      }
      if (result.alreadyLiked) {
        return ApiResponse.error(res, 'Tài khoản này đã đánh dấu đánh giá này là hữu ích.', 409);
      }
      return ApiResponse.success(res, { helpfulCount: Number(result.helpfulCount || 0) }, 'Cảm ơn bạn đã ghi nhận đánh giá hữu ích!', 200);
    } catch (err) {
      next(err);
    }
  }

  static async getAdminReviews(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await ReviewRepository.findAllForAdmin({ page, limit });
      return ApiResponse.success(res, result.items, 'Lấy danh sách đánh giá thành công', 200, {
        total: result.pagination.total,
        pagination: result.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async approveReview(req, res, next) {
    try {
      const { id } = req.params;
      await ReviewRepository.approve(id);
      cache.invalidatePrefix('products:', 'admin:stats');
      return ApiResponse.success(res, null, `Đã phê duyệt công khai đánh giá #${id} thành công!`);
    } catch (err) {
      next(err);
    }
  }

  static async deleteReview(req, res, next) {
    try {
      const { id } = req.params;
      await ReviewRepository.delete(id);
      cache.invalidatePrefix('products:', 'admin:stats');
      return ApiResponse.success(res, null, `Đã xóa đánh giá #${id} khỏi CSDL thành công!`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = ReviewController;


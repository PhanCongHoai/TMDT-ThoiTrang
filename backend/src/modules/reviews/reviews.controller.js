const ReviewRepository = require('./reviews.repository');
const ApiResponse = require('../../utils/response');

class ReviewController {
  static async getProductReviews(req, res, next) {
    try {
      const { id } = req.params;
      const data = await ReviewRepository.findByProductId(id);
      return res.json({
        status: 'success',
        summary: data.summary,
        reviews: data.reviews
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

      await ReviewRepository.create({
        productId, userName: req.user.fullName, userEmail: req.user.email, rating, comment, variantInfo
      });
      return ApiResponse.success(res, null, 'Cảm ơn bạn! Đánh giá đã được lưu vào Cơ sở dữ liệu và xuất bản thành công!', 201);
    } catch (err) {
      next(err);
    }
  }

  static async likeReview(req, res, next) {
    try {
      const { id } = req.params;
      if (!await ReviewRepository.like(id)) {
        return ApiResponse.error(res, 'Không tìm thấy đánh giá.', 404);
      }
      return ApiResponse.success(res, null, 'Cảm ơn bạn đã ghi nhận đánh giá hữu ích!', 200);
    } catch (err) {
      next(err);
    }
  }

  static async getAdminReviews(req, res, next) {
    try {
      const reviews = await ReviewRepository.findAllForAdmin();
      return ApiResponse.success(res, reviews, 'Lấy danh sách đánh giá thành công', 200, {
        total: reviews.length
      });
    } catch (err) {
      next(err);
    }
  }

  static async approveReview(req, res, next) {
    try {
      const { id } = req.params;
      await ReviewRepository.approve(id);
      return ApiResponse.success(res, null, `Đã phê duyệt công khai đánh giá #${id} thành công!`);
    } catch (err) {
      next(err);
    }
  }

  static async deleteReview(req, res, next) {
    try {
      const { id } = req.params;
      await ReviewRepository.delete(id);
      return ApiResponse.success(res, null, `Đã xóa đánh giá #${id} khỏi CSDL thành công!`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = ReviewController;


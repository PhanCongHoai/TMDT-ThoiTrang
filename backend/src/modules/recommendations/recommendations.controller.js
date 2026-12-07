const ApiResponse = require('../../utils/response');
const RecommendationService = require('./recommendations.service');
const cache = require('../../utils/memoryCache');
const cacheTtl = require('../../config/cache');

/**
 * RecommendationsController - Điều hướng HTTP cho hệ thống gợi ý sản phẩm.
 */
class RecommendationsController {
  static async list(req, res, next) {
    try {
      // Never trust a guest-supplied userId: recommendations must not become
      // an account-history oracle. Guests are personalized only by their own
      // anonymous/session identifiers.
      const userId = req.user?.id || null;
      const sessionId = req.headers['x-session-id'] || req.query.sessionId || null;
      const anonymousId = req.headers['x-anonymous-id'] || req.query.anonymousId || null;
      const productId = req.query.productId || null;
      const limit = Number(req.query.limit) || 6;

      const params = { userId, sessionId, anonymousId, limit, productId };
      const result = await cache.getOrSet(
        `recommendations:list:${JSON.stringify(params)}`,
        cacheTtl.recommendations,
        () => RecommendationService.getRecommendations(params)
      );

      return ApiResponse.success(
        res,
        result.items,
        result.mode === 'PERSONALIZED_HYBRID'
          ? 'Gợi ý sản phẩm cá nhân hóa theo phong cách của bạn'
          : 'Gợi ý sản phẩm thịnh hành được yêu thích nhất',
        200,
        {
          total: result.total,
          mode: result.mode,
          contextCount: result.contextProductCount,
          signalTypes: result.signalTypes
        }
      );
    } catch (err) {
      next(err);
    }
  }

  static async similar(req, res, next) {
    try {
      const productId = Number(req.params.productId);
      const limit = Number(req.query.limit) || 4;
      const result = await RecommendationService.getRecommendations({ productId, limit });
      return ApiResponse.success(res, result.items, 'Lấy danh sách sản phẩm tương tự thành công', 200, {
        total: result.total
      });
    } catch (err) {
      next(err);
    }
  }
}

module.exports = RecommendationsController;

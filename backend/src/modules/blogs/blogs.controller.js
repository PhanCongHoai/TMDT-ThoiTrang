const ApiResponse = require('../../utils/response');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const BlogsRepository = require('./blogs.repository');
const cache = require('../../utils/memoryCache');
const cacheTtl = require('../../config/cache');

/**
 * BlogsController - Điều hướng HTTP cho Tạp chí & Bài viết biên tập.
 */
class BlogsController {
  static async list(req, res, next) {
    try {
      const { category, search } = req.query;
      const pg = parsePagination(req.query, 10, 100);
      const { items, total } = await cache.getOrSet(
        `blogs:list:${category || 'all'}:${search || ''}:${pg.offset}:${pg.limit}`,
        cacheTtl.blogs,
        () => BlogsRepository.findAll({ category, search, offset: pg.offset, limit: pg.limit })
      );
      return ApiResponse.success(res, items, 'Lấy danh sách bài viết thành công', 200, {
        total,
        pagination: buildPaginationMeta(total, pg.page, pg.limit)
      });
    } catch (err) {
      next(err);
    }
  }

  static async getByIdOrSlug(req, res, next) {
    try {
      const raw = String(req.params.idOrSlug || '').trim();
      if (!raw) return ApiResponse.error(res, 'Thiếu định danh bài viết', 400);
      const blog = await cache.getOrSet(`blogs:detail:${raw}`, cacheTtl.blogs, () => BlogsRepository.findByIdOrSlug(raw));
      if (!blog) return ApiResponse.error(res, 'Không tìm thấy bài viết.', 404);
      return ApiResponse.success(res, blog, 'Lấy chi tiết bài viết thành công');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = BlogsController;

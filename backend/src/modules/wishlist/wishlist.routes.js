const express = require('express');
const router = express.Router();
const { query } = require('../../config/db');
const { verifyToken } = require('../../middlewares/auth.middleware');
const ApiResponse = require('../../utils/response');
const { productBadgeJoin } = require('../products/product-badges');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');

// GET Wishlist (paginated 10 items per page)
router.get('/', verifyToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const pg = parsePagination(req.query, 10, 100);
    const { category, sort } = req.query;
    const whereClauses = ['w.user_id = @userId'];
    const params = { userId, offset: pg.offset, limit: pg.limit };

    if (category && category !== 'all') {
      whereClauses.push('c.slug = @category');
      params.category = String(category).trim();
    }
    const whereSql = whereClauses.join(' AND ');

    let orderBy = 'ORDER BY w.created_at DESC, w.id DESC';
    if (sort === 'price-asc') orderBy = 'ORDER BY p.base_price ASC, w.id DESC';
    else if (sort === 'price-desc') orderBy = 'ORDER BY p.base_price DESC, w.id DESC';

    const countRes = await query(`
      SELECT COUNT(*) AS total
      FROM wishlists w
      JOIN products p ON w.product_id = p.id AND p.is_active = 1
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE ${whereSql}
    `, params);
    const total = Number(countRes.recordset[0]?.total || 0);

    const allIdsRes = await query(`
      SELECT w.product_id
      FROM wishlists w
      JOIN products p ON w.product_id = p.id AND p.is_active = 1
      WHERE w.user_id = @userId
      ORDER BY w.created_at DESC, w.id DESC
    `, { userId });

    const result = await query(`
      SELECT w.id AS wishlist_id, w.created_at AS added_at,
             p.id, p.name, p.slug, p.base_price AS price, badge.tag, p.material,
             c.name AS category, c.slug AS category_slug,
             COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
             COALESCE(AVG(CAST(r.rating AS FLOAT)), 5.0) AS rating,
             COUNT(r.id) AS review_count
      FROM wishlists w
      JOIN products p ON w.product_id = p.id AND p.is_active = 1
      ${productBadgeJoin}
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN (
        SELECT product_id, image_url, ROW_NUMBER() OVER(PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
        FROM product_images
      ) img ON p.id = img.product_id AND img.rn = 1
      LEFT JOIN product_reviews r ON p.id = r.product_id
      WHERE ${whereSql}
      GROUP BY w.id, w.created_at, p.id, p.name, p.slug, p.base_price, badge.tag, p.material, c.name, c.slug, img.image_url
      ${orderBy}
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, params);

    const allIds = allIdsRes.recordset.map(r => Number(r.product_id));
    return ApiResponse.success(res, result.recordset, 'Lấy danh sách yêu thích thành công', 200, {
      total,
      totalAll: allIds.length,
      allIds,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    });
  } catch (err) {
    next(err);
  }
});

// POST Add to Wishlist
router.post('/', verifyToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { productId } = req.body;
    if (!productId) {
      return ApiResponse.error(res, 'productId là bắt buộc', 400);
    }

    const prodCheck = await query('SELECT id, name FROM products WHERE id = @productId AND is_active = 1', { productId: Number(productId) });
    if (!prodCheck.recordset.length) {
      return ApiResponse.error(res, 'Sản phẩm không tồn tại', 404);
    }

    const insert = await query(`
      INSERT INTO wishlists (user_id, product_id)
      SELECT @userId, @productId
      WHERE NOT EXISTS (
        SELECT 1 FROM wishlists WITH (UPDLOCK, HOLDLOCK)
        WHERE user_id = @userId AND product_id = @productId
      )
    `, { userId, productId: Number(productId) });

    if (!insert.rowsAffected[0]) {
      return ApiResponse.success(res, null, 'Sản phẩm đã có trong danh sách yêu thích.');
    }

    return ApiResponse.success(res, null, `Đã thêm "${prodCheck.recordset[0].name}" vào danh sách yêu thích!`, 201);
  } catch (err) {
    next(err);
  }
});

// DELETE Remove from Wishlist
router.delete('/:productId', verifyToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { productId } = req.params;

    await query('DELETE FROM wishlists WHERE user_id = @userId AND product_id = @productId', {
      userId, productId: Number(productId)
    });

    return ApiResponse.success(res, null, 'Đã xóa sản phẩm khỏi danh sách yêu thích.');
  } catch (err) {
    next(err);
  }
});

module.exports = router;


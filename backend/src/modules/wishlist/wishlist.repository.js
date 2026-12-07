const { query } = require('../../config/db');
const { productBadgeJoin } = require('../products/product-badges');

/**
 * WishlistRepository - Truy vấn danh sách yêu thích của khách hàng trong SQL Server.
 */
class WishlistRepository {
  static async listByUser(userId, { category, sort, offset = 0, limit = 10 } = {}) {
    const whereClauses = ['w.user_id = @userId'];
    const params = { userId, offset, limit };

    if (category && category !== 'all') {
      whereClauses.push('c.slug = @category');
      params.category = String(category).trim();
    }
    const whereSql = whereClauses.join(' AND ');

    let orderBy = 'ORDER BY w.created_at DESC, w.id DESC';
    if (sort === 'price-asc') orderBy = 'ORDER BY price.product_price ASC, w.id DESC';
    else if (sort === 'price-desc') orderBy = 'ORDER BY price.product_price DESC, w.id DESC';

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
             p.id, p.name, p.slug, COALESCE(price.product_price, 0) AS price, badge.tag, p.material,
             c.name AS category, c.slug AS category_slug,
             COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
             COALESCE(AVG(CAST(r.rating AS FLOAT)), 5.0) AS rating,
             COUNT(r.id) AS review_count
      FROM wishlists w
      JOIN products p ON w.product_id = p.id AND p.is_active = 1
      ${productBadgeJoin}
      OUTER APPLY (SELECT MIN(pv.variant_price) AS product_price FROM product_variants pv WHERE pv.product_id = p.id) price
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN (
        SELECT product_id, image_url, ROW_NUMBER() OVER(PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
        FROM product_images
      ) img ON p.id = img.product_id AND img.rn = 1
      LEFT JOIN product_reviews r ON p.id = r.product_id
      WHERE ${whereSql}
      GROUP BY w.id, w.created_at, p.id, p.name, p.slug, price.product_price, badge.tag, p.material, c.name, c.slug, img.image_url
      ${orderBy}
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, params);

    return {
      items: result.recordset,
      total,
      allIds: allIdsRes.recordset.map(r => Number(r.product_id))
    };
  }

  static async findActiveProduct(productId) {
    const res = await query('SELECT id, name FROM products WHERE id = @productId AND is_active = 1', { productId });
    return res.recordset[0] || null;
  }

  static async addItem(userId, productId) {
    const insert = await query(`
      INSERT INTO wishlists (user_id, product_id)
      SELECT @userId, @productId
      WHERE NOT EXISTS (
        SELECT 1 FROM wishlists WITH (UPDLOCK, HOLDLOCK)
        WHERE user_id = @userId AND product_id = @productId
      )
    `, { userId, productId });
    return Number(insert.rowsAffected[0] || 0) > 0;
  }

  static async removeItem(userId, productId) {
    await query('DELETE FROM wishlists WHERE user_id = @userId AND product_id = @productId', { userId, productId });
  }
}

module.exports = WishlistRepository;

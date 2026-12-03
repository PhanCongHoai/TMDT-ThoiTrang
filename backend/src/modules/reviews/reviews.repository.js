const { query } = require('../../config/db');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');

class ReviewRepository {
  static async findByProductId(productId, { page, limit, rating, hasImage } = {}) {
    const pg = parsePagination({ page, limit }, 10, 100);
    const summaryRes = await query(`
      SELECT
        COUNT(*) AS total_reviews,
        AVG(CAST(rating AS FLOAT)) AS avg_rating,
        SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) AS star_5,
        SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) AS star_4,
        SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) AS star_3,
        SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) AS star_2,
        SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) AS star_1,
        SUM(CASE WHEN NULLIF(LTRIM(RTRIM(image_url)), '') IS NOT NULL THEN 1 ELSE 0 END) AS with_image_count
      FROM product_reviews
      WHERE product_id = @id
    `, { id: productId });

    const sRow = summaryRes.recordset[0] || {};
    const totalReviews = Number(sRow.total_reviews || 0);
    const avg = totalReviews > 0 && sRow.avg_rating !== null ? Number(Number(sRow.avg_rating).toFixed(1)) : null;

    const whereClauses = ['product_id = @id'];
    const params = { id: productId, offset: pg.offset, limit: pg.limit };
    const numericRating = Number(rating);
    if (Number.isInteger(numericRating) && numericRating >= 1 && numericRating <= 5) {
      whereClauses.push('rating = @rating');
      params.rating = numericRating;
    }
    if (hasImage === true || hasImage === '1' || hasImage === 'true') {
      whereClauses.push("NULLIF(LTRIM(RTRIM(image_url)), '') IS NOT NULL");
    }
    const whereSql = whereClauses.join(' AND ');

    const countRes = await query(`SELECT COUNT(*) AS total FROM product_reviews WHERE ${whereSql}`, params);
    const filteredTotal = Number(countRes.recordset[0]?.total || 0);

    const result = await query(`
      SELECT id, product_id, user_name, rating, comment, variant_info, image_url,
        admin_reply, is_verified_buyer, helpful_count, created_at
      FROM product_reviews
      WHERE ${whereSql}
      ORDER BY created_at DESC, id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, params);

    return {
      summary: {
        averageRating: avg,
        totalReviews,
        withImageCount: Number(sRow.with_image_count || 0),
        ratingCounts: {
          5: Number(sRow.star_5 || 0),
          4: Number(sRow.star_4 || 0),
          3: Number(sRow.star_3 || 0),
          2: Number(sRow.star_2 || 0),
          1: Number(sRow.star_1 || 0)
        }
      },
      reviews: result.recordset,
      pagination: buildPaginationMeta(filteredTotal, pg.page, pg.limit)
    };
  }

  static async findByUserAndProduct(userId, productId) {
    const result = await query(`
      SELECT TOP (1) id
      FROM product_reviews
      WHERE user_id = @userId AND product_id = @productId
    `, { userId, productId });
    return result.recordset[0] || null;
  }

  static async create({ productId, userId, userName, userEmail, rating, comment, variantInfo }) {
    await query(`
      INSERT INTO product_reviews (product_id, user_id, user_name, user_email, rating, comment, variant_info, is_verified_buyer)
      VALUES (@productId, @userId, @userName, @userEmail, @rating, @comment, @variantInfo, 1)
    `, {
      productId: Number(productId) || 1,
      userId: Number(userId),
      userName,
      userEmail: userEmail || '',
      rating: Number(rating) || 5,
      comment,
      variantInfo: variantInfo || 'Khách hàng AURALIÈ VIP'
    });
    return true;
  }

  static async checkPurchaseEligibility(productId, userId) {
    const id = Number(productId);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) return false;
    const result = await query(`
      SELECT TOP (1) 1 AS eligible
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN product_variants pv ON pv.id = oi.variant_id
      WHERE o.user_id = @userId AND o.status = 'COMPLETED' AND pv.product_id = @productId
    `, { productId: id, userId });
    return result.recordset.length > 0;
  }

  static async like(id, userId) {
    const reviewId = Number(id);
    const accountId = Number(userId);
    if (!Number.isInteger(reviewId) || reviewId < 1 || reviewId > 2147483647
      || !Number.isInteger(accountId) || accountId < 1) {
      return { reviewExists: false, alreadyLiked: false, inserted: false, helpfulCount: 0 };
    }
    const result = await query(`
      DECLARE @reviewExists BIT = CASE WHEN EXISTS (
        SELECT 1 FROM product_reviews WHERE id = @reviewId
      ) THEN 1 ELSE 0 END;
      DECLARE @alreadyLiked BIT = 0;
      DECLARE @inserted BIT = 0;

      IF @reviewExists = 1 AND EXISTS (
        SELECT 1 FROM review_likes WHERE review_id = @reviewId AND user_id = @userId
      ) SET @alreadyLiked = 1;

      IF @reviewExists = 1 AND @alreadyLiked = 0
      BEGIN
        BEGIN TRY
          INSERT INTO review_likes (review_id, user_id) VALUES (@reviewId, @userId);
          UPDATE product_reviews
          SET helpful_count = ISNULL(helpful_count, 0) + 1
          WHERE id = @reviewId;
          SET @inserted = 1;
        END TRY
        BEGIN CATCH
          IF ERROR_NUMBER() NOT IN (2601, 2627) THROW;
          SET @alreadyLiked = 1;
        END CATCH;
      END;

      SELECT @reviewExists AS reviewExists,
             @alreadyLiked AS alreadyLiked,
             @inserted AS inserted,
             (SELECT ISNULL(helpful_count, 0) FROM product_reviews WHERE id = @reviewId) AS helpfulCount;
    `, { reviewId, userId: accountId });
    return result.recordset[0] || { reviewExists: false, alreadyLiked: false, inserted: false, helpfulCount: 0 };
  }

  static async findAllForAdmin({ page, limit } = {}) {
    const pg = parsePagination({ page, limit }, 10, 100);
    const countRes = await query(`SELECT COUNT(*) AS total FROM product_reviews`);
    const total = Number(countRes.recordset[0]?.total || 0);
    const result = await query(`
      SELECT r.*, p.name AS product_name 
      FROM product_reviews r
      LEFT JOIN products p ON r.product_id = p.id
      ORDER BY r.created_at DESC, r.id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, { offset: pg.offset, limit: pg.limit });
    return {
      items: result.recordset,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  static async approve(id) {
    await query(`UPDATE product_reviews SET is_verified_buyer = 1 WHERE id = @id`, { id });
    return true;
  }

  static async delete(id) {
    await query(`DELETE FROM product_reviews WHERE id = @id`, { id });
    return true;
  }
}

module.exports = ReviewRepository;


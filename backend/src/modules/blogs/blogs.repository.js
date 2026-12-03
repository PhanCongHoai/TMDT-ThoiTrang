const { query } = require('../../config/db');

const BLOG_CATEGORY_MAP = {
  'xu-huong': 'XU HƯỚNG',
  'nghe-thuat': 'NGHỆ THUẬT CẮT MAY',
  'bi-quyet': 'BÍ QUYẾT PHONG CÁCH',
  vip: 'ĐẶC QUYỀN VIP'
};

/**
 * BlogsRepository - Truy vấn dữ liệu bài viết tạp chí từ SQL Server.
 */
class BlogsRepository {
  static async findAll({ category, search, offset = 0, limit = 10 } = {}) {
    const whereClauses = [];
    const params = { offset, limit };

    if (category && category !== 'all') {
      const mapped = BLOG_CATEGORY_MAP[String(category).trim()] || String(category).trim();
      whereClauses.push('UPPER(category) LIKE @categoryPattern');
      params.categoryPattern = `%${mapped.toUpperCase()}%`;
    }
    if (search && String(search).trim()) {
      whereClauses.push('(title LIKE @search OR summary LIKE @search OR content LIKE @search)');
      params.search = `%${String(search).trim()}%`;
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRes = await query(`SELECT COUNT(*) AS total FROM blogs ${whereSql}`, params);
    const total = Number(countRes.recordset[0]?.total || 0);

    const result = await query(
      `SELECT * FROM blogs ${whereSql} ORDER BY id ASC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
      params
    );
    return { items: result.recordset, total };
  }

  static async findByIdOrSlug(idOrSlug) {
    const raw = String(idOrSlug || '').trim();
    const isNumericId = /^\d+$/.test(raw);
    const result = isNumericId
      ? await query('SELECT * FROM blogs WHERE id = @id', { id: Number(raw) })
      : await query('SELECT * FROM blogs WHERE slug = @slug', { slug: raw });
    return result.recordset[0] || null;
  }
}

module.exports = BlogsRepository;

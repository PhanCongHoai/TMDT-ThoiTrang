const express = require('express');
const router = express.Router();
const { query } = require('../../config/db');
const ApiResponse = require('../../utils/response');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');

const BLOG_CATEGORY_MAP = {
  'xu-huong': 'XU HƯỚNG',
  'nghe-thuat': 'NGHỆ THUẬT CẮT MAY',
  'bi-quyet': 'BÍ QUYẾT PHONG CÁCH',
  vip: 'ĐẶC QUYỀN VIP'
};

router.get('/', async (req, res, next) => {
  try {
    const { category, search } = req.query;
    const pg = parsePagination(req.query, 10, 100);
    const whereClauses = [];
    const params = { offset: pg.offset, limit: pg.limit };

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

    return ApiResponse.success(res, result.recordset, 'Lấy danh sách bài viết thành công', 200, {
      total,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

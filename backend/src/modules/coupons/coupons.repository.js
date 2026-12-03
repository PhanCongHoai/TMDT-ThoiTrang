const { query } = require('../../config/db');

/**
 * CouponsRepository - Truy vấn mã giảm giá hợp lệ từ SQL Server.
 */
class CouponsRepository {
  static async findActiveValidByCode(code) {
    const result = await query(`
      SELECT * FROM coupons
      WHERE code = @code
        AND is_active = 1
        AND (expiry_date IS NULL OR expiry_date >= SYSUTCDATETIME())
        AND (usage_limit IS NULL OR COALESCE(used_count, 0) < usage_limit)
    `, { code });
    return result.recordset[0] || null;
  }
}

module.exports = CouponsRepository;

const { query } = require('../../config/db');

async function listTablePaginated(tableName, orderByCol, { offset = 0, limit = 10 } = {}) {
  const countRes = await query(`SELECT COUNT(*) AS total FROM ${tableName}`);
  const total = Number(countRes.recordset[0]?.total || 0);
  const result = await query(
    `SELECT * FROM ${tableName} ORDER BY ${orderByCol} DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    { offset, limit }
  );
  return { items: result.recordset, total };
}

/**
 * InquiriesRepository - Lưu trữ và truy vấn yêu cầu tư vấn & đăng ký bản tin.
 */
class InquiriesRepository {
  static async createContact({ fullName, email, phone = '', service = 'Tư vấn chung', message = '' }) {
    await query(`
      INSERT INTO contact_inquiries (full_name, email, phone, service, message, status)
      VALUES (@fullName, @email, @phone, @service, @message, 'PENDING')
    `, { fullName, email, phone, service, message });
  }

  static listInquiries(pagination) {
    return listTablePaginated('contact_inquiries', 'created_at', pagination);
  }

  static async findSubscriberByEmail(email) {
    const existing = await query('SELECT id FROM newsletter_subscribers WHERE email = @email', { email });
    return existing.recordset[0] || null;
  }

  static async createSubscriber({ email, name = '' }) {
    await query(`
      INSERT INTO newsletter_subscribers (email, name, is_active)
      VALUES (@email, @name, 1)
    `, { email, name });
  }

  static listSubscribers(pagination) {
    return listTablePaginated('newsletter_subscribers', 'subscribed_at', pagination);
  }
}

module.exports = InquiriesRepository;

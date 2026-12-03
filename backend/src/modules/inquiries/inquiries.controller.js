const ApiResponse = require('../../utils/response');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const InquiriesRepository = require('./inquiries.repository');

/**
 * InquiriesController - Xử lý yêu cầu liên hệ đặt lịch và đăng ký bản tin.
 */
class InquiriesController {
  static async submitContact(req, res, next) {
    try {
      const { fullName, email, phone, service, message } = req.body;
      if (!fullName || !email) {
        return ApiResponse.error(res, 'Vui lòng nhập đầy đủ họ tên và email.', 400);
      }
      if (!email.includes('@')) {
        return ApiResponse.error(res, 'Địa chỉ email không hợp lệ.', 400);
      }

      await InquiriesRepository.createContact({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone ? phone.trim() : '',
        service: service || 'Tư vấn chung',
        message: message ? message.trim() : ''
      });

      return ApiResponse.success(
        res,
        null,
        'Yêu cầu tư vấn của bạn đã được ghi nhận! Chuyên viên VIP sẽ liên hệ trong vòng 30 phút.',
        201
      );
    } catch (err) {
      next(err);
    }
  }

  static async getInquiries(req, res, next) {
    try {
      const pg = parsePagination(req.query, 10, 100);
      const { items, total } = await InquiriesRepository.listInquiries({ offset: pg.offset, limit: pg.limit });
      return ApiResponse.success(res, items, 'Lấy danh sách yêu cầu tư vấn thành công', 200, {
        total,
        pagination: buildPaginationMeta(total, pg.page, pg.limit)
      });
    } catch (err) {
      next(err);
    }
  }

  static async subscribeNewsletter(req, res, next) {
    try {
      const { email, name } = req.body;
      if (!email || !email.includes('@')) {
        return ApiResponse.error(res, 'Vui lòng nhập địa chỉ email hợp lệ.', 400);
      }

      const cleanEmail = email.trim().toLowerCase();
      const existing = await InquiriesRepository.findSubscriberByEmail(cleanEmail);
      if (existing) {
        return ApiResponse.success(res, null, 'Email này đã được đăng ký nhận bản tin AURALIÈ!');
      }

      await InquiriesRepository.createSubscriber({ email: cleanEmail, name: name ? name.trim() : '' });
      return ApiResponse.success(
        res,
        null,
        `Cảm ơn! Email ${cleanEmail} đã được thêm vào danh sách nhận bản tin AURALIÈ độc quyền.`,
        201
      );
    } catch (err) {
      next(err);
    }
  }

  static async getSubscribers(req, res, next) {
    try {
      const pg = parsePagination(req.query, 10, 100);
      const { items, total } = await InquiriesRepository.listSubscribers({ offset: pg.offset, limit: pg.limit });
      return ApiResponse.success(res, items, 'Lấy danh sách đăng ký nhận tin thành công', 200, {
        total,
        pagination: buildPaginationMeta(total, pg.page, pg.limit)
      });
    } catch (err) {
      next(err);
    }
  }
}

module.exports = InquiriesController;

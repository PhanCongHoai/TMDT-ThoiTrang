const ApiResponse = require('../../utils/response');
const { tiers } = require('./membership');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{8,20}$/;

class UserValidation {
  static validateProfileUpdate(req, res, next) {
    const { fullName, phone, address } = req.body || {};
    if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
      return ApiResponse.error(res, 'Họ và tên không được để trống.', 400);
    }
    if (fullName.trim().length > 120) {
      return ApiResponse.error(res, 'Họ và tên không được vượt quá 120 ký tự.', 400);
    }
    if (phone && (typeof phone !== 'string' || !PHONE_REGEX.test(phone.trim()))) {
      return ApiResponse.error(res, 'Số điện thoại không hợp lệ (8–20 ký tự số).', 400);
    }
    if (address && (typeof address !== 'string' || address.trim().length > 255)) {
      return ApiResponse.error(res, 'Địa chỉ không được vượt quá 255 ký tự.', 400);
    }
    next();
  }

  static validateUpdateUser(req, res, next) {
    const targetUserId = Number(req.params.id);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return ApiResponse.error(res, 'Mã khách hàng không hợp lệ.', 400);
    }
    const body = req.body || {};
    if (Object.keys(body).some(key => !['vipTier', 'roleName', 'reason'].includes(key))) {
      return ApiResponse.error(res, 'Admin chỉ được chỉnh hạng thành viên, vai trò và lý do điều chỉnh.', 400);
    }
    const { vipTier, roleName, reason } = body;
    if (vipTier !== undefined && !tiers.includes(vipTier)) {
      return ApiResponse.error(res, 'Hạng thành viên không hợp lệ.', 400);
    }
    if (roleName !== undefined && !['ADMIN', 'CUSTOMER'].includes(roleName)) {
      return ApiResponse.error(res, 'Vai trò không hợp lệ.', 400);
    }
    if (reason !== undefined && (typeof reason !== 'string' || reason.trim().length > 500)) {
      return ApiResponse.error(res, 'Lý do điều chỉnh không được vượt quá 500 ký tự.', 400);
    }
    next();
  }

  static validateStatusUpdate(req, res, next) {
    const targetUserId = Number(req.params.id);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return ApiResponse.error(res, 'Mã khách hàng không hợp lệ.', 400);
    }
    const { isActive, reason } = req.body || {};
    if (typeof isActive !== 'boolean') {
      return ApiResponse.error(res, 'Trạng thái isActive phải là true hoặc false.', 400);
    }
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';
    if (!isActive && cleanReason.length < 3) {
      return ApiResponse.error(res, 'Vui lòng nhập lý do khóa tài khoản (ít nhất 3 ký tự).', 400);
    }
    if (cleanReason.length > 500) {
      return ApiResponse.error(res, 'Lý do không được vượt quá 500 ký tự.', 400);
    }
    next();
  }
}

module.exports = UserValidation;

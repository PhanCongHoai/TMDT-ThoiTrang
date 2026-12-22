const ApiResponse = require('../../utils/response');
const UserRepository = require('./users.repository');
const UserService = require('./users.service');

class UserController {
  static async getProfile(req, res, next) {
    try {
      let targetUserId = req.user.id;
      if (req.user.role === 'ADMIN') {
        if (req.query.userId) {
          targetUserId = Number(req.query.userId);
          if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
            return ApiResponse.error(res, 'Mã khách hàng không hợp lệ', 400);
          }
        } else if (req.query.email) {
          const byEmailId = await UserRepository.findIdByEmail(String(req.query.email).trim());
          if (byEmailId) targetUserId = byEmailId;
        }
      }

      const user = await UserRepository.findProfileById(targetUserId);
      if (!user) {
        return ApiResponse.error(res, 'Không tìm thấy thông tin tài khoản', 404);
      }
      return ApiResponse.success(res, user, 'Lấy thông tin tài khoản thành công');
    } catch (err) {
      next(err);
    }
  }

  static async updateProfile(req, res, next) {
    try {
      const { fullName, phone, address } = req.body;
      await UserRepository.updateOwnProfile(req.user.id, {
        fullName: fullName.trim(),
        phone: phone ? phone.trim() : '',
        address: address ? address.trim() : ''
      });
      return ApiResponse.success(res, null, 'Đã cập nhật thông tin tài khoản thành công!');
    } catch (err) {
      next(err);
    }
  }

  static async getShippingInfo(req, res, next) {
    try {
      const u = await UserRepository.findShippingInfo(req.user.id);
      if (!u) {
        return ApiResponse.error(res, 'Không tìm thấy thông tin giao hàng.', 404);
      }
      return ApiResponse.success(res, {
        fullName: u.full_name,
        phone: u.phone || '',
        address: u.address || ''
      });
    } catch (err) {
      next(err);
    }
  }

  static async getAllUsers(req, res, next) {
    try {
      const exportAll = req.query.all === '1';
      const page = exportAll ? undefined : Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = exportAll ? undefined : Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const { items, total, pagination } = await UserRepository.findAll({
        search: req.query.search ? String(req.query.search).trim() : '',
        tier: req.query.tier ? String(req.query.tier).trim() : '',
        // Customer management is intentionally scoped to CUSTOMER accounts.
        // Admin accounts are not exposed through this listing endpoint.
        role: 'CUSTOMER',
        status: req.query.status ? String(req.query.status).trim().toUpperCase() : '',
        page,
        limit
      });
      return ApiResponse.success(res, items, 'Lấy danh sách khách hàng thành công', 200, {
        total,
        ...(pagination ? { pagination } : {})
      });
    } catch (err) {
      next(err);
    }
  }

  static async updateUser(req, res, next) {
    try {
      const updatedUser = await UserService.updateMembership({
        targetUserId: Number(req.params.id),
        vipTier: req.body.vipTier,
        reason: req.body.reason,
        actor: req.user
      });
      return ApiResponse.success(res, updatedUser, 'Đã cập nhật hạng thành viên khách hàng thành công!');
    } catch (err) {
      next(err);
    }
  }

  static async updateAccountStatus(req, res, next) {
    try {
      const { isActive, reason } = req.body;
      const result = await UserService.setAccountStatus({
        targetUserId: Number(req.params.id),
        isActive,
        reason,
        actor: req.user
      });
      const actionText = isActive ? 'mở khóa' : 'khóa';
      const emailText = result.emailSent
        ? ` Đã gửi email thông báo tới ${result.user.email}.`
        : ` (${result.emailWarning || 'Chưa gửi được email thông báo.'})`;
      return ApiResponse.success(
        res,
        result.user,
        `Đã ${actionText} tài khoản "${result.user.full_name}" thành công!${emailText}`,
        200,
        { emailSent: result.emailSent, ...(result.emailWarning ? { emailWarning: result.emailWarning } : {}) }
      );
    } catch (err) {
      next(err);
    }
  }

  static deleteDisabled(req, res) {
    return ApiResponse.error(
      res,
      'Hệ thống không hỗ trợ xóa vĩnh viễn tài khoản nhằm bảo toàn dữ liệu đơn hàng và kiểm toán. Vui lòng sử dụng chức năng Khóa tài khoản.',
      405
    );
  }
}

module.exports = UserController;

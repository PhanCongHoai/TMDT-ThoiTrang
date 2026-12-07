const ApiResponse = require('../../utils/response');
const { VouchersService } = require('./vouchers.service');

function userId(req) { return Number(req.user.id); }

class VouchersController {
  static async getWallet(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.getWallet(userId(req), req.query), 'Lấy Ví ưu đãi thành công'); }
    catch (error) { return next(error); }
  }

  static async validateWalletVoucher(req, res, next) {
    try {
      const result = await VouchersService.validateVoucher(userId(req), Number(req.params.id), {
        items: req.body.items,
        subtotal: req.body.subtotal
      });
      return ApiResponse.success(res, result, 'Voucher hợp lệ');
    } catch (error) { return next(error); }
  }

  static async getNotifications(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.getNotifications(userId(req), req.query), 'Lấy thông báo voucher thành công'); }
    catch (error) { return next(error); }
  }

  static async markNotificationRead(req, res, next) {
    try {
      const updated = await VouchersService.markNotificationRead(userId(req), Number(req.params.id));
      if (!updated) return ApiResponse.error(res, 'Không tìm thấy thông báo hoặc thông báo không thuộc tài khoản này.', 404);
      return ApiResponse.success(res, null, 'Đã đánh dấu thông báo đã đọc');
    } catch (error) { return next(error); }
  }

  static async listFirstComeCampaigns(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.listFirstComeCampaigns(userId(req)), 'Lấy chiến dịch voucher đang mở nhận thành công'); }
    catch (error) { return next(error); }
  }

  static async claimFirstComeCampaign(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.claimFirstComeCampaign(Number(req.params.id), userId(req)), 'Đã nhận voucher thành công', 201); }
    catch (error) { return next(error); }
  }

  static async listTemplates(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.listTemplates({ includeInactive: req.query.all === '1', page: req.query.page, limit: req.query.limit }), 'Lấy danh sách mẫu voucher thành công'); }
    catch (error) { return next(error); }
  }

  static async createTemplate(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.createTemplate(req.body, req.user), 'Đã tạo mẫu voucher thành công', 201); }
    catch (error) { return next(error); }
  }

  static async updateTemplateStatus(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.updateTemplateStatus(req.params.id, req.body.status), 'Đã cập nhật trạng thái mẫu voucher'); }
    catch (error) { return next(error); }
  }

  static async listCustomers(req, res, next) {
    try {
      return ApiResponse.success(res, await VouchersService.listCustomers({
        filters: {
          search: req.query.search,
          memberTier: req.query.memberTier,
          minTotalSpent: req.query.minTotalSpent,
          minOrderCount: req.query.minOrderCount,
          registeredFrom: req.query.registeredFrom,
          registeredTo: req.query.registeredTo,
          segment: req.query.segment,
          segments: req.query.segments ? String(req.query.segments).split(',') : [],
          filterLogic: req.query.filterLogic,
          status: req.query.status
        },
        page: req.query.page,
        limit: req.query.limit,
        includeInactive: true
      }), 'Lấy danh sách khách hàng voucher thành công');
    } catch (error) { return next(error); }
  }

  static async preview(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.preview(req.body), 'Đã tạo bản xem trước phát voucher'); }
    catch (error) { return next(error); }
  }

  static async issueManual(req, res, next) {
    try {
      const idempotencyKey = req.get('Idempotency-Key') || req.body.idempotencyKey;
      return ApiResponse.success(res, await VouchersService.issueManual({ ...req.body, idempotencyKey }, req.user), 'Đã hoàn tất phát voucher thủ công', 201);
    } catch (error) { return next(error); }
  }

  static async createCampaign(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.createCampaign(req.body, req.user), 'Đã tạo chiến dịch voucher', 201); }
    catch (error) { return next(error); }
  }

  static async updateCampaign(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.updateCampaign(req.params.id, req.body), 'Đã cập nhật chiến dịch voucher'); }
    catch (error) { return next(error); }
  }

  static async deleteCampaign(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.deleteCampaign(req.params.id), 'Đã xóa chiến dịch voucher'); }
    catch (error) { return next(error); }
  }

  static async listCampaigns(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.listCampaigns(req.query), 'Lấy danh sách chiến dịch thành công'); }
    catch (error) { return next(error); }
  }

  static async getCampaign(req, res, next) {
    try {
      const campaign = await VouchersService.findCampaign(req.params.id);
      if (!campaign) return ApiResponse.error(res, 'Không tìm thấy chiến dịch.', 404);
      return ApiResponse.success(res, campaign, 'Lấy chi tiết chiến dịch thành công');
    } catch (error) { return next(error); }
  }

  static async updateCampaignStatus(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.updateCampaignStatus(req.params.id, req.body.status), 'Đã cập nhật trạng thái chiến dịch'); }
    catch (error) { return next(error); }
  }

  static async executeCampaign(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.executeCampaign(req.params.id, req.user), 'Đã thực thi chiến dịch voucher'); }
    catch (error) { return next(error); }
  }

  static async getBatch(req, res, next) {
    try {
      const batch = await VouchersService.getBatch(req.params.id);
      if (!batch) return ApiResponse.error(res, 'Không tìm thấy lô phát voucher.', 404);
      return ApiResponse.success(res, batch, 'Lấy chi tiết lô phát thành công');
    } catch (error) { return next(error); }
  }

  static async getHistory(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.getHistory(req.query), 'Lấy lịch sử phát voucher thành công'); }
    catch (error) { return next(error); }
  }

  static async getStats(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.getStats(), 'Lấy thống kê voucher thành công'); }
    catch (error) { return next(error); }
  }

  static async revoke(req, res, next) {
    try { return ApiResponse.success(res, await VouchersService.revoke(req.params.id, req.user, req.body.reason), 'Đã thu hồi voucher'); }
    catch (error) { return next(error); }
  }
}

module.exports = VouchersController;

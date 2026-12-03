const ApiResponse = require('../../utils/response');
const GhnClient = require('./ghn.client');

class ShippingController {
  static async provinces(req, res, next) {
    try { return ApiResponse.success(res, await GhnClient.listProvinces(), 'Lấy danh sách tỉnh GHN thành công.'); }
    catch (error) { return next(error); }
  }

  static async districts(req, res, next) {
    try { return ApiResponse.success(res, await GhnClient.listDistricts(req.query.provinceId), 'Lấy danh sách quận/huyện GHN thành công.'); }
    catch (error) { return next(error); }
  }

  static async wards(req, res, next) {
    try { return ApiResponse.success(res, await GhnClient.listWards(req.query.districtId), 'Lấy danh sách phường/xã GHN thành công.'); }
    catch (error) { return next(error); }
  }

  static async quote(req, res, next) {
    try {
      const { toDistrictId, toWardCode, items, codAmount } = req.body || {};
      const itemCount = Array.isArray(items)
        ? items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity ?? item.qty) || 0), 0)
        : Number(req.body?.itemCount || 1);
      const fee = await GhnClient.calculateFee({ toDistrictId, toWardCode, itemCount, codAmount });
      return ApiResponse.success(res, { shippingFee: fee.total, provider: 'GHN', detail: fee }, 'Tính phí vận chuyển GHN thành công.');
    } catch (error) { return next(error); }
  }
}

module.exports = ShippingController;

const ApiResponse = require('../../utils/response');
const CouponsRepository = require('./coupons.repository');

/**
 * CouponsController - Xác thực và tính mức giảm cho mã ưu đãi.
 */
class CouponsController {
  static async applyCoupon(req, res, next) {
    try {
      const { code, orderAmount } = req.body;
      const amount = Number(orderAmount) || 0;
      const couponCode = (code || '').trim().toUpperCase();

      const coupon = await CouponsRepository.findActiveValidByCode(couponCode);
      if (!coupon) {
        return ApiResponse.error(res, 'Mã giảm giá không hợp lệ hoặc đã hết hạn!', 404);
      }

      if (amount < coupon.min_order_amount) {
        return ApiResponse.error(
          res,
          `Mã ${coupon.code} chỉ áp dụng cho đơn hàng từ ${Number(coupon.min_order_amount).toLocaleString('vi-VN')} ₫`,
          400
        );
      }

      const discountAmount = coupon.discount_type === 'PERCENT'
        ? Math.min((amount * Number(coupon.discount_value)) / 100, Number(coupon.max_discount_amount || 999999999))
        : Number(coupon.discount_value);

      return ApiResponse.success(res, {
        code: coupon.code,
        discountAmount,
        finalAmount: Math.max(0, amount - discountAmount)
      }, `Áp dụng thành công mã ưu đãi ${coupon.code}!`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = CouponsController;

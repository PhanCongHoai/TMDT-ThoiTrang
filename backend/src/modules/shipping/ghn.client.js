const { GHN } = require('../../config/env');

// Chỉ dùng để lấy báo giá GHN. Không lấy thông số kiện hàng từ frontend;
// đích nhận hàng vẫn lấy đúng mã quận/huyện và phường/xã của khách.
const FAKE_QUOTE_PACKAGE = Object.freeze({
  weightGram: 1000,
  lengthCm: 20,
  widthCm: 20,
  heightCm: 10
});

function httpError(message, statusCode = 502) {
  return Object.assign(new Error(message), { statusCode });
}

function assertConfigured({ quote = true } = {}) {
  const missing = [];
  if (!GHN.token) missing.push('GHN_TOKEN');
  if (quote) {
    if (!GHN.shopId) missing.push('GHN_SHOP_ID');
    if (!GHN.fromDistrictId) missing.push('GHN_FROM_DISTRICT_ID');
    if (!GHN.fromWardCode) missing.push('GHN_FROM_WARD_CODE');
    if (!GHN.serviceId && !GHN.serviceTypeId) missing.push('GHN_SERVICE_ID hoặc GHN_SERVICE_TYPE_ID');
  }
  if (missing.length) {
    const error = httpError(`GHN chưa được cấu hình đầy đủ: ${missing.join(', ')}.`, 503);
    error.code = 'GHN_NOT_CONFIGURED';
    throw error;
  }
}

async function request(path, options = {}, config = {}) {
  assertConfigured(config);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${GHN.baseUrl}${path}`, {
      ...options,
      headers: {
        Token: GHN.token,
        ...(GHN.shopId ? { ShopId: String(GHN.shopId) } : {}),
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      signal: controller.signal
    });
    let payload = null;
    try { payload = await response.json(); } catch (_) { /* handled below */ }
    if (!response.ok || !payload || Number(payload.code) !== 200) {
      const detail = payload?.message || payload?.code_message || `HTTP ${response.status}`;
      throw httpError(`GHN không phản hồi hợp lệ: ${detail}`, 502);
    }
    return payload.data;
  } catch (error) {
    if (error.name === 'AbortError') throw httpError('GHN phản hồi quá thời gian. Vui lòng thử lại.', 504);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function listProvinces() {
  const rows = await request('/master-data/province', { method: 'POST', body: '{}' }, { quote: false });
  return (rows || []).map(row => ({ id: row.ProvinceID, name: row.ProvinceName }));
}

async function listDistricts(provinceId) {
  const id = Number(provinceId);
  if (!Number.isInteger(id) || id < 1) throw httpError('Mã tỉnh GHN không hợp lệ.', 400);
  const rows = await request('/master-data/district', { method: 'POST', body: JSON.stringify({ province_id: id }) }, { quote: false });
  return (rows || []).map(row => ({ id: row.DistrictID, name: row.DistrictName }));
}

async function listWards(districtId) {
  const id = Number(districtId);
  if (!Number.isInteger(id) || id < 1) throw httpError('Mã quận/huyện GHN không hợp lệ.', 400);
  const rows = await request('/master-data/ward', { method: 'POST', body: JSON.stringify({ district_id: id }) }, { quote: false });
  return (rows || []).map(row => ({ code: row.WardCode, name: row.WardName }));
}

async function calculateFee({ toDistrictId, toWardCode, itemCount = 1, codAmount = 0 }) {
  const districtId = Number(toDistrictId);
  const wardCode = String(toWardCode || '').trim();
  if (!Number.isInteger(districtId) || districtId < 1 || !wardCode) {
    throw httpError('Thiếu mã quận/huyện hoặc phường/xã GHN của địa chỉ nhận hàng.', 400);
  }
  const quantity = Math.min(100, Math.max(1, Number(itemCount) || 1));
  const body = {
    service_id: GHN.serviceId || undefined,
    service_type_id: GHN.serviceId ? undefined : GHN.serviceTypeId,
    from_district_id: GHN.fromDistrictId,
    from_ward_code: GHN.fromWardCode,
    to_district_id: districtId,
    to_ward_code: wardCode,
    weight: FAKE_QUOTE_PACKAGE.weightGram * quantity,
    length: FAKE_QUOTE_PACKAGE.lengthCm,
    width: FAKE_QUOTE_PACKAGE.widthCm,
    height: FAKE_QUOTE_PACKAGE.heightCm * quantity,
    insurance_value: 0,
    coupon: null,
    cod_failed_amount: 0,
    cod_amount: Math.max(0, Number(codAmount) || 0)
  };
  const data = await request('/v2/shipping-order/fee', { method: 'POST', body: JSON.stringify(body) }, { quote: true });
  const total = Number(data?.total);
  if (!Number.isFinite(total) || total < 0) throw httpError('GHN trả về phí vận chuyển không hợp lệ.', 502);
  return {
    total,
    serviceFee: Number(data?.service_fee || total),
    insuranceFee: Number(data?.insurance_fee || 0),
    pickStationFee: Number(data?.pick_station_fee || 0),
    couponValue: Number(data?.coupon_value || 0)
  };
}

module.exports = { GHN, assertConfigured, listProvinces, listDistricts, listWards, calculateFee };

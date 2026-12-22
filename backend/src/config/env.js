require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const appTimeZone = process.env.APP_TIME_ZONE || 'Asia/Ho_Chi_Minh';
process.env.TZ = appTimeZone;
const isProduction = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
const demoTrackingAlwaysOn = String(process.env.DEMO_TRACKING_ALWAYS_ON ?? (!isProduction)).toLowerCase() === 'true';
const sepayVaEnabled = String(process.env.SEPAY_VA_ENABLED || '').toLowerCase() === 'true';
const sepayBankCode = process.env.SEPAY_BANK_CODE || 'MBBank';
const ghnToken = process.env.GHN_TOKEN || process.env.GHN_API_TOKEN || '';
const ghnShopId = Number(process.env.GHN_SHOP_ID || 0);
const ghnRequired = String(process.env.GHN_REQUIRED || '').toLowerCase() === 'true'
  || String(process.env.NODE_ENV || '').toLowerCase() === 'production';

module.exports = {
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  DEMO_TRACKING_ALWAYS_ON: demoTrackingAlwaysOn,
  TIME_ZONE: appTimeZone,
  JWT_SECRET: process.env.JWT_SECRET || 'auralie_super_secret_jwt_key_enterprise_2026',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  DB: {
    user: process.env.DB_USER || 'auralie_user',
    password: process.env.DB_PASSWORD || 'AuraliePassword2026@',
    server: process.env.DB_SERVER || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 1433,
    database: process.env.DB_NAME || 'AURALIE_FashionDB'
  },
  SEPAY: {
    bankCode: sepayBankCode,
    bankShortName: process.env.SEPAY_BANK_SHORTNAME || (sepayBankCode === 'MBBank' ? 'MB' : sepayBankCode),
    bankName: process.env.SEPAY_BANK_NAME || sepayBankCode,
    accountNumber: process.env.SEPAY_ACCOUNT_NUMBER || '0388888888',
    accountName: process.env.SEPAY_STATIC_VA_HOLDER_NAME || process.env.SEPAY_VA_HOLDER_NAME || process.env.SEPAY_ACCOUNT_NAME || 'AURALIE HAUTE COUTURE',
    qrTemplate: process.env.SEPAY_QR_TEMPLATE || 'compact',
    vaEnabled: sepayVaEnabled,
    staticVaNumber: process.env.SEPAY_STATIC_VA_NUMBER || '',
    vaQrTemplate: process.env.SEPAY_VA_QR_TEMPLATE || process.env.SEPAY_QR_TEMPLATE || 'compact',
    vaPrefix: process.env.SEPAY_VA_PREFIX || '',
    vaDurationSeconds: parseInt(process.env.SEPAY_VA_DURATION_SECONDS, 10) || 900,
    apiToken: process.env.SEPAY_API_TOKEN || '',
    bankAccountXid: process.env.SEPAY_BANK_ACCOUNT_XID || '',
    webhookSecret: process.env.SEPAY_WEBHOOK_SECRET || '',
    webhookRequireSecret: String(process.env.SEPAY_WEBHOOK_REQUIRE_SECRET || 'true').toLowerCase() !== 'false',
    apiKey: process.env.SEPAY_API_KEY || process.env.SEPAY_WEBHOOK_SECRET || '',
    orderCodePrefix: (process.env.SEPAY_ORDER_CODE_PREFIX || '').trim().toUpperCase()
  },
  GHN: {
    baseUrl: (process.env.GHN_API_URL || 'https://dev-online-gateway.ghn.vn/shiip/public-api').replace(/\/$/, ''),
    token: ghnToken,
    shopId: Number.isInteger(ghnShopId) && ghnShopId > 0 ? ghnShopId : null,
    serviceId: Number(process.env.GHN_SERVICE_ID || 0) || null,
    serviceTypeId: Number(process.env.GHN_SERVICE_TYPE_ID || 0) || null,
    fromDistrictId: Number(process.env.GHN_FROM_DISTRICT_ID || 0) || null,
    fromWardCode: process.env.GHN_FROM_WARD_CODE || '',
    defaultWeightGram: Number(process.env.GHN_DEFAULT_WEIGHT_GRAM || 1000) || 1000,
    defaultLengthCm: Number(process.env.GHN_DEFAULT_LENGTH_CM || 20) || 20,
    defaultWidthCm: Number(process.env.GHN_DEFAULT_WIDTH_CM || 20) || 20,
    defaultHeightCm: Number(process.env.GHN_DEFAULT_HEIGHT_CM || 10) || 10,
    required: ghnRequired
  }
};


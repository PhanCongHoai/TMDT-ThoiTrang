const { OAuth2Client } = require('google-auth-library');
const AuthService = require('./auth.service');
const ApiResponse = require('../../utils/response');

let cachedClient = { id: null, instance: null };

function getGoogleClientId() {
  return (process.env.GOOGLE_CLIENT_ID || '').trim();
}

function getOAuthClient(clientId) {
  if (!cachedClient.instance || cachedClient.id !== clientId) {
    cachedClient = { id: clientId, instance: new OAuth2Client(clientId) };
  }
  return cachedClient.instance;
}

/**
 * Xác thực Google ID Token thông qua Google Identity Services public keys.
 */
async function verifyGoogleIdToken(credential, clientId) {
  const client = getOAuthClient(clientId);
  const ticket = await client.verifyIdToken({
    idToken: credential,
    audience: clientId
  });
  return ticket.getPayload();
}

function getGoogleConfig(req, res) {
  const clientId = getGoogleClientId();
  return ApiResponse.success(res, {
    enabled: Boolean(clientId),
    clientId: clientId || null
  }, 'Lấy cấu hình đăng nhập Google');
}

function createGoogleLoginHandler(verifyFn = verifyGoogleIdToken) {
  return async function googleLogin(req, res, next) {
    try {
      const clientId = getGoogleClientId();
      if (!clientId) {
        return ApiResponse.error(res, 'Dịch vụ đăng nhập Google chưa được cấu hình trên máy chủ.', 503);
      }

      const { credential } = req.body || {};
      if (typeof credential !== 'string' || !credential.trim() || credential.length > 4096) {
        return ApiResponse.error(res, 'Mã xác thực Google không hợp lệ.', 400);
      }

      let payload;
      try {
        payload = await verifyFn(credential.trim(), clientId);
      } catch {
        return ApiResponse.error(res, 'Phiên xác thực Google không hợp lệ hoặc đã hết hạn.', 401);
      }

      if (!payload || payload.aud !== clientId || !payload.email) {
        return ApiResponse.error(res, 'Thông tin xác thực Google không khớp ứng dụng.', 401);
      }
      if (payload.email_verified !== true) {
        return ApiResponse.error(res, 'Tài khoản Gmail này chưa xác minh địa chỉ email.', 403);
      }

      const result = await AuthService.loginOrRegisterWithGoogle({
        email: payload.email,
        fullName: payload.name
      });

      const welcome = result.isNewUser
        ? `Chào mừng ${result.user.fullName} đến với AURALIÈ Haute Couture!`
        : `Đăng nhập thành công! Chào mừng ${result.user.fullName}.`;

      return ApiResponse.success(res, result.user, welcome, 200, {
        token: result.token,
        isNewUser: result.isNewUser
      });
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  getGoogleConfig,
  googleLogin: createGoogleLoginHandler(),
  createGoogleLoginHandler
};

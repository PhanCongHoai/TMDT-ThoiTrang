const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');
const ApiResponse = require('../utils/response');
const { query } = require('../config/db');
const { passwordFingerprint } = require('../modules/auth/password-reset');

async function activeUser(decoded) {
  const result = await query(
    'SELECT u.password_hash, COALESCE(u.is_active, 1) AS is_active, r.role_name FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = @id',
    { id: Number(decoded.id) }
  );
  const row = result.recordset[0];
  if (!row || !row.is_active) return null;
  if (decoded.pwv && decoded.pwv !== passwordFingerprint(row.password_hash)) return null;
  return { ...decoded, role: row.role_name || 'CUSTOMER' };
}

/**
 * Middleware: Yêu cầu Bearer JWT hợp lệ
 */
async function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return ApiResponse.error(res, 'Yêu cầu xác thực. Vui lòng đăng nhập.', 401);
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try { decoded = jwt.verify(token, JWT_SECRET); }
  catch (err) {
    return ApiResponse.error(res, 'Token không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.', 401);
  }
  try {
    req.user = await activeUser(decoded);
    if (!req.user) return ApiResponse.error(res, 'Tài khoản không còn hoạt động.', 401);
    return next();
  } catch (error) { return next(error); }
}

/**
 * Middleware: Chỉ cho phép tài khoản có quyền ADMIN
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'ADMIN') {
    return ApiResponse.error(res, 'Bạn không có quyền truy cập tính năng này.', 403);
  }
  next();
}

/**
 * Middleware: Tùy chọn token (nếu có thì giải mã, không bắt buộc)
 */
async function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    let decoded;
    try { decoded = jwt.verify(token, JWT_SECRET); }
    catch { return next(); }
    try { req.user = await activeUser(decoded); }
    catch (error) { return next(error); }
  }
  next();
}

module.exports = { verifyToken, requireAdmin, optionalAuth };


const { createHmac, randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { query } = require('../../config/db');
const { JWT_SECRET } = require('../../config/env');
const ApiResponse = require('../../utils/response');
const logger = require('../../utils/logger');

const purpose = 'password-reset';
const EMAIL_COOLDOWN_MS = 60 * 1000;
const emailCooldowns = new Map();
const invalidLink = 'Liên kết đặt lại mật khẩu không hợp lệ, đã hết hạn hoặc đã được sử dụng.';
const requestMessage = 'Nếu email thuộc một tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu.';

function signingKey(passwordHash) {
  return createHmac('sha256', JWT_SECRET).update(`${purpose}:${passwordHash}`).digest();
}

function passwordFingerprint(passwordHash) {
  if (!passwordHash) return '';
  return createHmac('sha256', JWT_SECRET).update(`session:${passwordHash}`).digest('hex').slice(0, 16);
}

function escapeHtml(text) {
  return String(text || '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function isEmailCoolingDown(email) {
  const now = Date.now();
  if (emailCooldowns.size > 500) {
    for (const [k, exp] of emailCooldowns) {
      if (exp <= now) emailCooldowns.delete(k);
    }
  }
  const until = emailCooldowns.get(email);
  return Boolean(until && until > now);
}

function buildResetEmail({ resetUrl, userName }) {
  const safeName = escapeHtml(userName || 'Quý khách');
  const safeUrl = escapeHtml(resetUrl);
  return {
    subject: 'AURALIÈ Haute Couture – Đặt lại mật khẩu tài khoản',
    text:
      `Kính gửi ${userName || 'Quý khách'},\n\n` +
      `Hệ thống AURALIÈ đã nhận yêu cầu đặt lại mật khẩu cho tài khoản của Quý khách.\n` +
      `Vui lòng mở liên kết sau để thiết lập mật khẩu mới (hiệu lực 30 phút, chỉ dùng 1 lần):\n${resetUrl}\n\n` +
      `Nếu Quý khách không thực hiện yêu cầu này, vui lòng bỏ qua email này.\n\nTrân trọng,\nAURALIÈ Haute Couture`,
    html: `<!DOCTYPE html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#f3f1ed;font-family:'Segoe UI',Arial,sans-serif;color:#1a1a1a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2ddd4;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#121212;padding:28px 32px;text-align:center;">
        <div style="font-size:24px;letter-spacing:5px;color:#ffffff;font-weight:700;">AURALIÈ</div>
        <div style="font-size:11px;letter-spacing:3px;color:#c9a24d;margin-top:4px;">HAUTE COUTURE</div>
      </td>
    </tr>
    <tr>
      <td style="padding:32px;">
        <p style="margin:0 0 14px;font-size:15px;">Kính gửi <strong>${safeName}</strong>,</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#444;">
          Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản thành viên AURALIÈ của Quý khách. Nhấn nút bên dưới để tạo mật khẩu mới:
        </p>
        <div style="text-align:center;margin:28px 0;">
          <a href="${safeUrl}" style="display:inline-block;background:#c9a24d;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;letter-spacing:1px;padding:14px 28px;border-radius:6px;">
            ĐẶT LẠI MẬT KHẨU
          </a>
        </div>
        <p style="margin:0 0 12px;font-size:12.5px;color:#6e6e73;line-height:1.6;">
          Liên kết chỉ có giá trị <strong>một lần</strong> và tự động hết hạn sau <strong>30 phút</strong>. Nếu nút không hoạt động, hãy sao chép đường dẫn sau vào trình duyệt:
        </p>
        <p style="margin:0 0 20px;font-size:12px;word-break:break-all;background:#faf8f5;padding:10px 12px;border-radius:6px;border:1px solid #e2ddd4;color:#333;">
          ${safeUrl}
        </p>
        <p style="margin:0;font-size:12.5px;color:#6e6e73;line-height:1.6;">
          Nếu Quý khách không gửi yêu cầu này, vui lòng bỏ qua email. Mọi phiên đăng nhập cũ sẽ tự động đăng xuất ngay khi mật khẩu được thay đổi.
        </p>
      </td>
    </tr>
    <tr>
      <td style="background:#faf8f5;padding:16px 32px;text-align:center;font-size:11.5px;color:#888;border-top:1px solid #e2ddd4;">
        © AURALIÈ Haute Couture • Showroom Đồng Khởi, Q.1, TP.HCM
      </td>
    </tr>
  </table>
</body>
</html>`
  };
}

function mailSettings() {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, PASSWORD_RESET_URL } = process.env;
  if (!SMTP_HOST || !SMTP_FROM || !PASSWORD_RESET_URL || Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)) return null;
  let url;
  try {
    url = new URL(PASSWORD_RESET_URL);
  } catch {
    return null;
  }
  const localHosts = ['localhost', '127.0.0.1', '[::1]'];
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHosts.includes(url.hostname))) return null;
  const secure = SMTP_SECURE === 'true';
  return {
    from: SMTP_FROM,
    url,
    transport: nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || (secure ? 465 : 587)),
      secure,
      requireTLS: !secure && !localHosts.includes(SMTP_HOST),
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
      connectionTimeout: 8000,
      socketTimeout: 12000
    })
  };
}

async function requestReset(req, res, next) {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return ApiResponse.error(res, 'Vui lòng nhập địa chỉ email hợp lệ.', 400);
    }
    const mail = mailSettings();
    if (!mail) return ApiResponse.error(res, 'Dịch vụ email đặt lại mật khẩu chưa được cấu hình.', 503);

    if (!isEmailCoolingDown(email)) {
      const result = await query('SELECT id, full_name, email, password_hash FROM users WHERE email = @email', { email });
      const user = result.recordset[0];
      if (user) {
        emailCooldowns.set(email, Date.now() + EMAIL_COOLDOWN_MS);
        const token = jwt.sign({ id: user.id, purpose }, signingKey(user.password_hash), {
          algorithm: 'HS256', expiresIn: '30m', jwtid: randomUUID()
        });
        const resetUrl = new URL(mail.url.toString());
        resetUrl.hash = new URLSearchParams({ reset: token }).toString();
        const message = buildResetEmail({ resetUrl: resetUrl.toString(), userName: user.full_name });
        mail.transport.sendMail({
          from: mail.from,
          to: user.email,
          subject: message.subject,
          text: message.text,
          html: message.html
        }).catch(error => {
          logger.error(`[Password reset] Gửi email thất bại (${error.code || error.responseCode || 'SMTP'}).`);
        });
      }
    }
    return ApiResponse.success(res, null, requestMessage, 202);
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body || {};
    if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) {
      return ApiResponse.error(res, 'Mật khẩu cần ít nhất 6 ký tự và tối đa 72 byte.', 400);
    }
    if (typeof token !== 'string' || token.length > 1024) return ApiResponse.error(res, invalidLink, 400);

    const payload = jwt.decode(token);
    if (!Number.isInteger(payload?.id) || payload.id < 1 || payload.id > 2147483647 || payload.purpose !== purpose) {
      return ApiResponse.error(res, invalidLink, 400);
    }
    const { id } = payload;
    const result = await query('SELECT password_hash FROM users WHERE id = @id', { id });
    const currentHash = result.recordset[0]?.password_hash;
    if (!currentHash) return ApiResponse.error(res, invalidLink, 400);

    try {
      jwt.verify(token, signingKey(currentHash), { algorithms: ['HS256'] });
    } catch {
      return ApiResponse.error(res, invalidLink, 400);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const update = await query(`
      UPDATE users SET password_hash = @passwordHash
      WHERE id = @id AND password_hash COLLATE Latin1_General_100_BIN2 = @currentHash
    `, { id, passwordHash, currentHash });
    if (!update.rowsAffected[0]) return ApiResponse.error(res, invalidLink, 400);

    return ApiResponse.success(res, null, 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.');
  } catch (error) {
    next(error);
  }
}

module.exports = { requestReset, resetPassword, passwordFingerprint };

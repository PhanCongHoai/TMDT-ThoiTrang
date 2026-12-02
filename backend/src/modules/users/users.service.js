const UserRepository = require('./users.repository');
const { createSmtpTransport, escapeHtml } = require('../../utils/mailer');
const logger = require('../../utils/logger');

function buildAccountStatusEmail({ userName, isActive, reason }) {
  const safeName = escapeHtml(userName || 'Quý khách');
  const safeReason = escapeHtml(reason || '');
  const actionLabel = isActive ? 'ĐÃ ĐƯỢC MỞ KHÓA' : 'ĐÃ BỊ TẠM KHÓA';
  const subject = isActive
    ? 'AURALIÈ Haute Couture – Thông báo mở khóa tài khoản thành viên'
    : 'AURALIÈ Haute Couture – Thông báo tạm khóa tài khoản thành viên';

  const detailHtml = isActive
    ? `<p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#333;">
        Tài khoản thành viên AURALIÈ của Quý khách hiện đã được mở khóa và có thể đăng nhập mua sắm bình thường trở lại.
      </p>`
    : `<p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#333;">
        Tài khoản thành viên AURALIÈ của Quý khách hiện đã bị tạm khóa bởi quản trị viên hệ thống.
      </p>`;

  const reasonBlock = safeReason
    ? `<div style="background:#faf8f5;border-left:4px solid #c9a24d;padding:12px 16px;border-radius:6px;margin:18px 0;">
        <div style="font-size:12px;font-weight:700;color:#6e6e73;text-transform:uppercase;margin-bottom:4px;">Lý do từ quản trị viên</div>
        <div style="font-size:14px;color:#1a1a1a;line-height:1.55;">${safeReason}</div>
      </div>`
    : '';

  return {
    subject,
    text:
      `Kính gửi ${userName || 'Quý khách'},\n\n` +
      `Tài khoản AURALIÈ của Quý khách ${isActive ? 'đã được mở khóa' : 'đã bị tạm khóa'}.\n` +
      (reason ? `Lý do: ${reason}\n` : '') +
      `\nNếu có thắc mắc, Quý khách vui lòng liên hệ bộ phận Chăm sóc Khách hàng AURALIÈ (Atelier Đồng Khởi).\n\nTrân trọng,\nAURALIÈ Haute Couture`,
    html: `<!DOCTYPE html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#f3f1ed;font-family:'Segoe UI',Arial,sans-serif;color:#1a1a1a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2ddd4;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#121212;padding:26px 32px;text-align:center;">
        <div style="font-size:22px;letter-spacing:5px;color:#ffffff;font-weight:700;">AURALIÈ</div>
        <div style="font-size:11px;letter-spacing:3px;color:#c9a24d;margin-top:4px;">THÔNG BÁO TÀI KHOẢN • ${actionLabel}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:30px 32px;">
        <p style="margin:0 0 14px;font-size:15px;">Kính gửi <strong>${safeName}</strong>,</p>
        ${detailHtml}
        ${reasonBlock}
        <p style="margin:18px 0 0;font-size:12.5px;color:#6e6e73;line-height:1.6;">
          Nếu Quý khách cần hỗ trợ hoặc khiếu nại thông tin trên, vui lòng phản hồi email này hoặc liên hệ hotline AURALIÈ.
        </p>
      </td>
    </tr>
    <tr>
      <td style="background:#faf8f5;padding:14px 32px;text-align:center;font-size:11.5px;color:#888;border-top:1px solid #e2ddd4;">
        © AURALIÈ Haute Couture • Showroom Đồng Khởi, Q.1, TP.HCM
      </td>
    </tr>
  </table>
</body>
</html>`
  };
}

class UserService {
  static async updateMembershipAndRole({ targetUserId, vipTier, roleName, reason, actor }) {
    const existing = await UserRepository.findBasicForAdminUpdate(targetUserId);
    if (!existing) {
      throw Object.assign(new Error('Không tìm thấy tài khoản khách hàng.'), { statusCode: 404 });
    }

    if (targetUserId === Number(actor.id) && roleName === 'CUSTOMER') {
      throw Object.assign(new Error('Bạn không thể tự bỏ quyền quản trị của tài khoản đang đăng nhập.'), { statusCode: 400 });
    }

    return UserRepository.updateMembershipAndRole(targetUserId, {
      vipTier,
      roleName,
      reason: reason ? String(reason).trim().slice(0, 500) : undefined,
      previousTier: existing.current_tier,
      actorId: actor.id,
      actorName: actor.fullName || actor.email || `Admin #${actor.id}`
    });
  }

  static async setAccountStatus({ targetUserId, isActive, reason, actor }) {
    if (targetUserId === Number(actor.id)) {
      throw Object.assign(new Error('Quản trị viên không thể tự khóa tài khoản của chính mình.'), { statusCode: 400 });
    }

    const existing = await UserRepository.findBasicForAdminUpdate(targetUserId);
    if (!existing) {
      throw Object.assign(new Error('Không tìm thấy tài khoản khách hàng.'), { statusCode: 404 });
    }

    if (Boolean(existing.is_active) === Boolean(isActive)) {
      throw Object.assign(
        new Error(isActive ? 'Tài khoản này đang ở trạng thái hoạt động.' : 'Tài khoản này đã bị khóa trước đó.'),
        { statusCode: 400 }
      );
    }

    const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
    let emailSent = false;
    let emailWarning = null;

    const mail = createSmtpTransport();
    if (mail) {
      try {
        const msg = buildAccountStatusEmail({
          userName: existing.full_name,
          isActive,
          reason: cleanReason
        });
        await mail.transport.sendMail({
          from: mail.from,
          to: existing.email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html
        });
        emailSent = true;
      } catch (error) {
        logger.error(`[Account Status Email] Gửi tới ${existing.email} thất bại: ${error.message}`);
        emailWarning = 'Không gửi được email thông báo qua Gmail SMTP.';
      }
    } else {
      emailWarning = 'Chưa cấu hình SMTP nên hệ thống chưa gửi được email thông báo.';
    }

    const updatedUser = await UserRepository.setAccountStatus(targetUserId, {
      isActive,
      reason: cleanReason,
      emailSent,
      actorId: actor.id,
      actorName: actor.fullName || actor.email || `Admin #${actor.id}`
    });

    return { user: updatedUser, emailSent, emailWarning };
  }
}

module.exports = UserService;

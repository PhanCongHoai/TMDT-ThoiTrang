const nodemailer = require('nodemailer');

function escapeHtml(text) {
  return String(text || '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function createSmtpTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_FROM || Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)) return null;
  const localHosts = ['localhost', '127.0.0.1', '[::1]'];
  const secure = SMTP_SECURE === 'true';
  return {
    from: SMTP_FROM,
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

module.exports = { createSmtpTransport, escapeHtml };

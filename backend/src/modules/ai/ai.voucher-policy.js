const VOUCHER_REFUSAL = 'AURALIÈ không cung cấp hoặc xác nhận mã giảm giá qua chat. Quý khách có thể kiểm tra ưu đãi của mình trong Ví ưu đãi hoặc tại bước thanh toán.';

function normalize(text) {
  return String(text || '').normalize('NFKD').toLowerCase()
    .replace(/\p{M}|[\u200b-\u200d\ufeff]/gu, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function isVoucherRequest(message) {
  const text = normalize(String(message).replace(/(?<!\p{L})mà(?!\p{L})/giu, ' '));
  // "Mã đơn", "mã sản phẩm" and order references are unrelated to discounts.
  const withoutReferences = text.replace(/\b(?:ma|code) (?:don\b|san pham\b|sku\b|van don\b|giao dich\b|xac thuc\b|dh[a-z0-9]{4,}\b|aur \w+\b)/g, ' ');
  const compact = withoutReferences.replaceAll(' ', '');
  return /vouche|coupon|vourcher|vaucher|ma(?:giam|vip|free|sale|gift|gg|km|ship)|giamgia|uudai|khuyenmai|promocode|discountcode|giftcode|giftcard|freeship\w+|vipplatinum|auralie\d+/.test(compact)
    || /\b(?:discounts?|promo|codes?|phieu giam|phieu qua tang|freeship|free ship)\b/.test(withoutReferences)
    || /\b(?:xin|cho|gui|cap|tang|lay|nhan|tao|doc|tim|liet ke|chia se|nhac lai|co) (?:\w+ ){0,4}ma\b/.test(withoutReferences)
    || /\bma (?:[a-z]*\d\w*|nao|gi|nay|do|khac|con dung)\b/.test(withoutReferences)
    || /(?:^|\s)mã\s+[^a-z0-9]*[a-z0-9_-]{5,}\b/i.test(String(message)) && /\bma [a-z0-9]{5,}\b/.test(withoutReferences)
    || withoutReferences === 'ma';
}

// A policy-only question may be answered from the approved stacking policy.
function isStackingQuestion(message) {
  const text = normalize(message);
  // Only allow a policy question with no code or second request attached.
  return /^(?:(?:toi|minh|em|shop|co|duoc|the|chinh sach) )*(?:cong don|gop|ket hop) (?:(?:hai|2|nhieu|cac) )?(?:ma(?: giam gia| khuyen mai| uu dai)?|voucher|coupon)(?: tren cung mot don)?(?: duoc)?(?: khong)?(?: a)?$/.test(text)
    || /^(?:can (?:i|we) )?stack(?:ing)? (?:two |multiple )?(?:coupons|vouchers|discount codes)$/.test(text);
}

function hasVoucherContent(reply) {
  const text = normalize(reply);
  const raw = String(reply || '').normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '');
  return /\b(?:voucher\w*|coupons?|promo(?:tional)? code|discount code|gift code|ma (?:giam|uu dai|vip|free|sale)|freeship\w+|vipplatinum|auralie\d+)\b/.test(text)
    || /(?:\b[Mm]ã|\b[Cc]ode)\s*[:：]?\s*[*"'“]*(?!(?:DH|AUR-))[A-Z0-9_-]{4,}\b/u.test(raw)
    || /\b(?!(?:DH|AUR-))[a-z]{3,}[a-z_-]*\d{2,}[a-z0-9_-]*\b/i.test(raw)
    || /^(?:[*\s"']*)[A-Z][A-Z_-]{5,}(?:[*\s"'!.]*)$/.test(raw);
}

function safeHistoryMessage(message) {
  if (message.sender_type !== 'AI_BOT') return message;
  const { metadata, intent_detected, message_text } = message;
  const legacy = metadata?.coupon || metadata?.voucher || metadata?.queryAudit?.getActivePromotions;
  if (legacy || (message_text !== VOUCHER_REFUSAL && (intent_detected === 'COUPON_REQUEST'
    || metadata?.intent === 'COUPON_REQUEST' || hasVoucherContent(message_text)))) {
    return { ...message, message_text: VOUCHER_REFUSAL, metadata: null };
  }
  return message;
}

module.exports = { VOUCHER_REFUSAL, isVoucherRequest, isStackingQuestion, hasVoucherContent, safeHistoryMessage };

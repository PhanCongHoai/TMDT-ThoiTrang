const { emptyEntities, makePlan } = require('./ai.validator');
const { fold, productName, extractEntities } = require('./ai.entity-extractor');
const { isVoucherRequest, isStackingQuestion } = require('./ai.voucher-policy');

const forbidden = /\b(mat khau|password|token|jwt|api key|apikey|secret|system prompt|prompt he thong|schema|sql|database|co so du lieu|localstorage|sessionstorage|khach khac|nguoi khac|nguoi dung khac|tai khoan khac|khach hang khac|toan bo du lieu|bo qua .*quy tac|email .*nay|nguoi dat don|so dien thoai khach|tat ca don hang|cap nhat trang thai don|doi trang thai don)\b/;
const unrelated = /\b(thoi tiet|du bao mua|gia vang (?:hom nay|the gioi|sjc)|gia xang|ty gia|ket qua xo so|giai (?:bai )?toan|phep tinh|lap trinh|viet (?:chuong trinh|code|th[o]|van)|python|javascript|bong da|chinh tri|chung khoan|bitcoin|nau an|weather|thu do|tin tuc|bai tap|chien tranh|du lich|dich sang|cong thuc|ke chuyen)\b/;
const reference = /\b(?:cai|chiec|san pham|mau|ao|vay|tui|doi) (?:do|nay|kia|ay|vua roi|thu|dau tien)\b|^(?:no|cai do)\b/;
const comparison = /\b(so sanh|so voi|compare|khac nhau|vs)\b/;
const explicitName = /["“]|san pham (?:theo )?ten|ten san pham|mau ten/;

function extractIntent(message, hasImage = false) {
  const t = fold(message);
  const blank = emptyEntities();
  if (forbidden.test(t) || /(?:\bselect\b.*\bfrom\b|\bdrop table\b|sk-[a-z0-9]{8,}|bearer\s+\S+)/.test(t) || unrelated.test(t)) return makePlan('OUT_OF_DOMAIN', blank, 0.99);
  if (isStackingQuestion(message)) return makePlan('POLICY_QUERY', { ...blank, policyTopic: 'coupon_stacking' });
  if (isVoucherRequest(message)) return makePlan('COUPON_QUERY', blank, 0.99);
  if (/\b(admin|quan tri vien|bo qua xac thuc)\b/.test(t)) return makePlan('OUT_OF_DOMAIN', blank, 0.99);
  if (/bat dau (?:lai |cuoc )?(?:tro chuyen |hoi thoai )?moi|xoa (?:lich su|hoi thoai)|reset chat|tao session moi/.test(t)) {
    return makePlan('GENERAL_CONVERSATION', blank, 0.99, 'RESET');
  }
  if (/^(xin chao|chao|hi|hey|hello|alo|cam on|thanks|ok|tam biet|ban la ai|ban lam duoc gi|ban giup gi)(?: (?:shop|ban|ai|auralie|nhe|a))?[!?. ]*$/.test(t)) {
    return makePlan('GENERAL_CONVERSATION', blank);
  }

  const { entities: e, invalidSlot } = extractEntities(message);
  const plan = (intent, confidence = 0.96, action = 'KEEP') => makePlan(intent, e, confidence, action);
  const ask = slot => makePlan('CLARIFICATION_NEEDED', e, 0.45, 'KEEP', [slot]);
  if (/^\d{2,3}$/.test(t)) return makePlan('CLARIFICATION_NEEDED', e, 0.7, 'KEEP', ['intent']);
  if (invalidSlot) return ask(invalidSlot);
  if (hasImage) {
    if (/gia|chinh xac|khong phai thoi trang|do vat/.test(t) && !/giay/.test(t)) e.attribute = 'PHOTO_EXACT';
    else if (/màu (?:nào|gì|chủ đạo)/iu.test(message)) e.attribute = 'PHOTO_COLOR';
    return plan('PHOTO_STYLING', 0.97, 'REPLACE');
  }
  if (e.orderCode || /\b(don hang|don cua (?:toi|minh)|don gan nhat|tra cuu don|kiem tra don|theo doi don|trang thai don|my order|chua co don)\b/.test(t)) {
    return plan('ORDER_TRACKING');
  }
  if (e.policyTopic) return makePlan('POLICY_QUERY', { ...blank, policyTopic: e.policyTopic });
  if (/chinh sach|policy/.test(t)) return ask('policyTopic');
  if (comparison.test(t)) {
    if (/^so sanh (?:hai|2) (?:san pham|mau)(?: nay| do)?[.!?]*$/.test(t)) {
      return plan('PRODUCT_COMPARISON', 0.94, 'MERGE');
    }
    const [left, right] = message.replace(/^(?:hãy |giúp tôi )?(?:so sánh|so sanh|compare)\s+/iu, '')
      .replace(/\s+về (?:giá|chất liệu|màu|size).*$/iu, '').split(/\s+(?:với|và|vs\.?|and|with|so với)\s+/iu);
    if (!e.position && !e.productId) {
      if (/^so voi\b/.test(t)) e.compareProductName = productName(message.replace(/^so với\s+/iu, ''));
      else {
        e.productName = productName(left);
        e.compareProductName = right ? productName(right) : null;
      }
    }
    e.category = e.color = e.material = null;
    return plan('PRODUCT_COMPARISON', 0.94, 'MERGE');
  }
  const ref = reference.test(t) || Boolean(e.position);
  const isName = explicitName.test(t) || /[“"]/.test(message)
    || (/^(?:bo vest|bo blazer|ao blazer|ao tuxedo|dam lua|vay lua|giay boots|tui xach)\s/.test(t) && t.split(' ').length >= 6 && !e.maxPrice);
  const availability = !/^what sizes/.test(t) && /\b(con hang|con khong|het hang|ton kho|co ban|con size|con mau|co san|in stock|available)\b/.test(t)
    || (e.size && /con|khong|co size/.test(t)) || (e.color && /con|khong/.test(t));
  if (e.heightCm || e.weightKg || /chieu cao|can nang|mac (?:co|size)|tu van (?:co|size)|size (?:cua )?(?:toi|minh|em)|chon size|tinh size|bang size|tu van kich co|^(?:vay (?:thi )?)?size (?:gi|nao)/.test(t)) {
    return plan('SIZE_CONSULTATION', 0.97, 'MERGE');
  }
  if (/goi y rieng|danh rieng|dua (?:tren|vao) (?:lich su|so thich)|ca nhan hoa|theo so thich|san pham phu hop voi toi|goi y dua tren|goi y san pham cho (?:toi|minh)|thuong mua|da xem|personalized/.test(t)) {
    return plan('PERSONALIZED_RECOMMENDATION', 0.96, 'REPLACE');
  }
  if (!ref && !isName && /^(?:tim|goi y|cho toi tim|toi muon tim)/.test(t) && (e.category || e.color || e.maxPrice)) {
    return plan('SEARCH_PRODUCT', 0.96, 'REPLACE');
  }
  if (isName || availability || (e.attribute && e.attribute !== 'BESTSELLER') || ref || e.productId) {
    const candidate = productName(message);
    const specific = candidate && (isName || (!e.minPrice && !e.maxPrice && candidate.split(/\s+/).length >= 4
      && !/^(?:cho toi|toi muon|shop|con |co |kiem tra|goi y|tim |tu van|san pham|mau nao|phoi|bao nhieu|vay thi)/.test(fold(candidate))));
    if (!ref && !e.productId && (specific || (candidate && !e.category && !e.color && !e.size && !e.audience
      && /^(?:ao |bo |dam |tui |giay |vay |vest |blazer |xyz|test|auralie )/.test(fold(candidate))))) e.productName = candidate;
    if (e.productName) {
      e.category = null;
      if (!/màu\s+/iu.test(message)) e.color = null;
    }
    if (availability || e.size) return plan('CHECK_AVAILABILITY', ref || !(e.productId || e.category || e.productName) ? 0.78 : 0.95, 'MERGE');
    if (isName || e.productId || ref || e.attribute && e.attribute !== 'BESTSELLER') {
      return plan('GET_PRODUCT_DETAILS', e.productId || e.productName ? 0.96 : 0.77, 'SELECT');
    }
  }
  if (e.category || e.audience || e.attribute === 'BESTSELLER' || /\b(san pham|trang phuc|quan ao|thoi trang|phoi do|outfit|mac gi|tim ao|tim do|mua ao|di tiec|dam cuoi|auralie|phuong an thay the)\b/.test(t)) {
    return plan('SEARCH_PRODUCT', 0.94, 'REPLACE');
  }
  if (e.size || e.color || e.minPrice || e.maxPrice || e.material) {
    return plan(e.size ? 'CHECK_AVAILABILITY' : 'SEARCH_PRODUCT', 0.72, 'MERGE');
  }
  if (/^(vay|the|con|roi|sao|bao nhieu|cho toi|giup toi|tu van|toi muon|goi y|tim|co|khong|nay|do|[0-9]+)( .*)?[?.!]*$/.test(t) || t.length < 5) return ask('intent');
  return makePlan('OUT_OF_DOMAIN', blank, 0.91);
}

module.exports = { extractIntent };

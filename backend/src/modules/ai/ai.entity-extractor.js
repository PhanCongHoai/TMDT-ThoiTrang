const { emptyEntities, fields, isId } = require('./ai.validator');

function fold(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
}

const categories = [
  ['tui-xach', /\b(tui|clutch|tote|baguette|handbag|bag|vi cam tay)\b/],
  ['giay-phu-kien', /\b(giay|boots?|loafer|sandal|giay cao got|khan|that lung|phu kien|shoes?)\b/],
  ['ao-khoac', /\b(ao khoac|ao len|mang to|overcoat|coat|jacket)\b/],
  ['quan-tay-au', /\b(quan tay|quan au|quan nam|quan cong so|pants|trousers)\b/],
  ['vest-blazer', /\b(vest|blazer|au phuc|suit|tuxedo)\b/],
  ['vay-dam', /\b(vay|dam(?! cuoi)|dress|gown)\b/]
];
const colors = { black:'đen', white:'trắng', red:'đỏ', blue:'xanh', brown:'nâu', pink:'hồng', grey:'xám', beige:'be' };
const policyTopics = [
  ['unavailable', /(?:khong tai|loi tai|khong (?:mo|truy cap) duoc).*(?:chinh sach|policy)|chinh sach.*(?:khong tai|bi loi)/],
  ['shipping_international', /giao quoc te|ship quoc te|international shipping|nuoc ngoai/],
  ['refund', /hoan tien|hoan lai tien|refund|huy don/],
  ['return', /doi tra|tra hang|doi hang|doi size|doi.*30 ngay|tra lai|return policy/],
  ['warranty', /bao hanh|chinh sua/],
  ['payment', /thanh toan|sepay|\bcod\b|payment/],
  ['privacy', /bao mat|rieng tu|privacy/],
  ['unboxing', /mo hop|kiem tra hang|unboxing/],
  ['shipping', /van chuyen|giao hang|phi ship|phi giao|shipping|bao lau.*giao/]
];

function amount(raw, unit) {
  const scale = { ty: 1e9, trieu: 1e6, tr: 1e6, m: 1e6, million: 1e6, k: 1000, nghin: 1000, ngan: 1000 };
  const value = Number(raw.replace(',', '.')) * (scale[unit] || 1);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function prices(text, e) {
  const t = text.replace(/\b\d{1,3}(?:[.,]\d{3})+\b/g, x => x.replace(/[.,]/g, ''));
  const price = '(-?\\d+(?:[.,]\\d+)?)\\s*(ty|trieu|tr|million|nghin|ngan|k|m)?';
  const range = t.match(new RegExp('(?:tu|from)\\s*' + price + '\\s*(?:den|to|-)\\s*' + price));
  const single = t.match(new RegExp('(?:duoi|under|below|tam|khoang|khong qua|toi da|ngan sach|budget|tren|toi thieu|tu)\\s*(?:la\\s*)?' + price));
  if (range) {
    e.minPrice = amount(range[1], range[2] || range[4]);
    e.maxPrice = amount(range[3], range[4] || range[2]);
  } else if (single) {
    const key = /^(tren|toi thieu|tu)/.test(single[0]) ? 'minPrice' : 'maxPrice';
    e[key] = amount(single[1], single[2]);
  }
  if (e.minPrice === 0 || e.maxPrice === 0 || (e.maxPrice && e.minPrice > e.maxPrice)) {
    e.minPrice = e.maxPrice = null;
    return 'price';
  }
  return null;
}

function cleanName(raw) {
  const name = raw.replace(/["“”'?!.,:;<>%_]/g, ' ').replace(/\s+/g, ' ').trim();
  return name.length >= 2 && name.length <= 120 ? name : null;
}

function productName(raw) {
  const quoted = raw.match(/["“]([^"”]+)["”]/u);
  if (quoted) return cleanName(quoted[1]);
  const value = raw
    .replace(/^(?:what sizes? (?:are )?available for|chất liệu và phom của|màu của|kích cỡ của|mẫu sản phẩm)\s+/iu, '')
    .replace(/\s+(?:màu\s+\S+|size\s+[a-z0-9]+|có giống lần trước|là gì)(?:\s|[?!.]|$).*$/iu, '')
    .replace(/^(?:(?:xin|hãy|tôi muốn|cho tôi|cho mình|giúp tôi|tìm|xem|kiểm tra|tra cứu|shop|có bán|sản phẩm|theo tên|tên|chi tiết|thông tin|giá|màu sắc|size|chất liệu|phom|sku|mã sản phẩm|của|so sánh|compare|về)\s+)+/iu, '')
    .replace(/\s+(?:có những|có màu|có size|có còn|còn|hết hàng|tồn kho|giá|bao nhiêu|màu nào|màu gì|size nào|chất liệu|làm (?:từ|bằng)|phom|về giá|về chất liệu|không|nhé|ạ)(?:\s|[?!.]|$).*$/iu, '');
  const name = cleanName(value);
  return name && !/^(?:san pham|mau|cai|chiec|size|do|no|bao nhieu|gia|con|ao|shop|cua toi|mau nao|mau gi)(?: (?:nay|do|kia|ay|thu (?:nhat|hai|ba|\d+)))?$/.test(fold(name)) ? name : null;
}

function extractEntities(message) {
  const t = fold(message);
  const e = emptyEntities();
  let invalidSlot = prices(t, e);
  const men = /\b(nam|menswear|male|men|man|quy ong)\b/.test(t);
  const women = /\b(nu|womenswear|female|women|woman|quy co)\b/.test(t);
  if (men && (!women || /(?:khong|dung|tranh).{0,18}\bnu\b|sang (?:do )?nam/.test(t))) e.audience = 'MEN';
  else if (women && (!men || /sang (?:do )?nu/.test(t))) e.audience = 'WOMEN';
  const categoryText = fold(message.replace(/vậy/giu, ' '));
  e.category = categories.find(([, pattern]) => pattern.test(categoryText))?.[0] || null;
  if (!e.category && /\b(tiec|da hoi|gala|dam cuoi|wedding|party)\b/.test(t)) {
    e.category = e.audience === 'MEN' ? 'vest-blazer' : e.audience === 'WOMEN' ? 'vay-dam' : null;
  }
  e.color = fields.color.enum.find(c => c && new RegExp('(?<![\\p{L}])' + c + '(?![\\p{L}])','iu').test(message))
    || colors[t.match(/\b(black|white|red|blue|brown|pink|grey|beige)\b/)?.[1]]
    || (/mau den|\bblazer den\b/.test(t) ? 'đen' : null);
  e.material = fields.material.enum.find(m => m && new RegExp('(?<![\\p{L}])' + m + '(?![\\p{L}])','iu').test(message)) || null;
  const size = t.match(/\b(?:size(?!s\b)|kich co|co so)\s*[:=]?\s*(free\s*size|[xsml]+|\d+)\b/) || t.match(/^(xs|s|m|l|xl|xxl|xxxl|freesize)[.!?]?$/);
  if (size) {
    const token = size[1].replace(/\s/g, '').toUpperCase();
    if (fields.size.enum.includes(token)) e.size = token;
    else invalidSlot = 'size';
  }
  const height = t.match(/\b(?:(\d{2,3})\s*cm|1\s*(?:m\s*(\d{2})\b|[.,](\d{2})\s*m\b))/);
  const weight = t.match(/\b(\d{1,3})\s*(?:kg|ky|can)\b/);
  if (height) e.heightCm = height[1] ? Number(height[1]) : 100 + Number(height[2] || height[3]);
  if (weight) e.weightKg = Number(weight[1]);
  for (const key of ['heightCm','weightKg']) {
    if (e[key] !== null && (e[key] < fields[key].minimum || e[key] > fields[key].maximum)) {
      e[key] = null;
      invalidSlot = key;
    }
  }
  e.orderCode = t.match(/\b(?:aur-[a-z0-9-]+|dh[a-z0-9-]{4,})\b/)?.[0].toUpperCase() || null;
  const ids = [...t.matchAll(/(?:\bid|san pham so|san pham #|product #)\s*[:#]?\s*(-?\d+)/g)].map(m => Number(m[1]));
  if (ids.some(id => !isId(id))) invalidSlot = 'product';
  else [e.productId = null, e.compareProductId = null] = ids;
  const positions = [...t.matchAll(/(?:\bthu\s*|\b(?:cai|mau|san pham|chiec)\s+(?:so\s+)?)(nhat|hai|ba|tu|dau tien|\d+)\b/g)]
    .map(m => ({ nhat: 1, hai: 2, ba: 3, tu: 4, 'dau tien': 1 })[m[1]] || Number(m[1]));
  if (positions.some(p => p < 1 || p > 20)) invalidSlot = 'product';
  else [e.position = null, e.comparePosition = null] = positions;
  e.policyTopic = policyTopics.find(([, pattern]) => pattern.test(t))?.[0] || null;
  if (/ban chay|best\s*seller/.test(t)) e.attribute = 'BESTSELLER';
  else if ((/\b(?:bao nhieu|price)\b/.test(t) || /giá/iu.test(message) || /^gia\b/.test(t)) && !e.maxPrice && !e.minPrice) e.attribute = 'PRICE';
  else if (/màu (?:nào|gì|sắc|khác)|những màu|còn màu nào|colors?/iu.test(message)) e.attribute = 'COLORS';
  else if (/chat lieu|lam bang|lam tu|material/.test(t)) e.attribute = 'MATERIAL';
  else if (/\b(phom|fit)\b/.test(t)) e.attribute = 'FIT';
  else if (/sku|ma san pham/.test(t)) e.attribute = 'SKU';
  else if (/size|kich co/.test(t)) e.attribute = 'SIZES';
  return { entities: e, invalidSlot };
}

module.exports = { fold, productName, extractEntities };

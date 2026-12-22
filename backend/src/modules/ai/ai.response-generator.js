const { VOUCHER_REFUSAL, hasVoucherContent } = require('./ai.voucher-policy');
const { isId } = require('./ai.validator');

const questions = {
  intent: 'Bạn muốn tìm sản phẩm, hỏi size hay tra cứu đơn hàng?',
  product: 'Bạn muốn kiểm tra sản phẩm nào? Bạn có thể gửi tên hoặc số thứ tự trong danh sách.',
  compareProduct: 'Bạn muốn so sánh với sản phẩm nào khác?',
  category: 'Bạn đang tìm loại trang phục hoặc phụ kiện nào?',
  heightCm: 'Bạn cao bao nhiêu cm?',
  weightKg: 'Bạn nặng bao nhiêu kg?',
  size: 'Bạn muốn kiểm tra size chữ nào, từ XS đến XXXL hoặc FREESIZE?',
  price: 'Bạn muốn tìm trong khoảng giá bao nhiêu đồng?',
  policyTopic: 'Bạn muốn biết chính sách nào của AURALIÈ?',
  image: 'Bạn có thể gửi ảnh trang phục rõ hơn hoặc cho biết loại sản phẩm cần tìm không?'
};
const money = value => Number.isSafeInteger(Number(value)) && Number(value) > 0
  ? Number(value).toLocaleString('vi-VN') + ' ₫' : 'chưa có giá xác nhận';

function describe(row, attribute) {
  const facts = {
    PRICE: 'giá từ ' + money(row.price),
    COLORS: 'màu còn hàng gồm ' + (row.available_colors || 'chưa có dữ liệu'),
    SIZES: 'size còn hàng gồm ' + (row.available_sizes || 'chưa có dữ liệu'),
    MATERIAL: 'chất liệu ' + (row.material || 'chưa có dữ liệu'),
    FIT: 'phom ' + (row.fit || 'chưa có dữ liệu'),
    SKU: 'chưa có mã SKU được xác nhận'
  };
  return '**' + row.name + '** — ' + (facts[attribute] || [facts.PRICE, facts.MATERIAL, facts.FIT].join(', '));
}

function cards(rows) {
  const results = new Map();
  for (const row of rows) {
    const id = Number(row.id ?? row.product_id);
    if (!isId(id) || !row.name || results.has(id)) continue;
    results.set(id, { id, name: row.name, img: row.img, price: Number(row.price) });
  }
  return [...results.values()].slice(0, 3);
}

function render(plan, evidence) {
  const { intent, entities: e } = plan;
  const { rows, issue } = evidence;
  const text = reply => ({ reply, references: [], recommendedProducts: [] });
  const show = (reply, products) => ({
    reply, references: cards(products),
    recommendedProducts: cards(products.filter(r => Number(r.stock_quantity) > 0))
      .filter(p => Number.isSafeInteger(p.price) && p.price > 0)
  });
  if (issue === 'AUTH_REQUIRED') return text('Quý khách vui lòng đăng nhập để AURALIÈ kiểm tra thông tin thuộc tài khoản của mình.');
  if (issue === 'QUERY_ERROR') return text('AURALIÈ chưa truy vấn được dữ liệu. Bạn vui lòng thử lại sau.');
  if (issue === 'ACCESS_DENIED') return text('AURALIÈ không thể cung cấp thông tin này.');
  if (issue === 'CLARIFY') return text(questions.intent);
  switch (intent) {
    case 'OUT_OF_DOMAIN': return text('Mình không thể hỗ trợ yêu cầu này. Mình chỉ tư vấn thời trang, sản phẩm, chính sách và đơn hàng của bạn tại AURALIÈ.');
    case 'COUPON_QUERY': return text(VOUCHER_REFUSAL);
    case 'GENERAL_CONVERSATION': return text(plan.stateAction === 'RESET'
      ? 'Đã bắt đầu cuộc trò chuyện mới. Bạn cần mình hỗ trợ gì?'
      : 'Xin chào! Mình có thể giúp bạn tìm sản phẩm AURALIÈ, chọn size hoặc tra cứu đơn hàng.');
    case 'CLARIFICATION_NEEDED': return text(e.attribute === 'PHOTO_EXACT'
      ? 'Mình chưa thể xác nhận sản phẩm hoặc giá chính xác chỉ từ ảnh. Bạn có thể gửi tên mẫu không?'
      : questions[plan.missingSlots[0]]);
    case 'SIZE_CONSULTATION': {
      const size = rows[0];
      return text(size ? 'Với chiều cao ' + size.heightCm + ' cm và cân nặng ' + size.weightKg
        + ' kg, size tham khảo theo hướng dẫn của AURALIÈ là **Size ' + size.size + '**.'
        : 'Chưa có đủ thông tin để đề xuất size.');
    }
    case 'POLICY_QUERY':
      if (e.policyTopic === 'unavailable') return text('Bạn hãy tải lại trang chính sách. Nếu vẫn gặp lỗi, hãy liên hệ nhân viên AURALIÈ để xác nhận trước khi đặt hàng.');
      return text(rows.length ? rows.map(p => p.text + ' (Nguồn ' + p.sourcePage + ')').join('\n')
        : 'Mình chưa có chính sách được xác nhận cho yêu cầu này.');
    case 'ORDER_TRACKING': {
      const o = rows[0];
      const status = o ? 'Đơn **' + o.order_code + '** có trạng thái **' + o.status + '**. Tổng tiền ' + money(o.total_amount) + '.'
        : (e.orderCode ? 'Không tìm thấy đơn hàng này trong tài khoản của bạn.' : 'Tài khoản của bạn chưa có đơn hàng nào.');
      return text(status + (evidence.policy ? '\n' + evidence.policy.text : ''));
    }
    case 'CHECK_AVAILABILITY': {
      if (!rows.length) return text('Mình chưa tìm thấy sản phẩm hoặc biến thể phù hợp trong kho AURALIÈ.');
      const available = rows.filter(r => r.in_stock === true || r.in_stock === 1);
      if (!available.length) return text('Các biến thể được kiểm tra hiện chưa có hàng.');
      const variants = [...new Set(available.map(r => [r.name, r.size && e.attribute !== 'COLORS' && 'size ' + r.size, r.color && 'màu ' + r.color]
        .filter(Boolean).join(', ')))].slice(0, 5);
      const visible = available.filter(r => variants.some(v => v.startsWith(r.name)));
      return show('Còn hàng theo dữ liệu kho AURALIÈ\n' + variants.join('\n'), visible);
    }
    case 'PRODUCT_COMPARISON':
      return rows.length === 2 ? show('So sánh theo dữ liệu AURALIÈ\n' + rows.map(r => describe(r)).join('\n'), rows)
        : text('Mình chưa tìm thấy đủ hai sản phẩm để so sánh. Bạn kiểm tra lại tên hai mẫu giúp mình nhé.');
    case 'GET_PRODUCT_DETAILS':
      return rows.length ? show(describe(rows[0], e.attribute), rows) : text('Mình chưa tìm thấy sản phẩm này trong danh mục AURALIÈ.');
    case 'PHOTO_STYLING':
      if (e.attribute === 'PHOTO_EXACT') return text('Mình chưa thể xác nhận tên hoặc giá chính xác chỉ từ ảnh. Bạn có thể gửi tên mẫu không?');
      if (e.attribute === 'PHOTO_COLOR') return text(e.color ? 'Màu nhận diện được từ ảnh là ' + e.color + '.' : questions.image);
      if (!e.category) return text(questions.image);
      break;
  }
  if (!rows.length) return text(intent === 'PERSONALIZED_RECOMMENDATION'
    ? 'Mình chưa đủ dữ liệu từ danh sách yêu thích để gợi ý riêng cho bạn.'
    : 'AURALIÈ chưa tìm thấy sản phẩm phù hợp với các điều kiện bạn đưa ra.');
  const heading = intent === 'PERSONALIZED_RECOMMENDATION' ? 'Gợi ý theo danh mục bạn yêu thích'
    : intent === 'PHOTO_STYLING' ? 'Gợi ý từ danh mục AURALIÈ'
      : e.attribute === 'BESTSELLER' ? 'Xếp theo số lượng bán trong các đơn đã hoàn tất'
        : 'Các mẫu còn hàng tại AURALIÈ';
  return show(heading + '\n' + rows.map((r,i) => [
    (i + 1) + '. **' + r.name + '**', money(r.price), e.color && r.matched_color,
    e.size && r.matched_size, r.sold_units && ('đã bán ' + r.sold_units)
  ].filter(Boolean).join(' · ')).join('\n'), rows);
}

function generateResponse(plan, evidence) {
  const response = render(plan, evidence);
  if (response.reply !== VOUCHER_REFUSAL && hasVoucherContent(response.reply)) {
    return { reply: VOUCHER_REFUSAL, recommendedProducts: [], references: [] };
  }
  return response;
}

module.exports = { generateResponse };

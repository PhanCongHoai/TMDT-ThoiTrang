const { randomUUID } = require('node:crypto');
const AiChatRepository = require('./ai.repository');
const { fields, isId } = require('./ai.validator');

const QUERY_STATUS = Object.freeze({
  SUCCESS_WITH_DATA: 'SUCCESS_WITH_DATA',
  SUCCESS_EMPTY: 'SUCCESS_EMPTY',
  QUERY_ERROR: 'QUERY_ERROR',
  ACCESS_DENIED: 'ACCESS_DENIED'
});

const DATA_FRESHNESS = 'LIVE_SQL_SERVER';

const APPROVED_STORE_POLICIES = Object.freeze([
  {
    key: 'shipping',
    title: 'Giao hàng',
    sourcePage: 'shipping-policy.html',
    text: 'Phí vận chuyển hiện được miễn trong luồng đặt hàng trực tuyến. Nội thành TP.HCM và Hà Nội áp dụng giao hỏa tốc trong 2 giờ kể từ khi xác nhận đơn; các tỉnh thành khác dự kiến 24–48 giờ làm việc. Chính sách có thể cập nhật theo chương trình và khu vực. Khách hàng được mở hộp kiểm tra trang phục trước khi thanh toán.'
  },
  {
    key: 'shipping_international',
    title: 'Giao hàng quốc tế',
    sourcePage: 'shipping-policy.html',
    text: 'Chính sách hiện tại chưa công bố phạm vi hoặc mức phí giao hàng quốc tế. AURALIÈ không thể tự khẳng định có giao quốc tế; Quý khách vui lòng liên hệ hotline 1900 8888 để được xác nhận theo quốc gia nhận hàng.'
  },
  {
    key: 'return',
    title: 'Đổi trả',
    sourcePage: 'return-policy.html',
    text: 'Khách hàng được đổi size, đổi mẫu hoặc yêu cầu hoàn tiền trong 30 ngày kể từ ngày nhận trang phục. AURALIÈ hỗ trợ thu hồi tận nơi miễn phí. Sản phẩm cần còn tem nhãn, chưa sử dụng/giặt/ủi, không bám mùi và còn đầy đủ hộp, túi, móc treo, quà tặng kèm nếu có. Có thể gửi yêu cầu trong phần Quản lý Đơn hàng hoặc gọi hotline 1900 8888.'
  },
  {
    key: 'warranty',
    title: 'Bảo hành',
    sourcePage: 'warranty-policy.html',
    text: 'Sản phẩm thiết kế của AURALIÈ được bảo hành phom dáng 12 tháng, gồm sửa chữa miễn phí lỗi đường may, đai, khuy và khóa kéo; đồng thời hỗ trợ chỉnh sửa phom theo số đo trong phạm vi nếp may. Điều kiện gồm có tem mác hoặc lịch sử mua hàng xác thực và hư hỏng do kỹ thuật/nguyên vật liệu của Atelier. Quy trình hỗ trợ qua hotline 1900 8888 hoặc showroom; thời gian hoàn thiện bảo hành dự kiến 48 giờ.'
  },
  {
    key: 'refund',
    title: 'Hoàn tiền',
    sourcePage: 'refund.html',
    text: 'Hoàn tiền được xử lý thủ công: khách hàng gửi yêu cầu, nhân viên kiểm tra và duyệt, sau đó chuyển khoản vào tài khoản khách hàng; hệ thống không tự động chuyển tiền. Đơn đã thanh toán, ở trạng thái Đã xác nhận và chưa chuyển sang Đang giao hàng có thể gửi yêu cầu hủy và hoàn tiền. Đơn chưa thanh toán, đang chờ thanh toán, đang giao, đã hoàn thành, đã hủy hoặc liên quan đến đơn vị vận chuyển không thuộc phạm vi hoàn tiền theo chính sách hiện tại.'
  },
  {
    key: 'payment',
    title: 'Thanh toán',
    sourcePage: 'checkout.html',
    text: 'AURALIÈ hỗ trợ các phương thức thanh toán được hiển thị tại bước thanh toán, bao gồm SePay khi cấu hình đang hoạt động.'
  },
  {
    key: 'coupon_stacking',
    title: 'Cộng dồn mã khuyến mãi',
    sourcePage: 'checkout.html',
    text: 'Chính sách hiện tại chưa xác nhận việc cộng dồn hai mã khuyến mãi trên cùng một đơn. Quý khách vui lòng kiểm tra điều kiện tại bước thanh toán hoặc liên hệ nhân viên trước khi đặt hàng.'
  },
  {
    key: 'privacy',
    title: 'Bảo mật thông tin',
    sourcePage: 'privacy-policy.html',
    text: 'AURALIÈ bảo mật dữ liệu định danh, lịch sử mua hàng và thông tin thanh toán của khách hàng; dữ liệu được sử dụng để xử lý đơn hàng, giao hàng và chăm sóc/bảo hành theo chính sách hiện hành.'
  },
  {
    key: 'unboxing',
    title: 'Kiểm tra khi nhận hàng',
    sourcePage: 'unboxing-guide.html',
    text: 'Khi nhận hàng, khách nên kiểm tra đường may, khóa, nút, bề mặt vải và giữ lại hộp, túi, tem nhãn, phụ kiện. Nếu muốn yêu cầu đổi trả hoặc hoàn tiền do lỗi cửa hàng, không nên giặt, sửa, tháo tem hoặc sử dụng sản phẩm; hãy chụp ảnh/video và gửi yêu cầu trong Tài khoản > Đơn hàng của tôi hoặc gọi hotline 1900 8888.'
  }
]);

const PUBLIC_TOOLS = new Set([
  'searchProducts',
  'getProductDetails',
  'checkProductAvailability',
  'calculateRecommendedSize',
  'getStorePolicies'
]);

const CUSTOMER_TOOLS = new Set([
  'getMyOrders',
  'getMyOrderDetails',
  'getMyProfileSummary',
  'getPersonalizedRecommendations'
]);

function envelope(status, data, source, startedAt, extra = {}) {
  const recordCount = Array.isArray(data)
    ? data.length
    : (data && typeof data === 'object' ? 1 : 0);
  return {
    success: status === QUERY_STATUS.SUCCESS_WITH_DATA || status === QUERY_STATUS.SUCCESS_EMPTY,
    status,
    source,
    data: data ?? null,
    queriedAt: new Date().toISOString(),
    referenceId: `AI-DATA-${randomUUID()}`,
    recordCount,
    dataFreshness: status === QUERY_STATUS.QUERY_ERROR || status === QUERY_STATUS.ACCESS_DENIED
      ? 'NOT_AVAILABLE'
      : (source.startsWith('backend:') ? 'BACKEND_RULE' : DATA_FRESHNESS),
    durationMs: Date.now() - startedAt,
    ...extra
  };
}

function cleanLimit(value, fallback = 4, max = 20) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
}

function policyMatches(policy, topic = '') {
  if (APPROVED_STORE_POLICIES.some(item => item.key === topic)) return policy.key === topic;
  const normalized = String(topic || '').trim().toLowerCase();
  if (!normalized) return true;
  const aliases = {
    shipping: ['giao', 'ship', 'vận chuyển', 'phí', '2h', '24h', '48h'],
    shipping_international: ['quốc tế', 'international'],
    coupon_stacking: ['cộng dồn', 'gộp mã', 'stack', 'kết hợp mã'],
    return: ['đổi', 'trả', '30 ngày'],
    warranty: ['bảo hành', 'chỉnh sửa', '12 tháng'],
    refund: ['hoàn', 'tiền', 'refund', 'hủy đơn'],
    payment: ['thanh toán', 'sepay', 'cod'],
    privacy: ['bảo mật', 'riêng tư', 'dữ liệu'],
    unboxing: ['mở hộp', 'kiểm tra hàng', 'tem nhãn', 'unboxing']
  };
  const matchedKeys = Object.entries(aliases)
    .filter(([, terms]) => terms.some(alias => normalized.includes(alias)))
    .map(([key]) => key);
  if (matchedKeys.length > 0) return matchedKeys.includes(policy.key);

  // Generic words such as "chính sách" must not match every policy record.
  const ignoredTerms = new Set(['chính', 'sách', 'shop', 'của', 'cho', 'tôi', 'muốn', 'nào', 'thế', 'này']);
  const topicTerms = normalized
    .split(/[^a-z0-9À-ỹ]+/i)
    .filter(term => term.length >= 3 && !ignoredTerms.has(term));
  const haystack = `${policy.key} ${policy.title} ${policy.text}`.toLowerCase();
  return topicTerms.some(term => haystack.includes(term));
}

class AiQueryService {
  static tools() {
    return Object.freeze([...PUBLIC_TOOLS, ...CUSTOMER_TOOLS]);
  }

  static async execute(toolName, { userId = null, ...args } = {}) {
    const startedAt = Date.now();
    const name = String(toolName || '').trim();
    if (!PUBLIC_TOOLS.has(name) && !CUSTOMER_TOOLS.has(name)) {
      return envelope(QUERY_STATUS.ACCESS_DENIED, null, `tool:${name || 'unknown'}`, startedAt, {
        reason: 'Tool không nằm trong allow-list của AI tư vấn.'
      });
    }

    if ((args.productId != null && !isId(args.productId))
      || [args.minPrice, args.maxPrice].some(x => x != null && (!Number.isSafeInteger(x) || x <= 0))
      || (args.minPrice && args.maxPrice && args.minPrice > args.maxPrice)
      || (args.size != null && !fields.size.enum.includes(args.size))
      || (name === 'getMyOrderDetails' && !new RegExp(fields.orderCode.pattern).test(args.orderCode || ''))) {
      return envelope(QUERY_STATUS.ACCESS_DENIED, null, 'invalid-arguments', startedAt);
    }
    if (CUSTOMER_TOOLS.has(name) && !isId(userId)) {
      return envelope(QUERY_STATUS.ACCESS_DENIED, null, `tool:${name}`, startedAt, {
        reason: 'Công cụ này chỉ dành cho khách hàng đã xác thực.'
      });
    }

    try {
      let data;
      let source = `sqlserver:${name}`;
      switch (name) {
        case 'calculateRecommendedSize': {
          const { heightCm, weightKg } = args;
          if (![heightCm, weightKg].every(Number.isSafeInteger) || heightCm < 80 || heightCm > 250 || weightKg < 20 || weightKg > 300) {
            return envelope(QUERY_STATUS.ACCESS_DENIED, null, 'invalid-measurements', startedAt);
          }
          source = 'backend:size-guide';
          const size = weightKg <= 50 ? 'S' : weightKg < 60 ? 'M' : weightKg <= 68 ? 'L' : 'XL';
          data = [{ heightCm, weightKg, size }];
          break;
        }
        case 'searchProducts':
          data = args.mode === 'BESTSELLER'
            ? await AiChatRepository.findBestSellers(
              cleanLimit(args.limit, 4, 20),
              Array.isArray(args.categorySlugs) ? args.categorySlugs[0] : null
            )
            : await AiChatRepository.findMatchingProducts({
              keywords: Array.isArray(args.keywords) ? args.keywords : [],
              color: args.color, size: args.size,
              categorySlugs: Array.isArray(args.categorySlugs) ? args.categorySlugs : [],
              searchTerm: args.searchTerm,
              minPrice: args.minPrice,
              maxPrice: args.maxPrice,
              limit: cleanLimit(args.limit)
            });
          break;
        case 'getProductDetails':
          data = await AiChatRepository.findProductDetails({
            productId: args.productId,
            searchTerm: args.searchTerm,
            searchTerms: args.searchTerms,
            limit: cleanLimit(args.limit, 3, 5)
          });
          break;
        case 'checkProductAvailability':
          data = await AiChatRepository.findProductAvailability({
            productId: args.productId,
            searchTerm: args.searchTerm,
            size: args.size,
            color: args.color,
            category: args.category, minPrice: args.minPrice, maxPrice: args.maxPrice,
            limit: cleanLimit(args.limit, 5, 10)
          });
          break;
        case 'getStorePolicies':
          source = 'backend:approved-store-policies';
          data = APPROVED_STORE_POLICIES.filter(policy => policyMatches(policy, args.topic));
          break;
        case 'getMyOrders':
          data = await AiChatRepository.findUserRecentOrders(Number(userId), null);
          break;
        case 'getMyOrderDetails':
          data = await AiChatRepository.findUserOrderDetails(Number(userId), args.orderCode);
          break;
        case 'getMyProfileSummary':
          data = await AiChatRepository.findUserSummary(Number(userId));
          break;
        case 'getPersonalizedRecommendations':
          data = await AiChatRepository.findMatchingProducts({
            userId: Number(userId),
            limit: cleanLimit(args.limit, 4, 8),
            categorySlugs: args.categorySlugs, keywords: args.keywords,
            size: args.size, color: args.color, minPrice: args.minPrice, maxPrice: args.maxPrice
          });
          break;
        default:
          return envelope(QUERY_STATUS.ACCESS_DENIED, null, `tool:${name}`, startedAt);
      }

      const normalized = Array.isArray(data) ? data : (data ? [data] : []);
      return envelope(
        normalized.length ? QUERY_STATUS.SUCCESS_WITH_DATA : QUERY_STATUS.SUCCESS_EMPTY,
        normalized,
        source,
        startedAt
      );
    } catch (error) {
      return envelope(QUERY_STATUS.QUERY_ERROR, null, `sqlserver:${name}`, startedAt, {
        reason: 'Backend query failed',
        errorCode: error.code || error.name || 'QUERY_ERROR'
      });
    }
  }
}

module.exports = {
  AiQueryService,
  QUERY_STATUS,
  APPROVED_STORE_POLICIES
};

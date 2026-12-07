const { randomUUID } = require('node:crypto');
const AiChatRepository = require('./ai.repository');
const WishlistRepository = require('../wishlist/wishlist.repository');
const RecommendationService = require('../recommendations/recommendations.service');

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
    text: 'Phí vận chuyển hiện được miễn trong luồng đặt hàng và địa chỉ nhận hàng vẫn được lưu để xử lý giao hàng.'
  },
  {
    key: 'return',
    title: 'Đổi trả',
    text: 'Đổi trả được tiếp nhận trong 30 ngày theo điều kiện của chính sách đổi trả AURALIÈ.'
  },
  {
    key: 'warranty',
    title: 'Bảo hành',
    text: 'Bảo hành và chỉnh sửa phom được xử lý theo chính sách bảo hành hiện hành của AURALIÈ.'
  },
  {
    key: 'refund',
    title: 'Hoàn tiền',
    text: 'Yêu cầu hoàn tiền áp dụng cho đơn đã thanh toán và được hủy trước khi chuyển sang đơn vị vận chuyển. Admin duyệt yêu cầu, sau đó nhân viên chuyển khoản thủ công; lý do hủy không làm mất quyền yêu cầu hoàn tiền.'
  },
  {
    key: 'payment',
    title: 'Thanh toán',
    text: 'AURALIÈ hỗ trợ các phương thức thanh toán được hiển thị tại bước thanh toán, bao gồm SePay khi cấu hình đang hoạt động.'
  }
]);

const PUBLIC_TOOLS = new Set([
  'searchProducts',
  'getProductDetails',
  'checkProductAvailability',
  'getActivePromotions',
  'getStorePolicies'
]);

const CUSTOMER_TOOLS = new Set([
  'getMyOrders',
  'getMyOrderDetails',
  'getMyProfileSummary',
  'getMyWishlist',
  'getMyCart',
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
      : DATA_FRESHNESS,
    durationMs: Date.now() - startedAt,
    ...extra
  };
}

function cleanLimit(value, fallback = 4, max = 20) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
}

function policyMatches(policy, topic = '') {
  const normalized = String(topic || '').trim().toLowerCase();
  if (!normalized) return true;
  const topicTerms = normalized.split(/[^a-z0-9À-ỹ]+/i).filter(term => term.length >= 3);
  const aliases = {
    shipping: ['giao', 'ship', 'vận chuyển', 'phí'],
    return: ['đổi', 'trả'],
    warranty: ['bảo hành'],
    refund: ['hoàn', 'tiền'],
    payment: ['thanh toán', 'sepay', 'cod']
  };
  const haystack = `${policy.key} ${policy.title} ${policy.text}`.toLowerCase();
  return topicTerms.some(term => haystack.includes(term))
    || (aliases[policy.key] || []).some(alias => normalized.includes(alias));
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

    if (CUSTOMER_TOOLS.has(name) && (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0)) {
      return envelope(QUERY_STATUS.ACCESS_DENIED, null, `tool:${name}`, startedAt, {
        reason: 'Công cụ này chỉ dành cho khách hàng đã xác thực.'
      });
    }

    try {
      let data;
      let source = `sqlserver:${name}`;
      switch (name) {
        case 'searchProducts':
          data = args.mode === 'BESTSELLER'
            ? await AiChatRepository.findBestSellers(cleanLimit(args.limit, 4, 20))
            : await AiChatRepository.findMatchingProducts({
              keywords: Array.isArray(args.keywords) ? args.keywords : [],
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
            limit: cleanLimit(args.limit, 3, 5)
          });
          break;
        case 'checkProductAvailability':
          data = await AiChatRepository.findProductAvailability({
            productId: args.productId,
            searchTerm: args.searchTerm,
            size: args.size,
            color: args.color,
            limit: cleanLimit(args.limit, 5, 10)
          });
          break;
        case 'getActivePromotions':
          data = await AiChatRepository.findActiveCoupons(cleanLimit(args.limit, 4, 10));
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
        case 'getMyWishlist': {
          const result = await WishlistRepository.listByUser(Number(userId), { offset: 0, limit: cleanLimit(args.limit, 20, 20) });
          data = result.items.map(({ wishlist_id, id, name, slug, price, material, category, category_slug, img }) => ({
            wishlistId: wishlist_id,
            productId: id,
            name,
            slug,
            price,
            material,
            category,
            categorySlug: category_slug,
            image: img
          }));
          break;
        }
        case 'getMyCart':
          source = 'frontend:localStorage-cart';
          return envelope(QUERY_STATUS.ACCESS_DENIED, null, source, startedAt, {
            reason: 'Giỏ hàng hiện tại được lưu ở trình duyệt, không có bảng giỏ hàng máy chủ làm nguồn dữ liệu chuẩn.'
          });
        case 'getPersonalizedRecommendations': {
          const result = await RecommendationService.getRecommendations({
            userId: Number(userId),
            limit: cleanLimit(args.limit, 4, 8),
            productId: args.productId || null
          });
          source = 'sqlserver:recommendation-service';
          data = result.items;
          break;
        }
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

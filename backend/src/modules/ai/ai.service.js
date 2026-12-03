const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const AiChatRepository = require('./ai.repository');
const { parseImage } = require('../products/product-image');
const logger = require('../../utils/logger');

const CATEGORY_HINTS = [
  { slug: 'vest-blazer', terms: ['vest', 'blazer', 'âu phục', 'suit', 'công sở', 'tuxedo'] },
  { slug: 'vay-dam', terms: ['váy', 'đầm', 'tiệc', 'dạ hội', 'gala', 'cocktail', 'cưới'] },
  { slug: 'ao-khoac', terms: ['áo khoác', 'khoác', 'trench', 'măng tô', 'overcoat', 'lạnh', 'đông', 'cashmere'] },
  { slug: 'tui-xach', terms: ['túi', 'xách', 'clutch', 'tote', 'baguette', 'ví'] },
  { slug: 'giay-phu-kien', terms: ['giày', 'bốt', 'boots', 'gót', 'loafer', 'sandal', 'khăn', 'thắt lưng', 'phụ kiện'] }
];

const FEATURE_KEYWORDS = [
  'lụa', 'silk', 'nhung', 'velvet', 'cashmere', 'da bê', 'caviar',
  'đen', 'trắng', 'đỏ', 'navy', 'xanh', 'nâu', 'camel', 'kem', 'hồng', 'bạc', 'vàng'
];

async function saveChatAttachment(parsedImage) {
  if (!parsedImage) return null;
  const dir = path.resolve(__dirname, '../../../uploads/chat');
  await fs.mkdir(dir, { recursive: true });
  const filename = `${randomUUID()}.${parsedImage.extension}`;
  const file = path.join(dir, filename);
  await fs.writeFile(file, parsedImage.bytes, { flag: 'wx' });
  return { file, url: `/uploads/chat/${filename}`, mimeType: parsedImage.extension === 'jpg' ? 'image/jpeg' : `image/${parsedImage.extension}` };
}

function calculateRecommendedSize(text) {
  const heightMatch = text.match(/(?:1\s*m\s*(\d{2}))|(?:(\d{3})\s*cm)/i);
  const weightMatch = text.match(/(\d{2,3})\s*(?:kg|ký|cân)/i);
  if (!heightMatch && !weightMatch) return null;

  const heightCm = heightMatch
    ? (heightMatch[1] ? 100 + Number(heightMatch[1]) : Number(heightMatch[2]))
    : null;
  const weightKg = weightMatch ? Number(weightMatch[1]) : null;

  let size = 'M';
  if ((weightKg && weightKg <= 50) || (!weightKg && heightCm && heightCm <= 160)) size = 'S';
  else if ((weightKg && weightKg >= 68) || (!weightKg && heightCm && heightCm >= 175)) size = 'XL';
  else if ((weightKg && weightKg >= 60) || (!weightKg && heightCm && heightCm >= 169)) size = 'L';

  return { heightCm, weightKg, size };
}

function detectIntent(lowerMsg, hasImage) {
  if (hasImage) return 'PHOTO_STYLING';
  if (/(đơn hàng|kiểm tra đơn|trạng thái đơn|vận chuyển|aur-[a-z0-9-]+|\bdh[a-z0-9-]{4,}\b)/i.test(lowerMsg)) return 'ORDER_TRACKING';
  if (/(size|kích cỡ|kích thước|chiều cao|cân nặng|\d{2,3}\s*(?:kg|cm)|1m\d{2})/i.test(lowerMsg)) return 'SIZE_GUIDE';
  if (/(mã giảm|voucher|coupon|ưu đãi|khuyến mãi|giảm giá|mã vip)/i.test(lowerMsg)) return 'COUPON_REQUEST';
  if (/(hot|bán chạy|nổi bật|best\s*seller)/i.test(lowerMsg)) return 'BESTSELLER_QUERY';
  if (/(tiệc|phối đồ|mặc gì|tư vấn|gợi ý|mẫu|áo|váy|đầm|túi|giày|vest|blazer|khăn|thắt lưng)/i.test(lowerMsg)) return 'RECOMMEND_OUTFIT';
  return 'GENERAL_QUERY';
}

function formatCouponText(c) {
  const discountLabel = c.discount_type === 'PERCENT'
    ? `Giảm ${Number(c.discount_value)}%` + (c.max_discount_amount ? ` (tối đa ${Number(c.max_discount_amount).toLocaleString('vi-VN')} ₫)` : '')
    : `Giảm ${Number(c.discount_value).toLocaleString('vi-VN')} ₫`;
  const minLabel = Number(c.min_order_amount) > 0
    ? ` cho đơn từ ${Number(c.min_order_amount).toLocaleString('vi-VN')} ₫`
    : '';
  return { code: c.code, description: `${discountLabel}${minLabel}` };
}

async function callGeminiIfConfigured({ message, historyMessages, catalogProducts, coupons, userSummary, orders, parsedImage }) {
  const apiKey = process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim();
  if (!apiKey) return null;

  const preferred = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const modelCandidates = [...new Set([preferred, 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'])];
  const catalogContext = catalogProducts.map(p =>
    `- ID ${p.id}: "${p.name}" | Danh mục: ${p.category} | Giá: ${Number(p.price).toLocaleString('vi-VN')} ₫ | Chất liệu: ${p.material || 'Cao cấp'} | Phom: ${p.fit || 'Chuẩn Atelier'}`
  ).join('\n');
  const couponContext = coupons.map(c => {
    const f = formatCouponText(c);
    return `- ${f.code}: ${f.description}`;
  }).join('\n');
  const userContext = userSummary
    ? `Khách đang đăng nhập: ${userSummary.full_name} (Hạng ${userSummary.vip_tier}, ${userSummary.vip_points} điểm VIP, tổng chi tiêu ${Number(userSummary.total_spent || 0).toLocaleString('vi-VN')} ₫).`
    : 'Khách chưa đăng nhập (khách vãng lai).';
  const orderContext = orders.length
    ? `Đơn hàng gần nhất của khách:\n${orders.map(o => `- ${o.order_code}: ${o.status} (${o.payment_status}), ${Number(o.total_amount).toLocaleString('vi-VN')} ₫`).join('\n')}`
    : '';

  const systemInstruction = `Bạn là AURALIÈ AI Concierge — chuyên viên tư vấn thời trang cao cấp (Haute Couture) của thương hiệu AURALIÈ.
Nguyên tắc trả lời:
1. Trả lời bằng tiếng Việt trang nhã, súc tích (tối đa 4-5 câu), chuyên nghiệp.
2. CHỈ được gợi ý tên sản phẩm, giá và mã giảm giá CÓ THẬT trong dữ liệu bên dưới; tuyệt đối không tự bịa sản phẩm hay mã giảm giá ngoài danh sách.
3. Bảng size chuẩn AURALIÈ: S (42–50kg, 1m55–1m63), M (51–59kg, 1m62–1m70), L (60–68kg, 1m68–1m75), XL (>68kg); giày EU 36–43.
4. Chính sách: Phí giao hàng được tính theo biểu phí GHN dựa trên địa chỉ, khối lượng và dịch vụ; hệ thống hiển thị phí trước khi đặt hàng. Đổi trả trong 7 ngày tại showroom Đồng Khởi Q.1 TP.HCM, thanh toán COD / chuyển khoản QR SePay.

Ngữ cảnh hiện tại:
${userContext}
${orderContext}

Sản phẩm hiện có trong kho:
${catalogContext || '(Đang cập nhật)'}

Mã ưu đãi đang hoạt động:
${couponContext || '(Hiện chưa có mã khả dụng)'}`;

  const contents = [];
  for (const h of (historyMessages || []).slice(-8)) {
    if (!h.message_text) continue;
    contents.push({
      role: h.sender_type === 'USER' ? 'user' : 'model',
      parts: [{ text: h.message_text }]
    });
  }

  const userParts = [{ text: message || 'Hãy phân tích phong cách trang phục trong ảnh này và gợi ý thiết kế AURALIÈ phù hợp giúp tôi.' }];
  if (parsedImage) {
    userParts.push({
      inlineData: {
        mimeType: parsedImage.extension === 'jpg' ? 'image/jpeg' : `image/${parsedImage.extension}`,
        data: parsedImage.bytes.toString('base64')
      }
    });
  }
  contents.push({ role: 'user', parts: userParts });

  for (const model of modelCandidates) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: { temperature: 0.65, maxOutputTokens: 2048 }
        })
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        logger.warn(`[AI Chat] Gemini model ${model} HTTP ${response.status}: ${errText.slice(0, 180)}`);
        continue;
      }
      const data = await response.json();
      const reply = data?.candidates?.[0]?.content?.parts?.map(p => p.text).filter(Boolean).join('\n').trim();
      if (reply) return reply;
    } catch (error) {
      logger.warn(`[AI Chat] Gemini model ${model} error (${error.message})`);
    } finally {
      clearTimeout(timeout);
    }
  }
  return null;
}

class AiChatService {
  static async handleChat({ sessionCode, message = '', imageData = null, channel = 'WEB_WIDGET', userId = null }) {
    const cleanMsg = typeof message === 'string' ? message.trim().slice(0, 1500) : '';
    const parsedImage = imageData ? parseImage(imageData) : null;
    if (!cleanMsg && !parsedImage) {
      throw Object.assign(new Error('Vui lòng nhập tin nhắn hoặc chọn hình ảnh để AI tư vấn.'), { statusCode: 400 });
    }

    let savedAttachment = null;
    try {
      savedAttachment = await saveChatAttachment(parsedImage);
      const session = await AiChatRepository.findOrCreateSession({ sessionCode, userId, channel, reopenIfFound: true });
      const historyBefore = await AiChatRepository.getHistory(session.session_code, { userId, limit: 10, includeClosed: true });

      const lowerMsg = cleanMsg.toLowerCase();
      const intent = detectIntent(lowerMsg, Boolean(parsedImage));

      await AiChatRepository.saveMessage({
        sessionId: session.id,
        senderType: 'USER',
        messageText: cleanMsg || '[Đã gửi hình ảnh trang phục]',
        attachmentType: parsedImage ? 'PHOTO_STYLING' : 'NONE',
        attachmentUrl: savedAttachment?.url || null,
        intentDetected: intent
      });

      const matchedCategories = CATEGORY_HINTS.filter(h => h.terms.some(t => lowerMsg.includes(t))).map(h => h.slug);
      const matchedKeywords = FEATURE_KEYWORDS.filter(k => lowerMsg.includes(k));
      const orderCodeMatch = cleanMsg.match(/\b(?:AUR-[A-Z0-9-]+|DH[A-Z0-9-]{4,})\b/i);

      const [matchedProducts, bestSellers, activeCoupons, userSummary, recentOrders] = await Promise.all([
        AiChatRepository.findMatchingProducts({ categorySlugs: matchedCategories, keywords: matchedKeywords, limit: 4 }),
        AiChatRepository.findBestSellers(3),
        AiChatRepository.findActiveCoupons(4),
        AiChatRepository.findUserSummary(userId),
        AiChatRepository.findUserRecentOrders(userId, orderCodeMatch?.[0] || null)
      ]);

      const catalogForPrompt = matchedProducts.length ? matchedProducts : bestSellers;
      let reply = await callGeminiIfConfigured({
        message: cleanMsg,
        historyMessages: historyBefore.messages,
        catalogProducts: catalogForPrompt,
        coupons: activeCoupons,
        userSummary,
        orders: recentOrders,
        parsedImage
      });
      const aiProvider = reply ? 'gemini' : 'smart_db';

      let recommendedProducts = [];
      let coupon = null;

      if (intent === 'COUPON_REQUEST' && activeCoupons.length > 0) {
        coupon = formatCouponText(activeCoupons[0]);
      }

      if (['RECOMMEND_OUTFIT', 'BESTSELLER_QUERY', 'PHOTO_STYLING'].includes(intent) || matchedCategories.length > 0 || matchedKeywords.length > 0) {
        const sourcePool = intent === 'BESTSELLER_QUERY' ? bestSellers : catalogForPrompt;
        const pickedByReply = reply
          ? sourcePool.filter(p => reply.toLowerCase().includes(String(p.name || '').toLowerCase()))
          : [];
        recommendedProducts = (pickedByReply.length > 0 ? pickedByReply : sourcePool).slice(0, 2);
      }

      if (!reply) {
        if (intent === 'PHOTO_STYLING') {
          recommendedProducts = (matchedProducts.length ? matchedProducts : bestSellers).slice(0, 2);
          reply = `AURALIÈ AI Stylist đã tiếp nhận hình ảnh của Quý khách${cleanMsg ? ` ("${cleanMsg}")` : ''}. Dựa trên bộ sưu tập hiện có trong showroom, đây là những thiết kế nổi bật phù hợp để phối cùng phong cách này${!process.env.GEMINI_API_KEY ? ' (gợi ý theo kho dữ liệu thực tế)' : ''}:`;
        } else if (intent === 'ORDER_TRACKING') {
          if (!userId) {
            reply = 'Để bảo mật thông tin đơn hàng cá nhân, Quý khách vui lòng đăng nhập hoặc nhấn nút "📦 Tra cứu đơn hàng" bên dưới kèm mã đơn và SĐT đặt hàng.';
          } else if (recentOrders.length === 0) {
            reply = orderCodeMatch
              ? `Không tìm thấy đơn hàng mã ${orderCodeMatch[0].toUpperCase()} thuộc tài khoản của Quý khách.`
              : 'Tài khoản của Quý khách hiện chưa có đơn hàng nào trong hệ thống.';
          } else {
            const o = recentOrders[0];
            reply = `Đơn hàng gần nhất của Quý khách là **${o.order_code}** (${Number(o.total_amount).toLocaleString('vi-VN')} ₫) — Trạng thái: **${o.status}**, Thanh toán: **${o.payment_status}**.`;
          }
        } else if (intent === 'SIZE_GUIDE') {
          const calc = calculateRecommendedSize(cleanMsg);
          if (calc) {
            const info = [calc.heightCm ? `cao ${calc.heightCm}cm` : null, calc.weightKg ? `nặng ${calc.weightKg}kg` : null].filter(Boolean).join(', ');
            reply = `Với thông số ${info}, AURALIÈ khuyến nghị Quý khách chọn **Size ${calc.size}** (phom chuẩn Châu Âu). Nếu thích mặc thoải mái khi phối thêm áo khoác ngoài, Quý khách có thể cân nhắc tăng 1 size.`;
          } else {
            reply = 'Bảng Size Chuẩn Châu Âu AURALIÈ:\n• Size S: 42–50kg (1m55–1m63)\n• Size M: 51–59kg (1m62–1m70)\n• Size L: 60–68kg (1m68–1m75)\n• Size XL: trên 68kg | Giày: EU 36–43.\nQuý khách nhắn chiều cao & cân nặng (ví dụ: "1m62 52kg"), AI sẽ tính size chính xác ngay!';
          }
        } else if (intent === 'COUPON_REQUEST') {
          if (activeCoupons.length > 0) {
            const listText = activeCoupons.slice(0, 3).map(c => {
              const f = formatCouponText(c);
              return `• ${f.code}: ${f.description}`;
            }).join('\n');
            const vipNote = userSummary ? `\nTài khoản của Quý khách hiện đang ở hạng **${userSummary.vip_tier}** (${userSummary.vip_points} điểm VIP).` : '';
            reply = `Các mã ưu đãi đang áp dụng tại AURALIÈ:\n${listText}${vipNote}`;
          } else {
            reply = 'Hiện tại chưa có mã khuyến mãi công khai mới; Quý khách vui lòng theo dõi ưu đãi dành riêng cho hội viên VIP trong mục Hồ Sơ.';
          }
        } else if (intent === 'BESTSELLER_QUERY') {
          recommendedProducts = bestSellers.slice(0, 2);
          reply = recommendedProducts.length
            ? 'Đây là các thiết kế bán chạy và được yêu thích nhất hiện có sẵn trong kho AURALIÈ:'
            : 'Hiện kho hàng đang được cập nhật thêm mẫu mới.';
        } else if (intent === 'RECOMMEND_OUTFIT' || matchedCategories.length || matchedKeywords.length) {
          recommendedProducts = catalogForPrompt.slice(0, 2);
          reply = recommendedProducts.length
            ? `Dựa trên nhu cầu "${cleanMsg}", Stylist AURALIÈ gợi ý cho Quý khách các thiết kế đang còn hàng sau:`
            : 'Cảm ơn Quý khách! Hiện chưa có mẫu khớp hoàn toàn từ khóa trên, Quý khách có thể mô tả rõ hơn về dòng sản phẩm (váy đầm, vest, áo khoác, túi xách, giày) để AI lọc chính xác hơn.';
        } else {
          const greetingName = userSummary ? ` ${userSummary.full_name}` : '';
          reply = `Xin chào${greetingName}! AURALIÈ AI Concierge sẵn sàng hỗ trợ Quý khách:\n• Gợi ý phối đồ & tìm sản phẩm có sẵn trong kho\n• Tính size chuẩn theo chiều cao/cân nặng\n• Kiểm tra mã giảm giá & tình trạng đơn hàng\n• Phân tích hình ảnh trang phục đính kèm.`;
        }
      }

      const msgMetadata = (recommendedProducts.length || coupon)
        ? {
            ...(recommendedProducts.length ? { recommendedProducts } : {}),
            ...(coupon ? { coupon } : {}),
            aiProvider
          }
        : { aiProvider };

      await AiChatRepository.saveMessage({
        sessionId: session.id,
        senderType: 'AI_BOT',
        messageText: reply,
        attachmentType: 'NONE',
        attachmentUrl: null,
        intentDetected: intent,
        metadata: msgMetadata
      });

      return {
        sessionCode: session.session_code,
        intent,
        reply,
        recommendedProduct: recommendedProducts[0] || null,
        recommendedProducts,
        coupon,
        attachmentUrl: savedAttachment?.url || null,
        aiProvider,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      if (savedAttachment?.file) {
        await fs.unlink(savedAttachment.file).catch(() => {});
      }
      throw error;
    }
  }

  static async getHistory({ sessionCode, userId, includeClosed = false }) {
    if (!sessionCode && !userId) {
      throw Object.assign(new Error('Thiếu mã phiên chat sessionCode.'), { statusCode: 400 });
    }
    return AiChatRepository.getHistory(sessionCode ? sessionCode.trim() : null, { userId, includeClosed });
  }

  static async listSessions({ userId, sessionCodes, page, limit, returnMeta = false }) {
    return AiChatRepository.listSessions({ userId, sessionCodes, page, limit, returnMeta });
  }

  static async clearSession({ sessionCode, userId, permanent = false }) {
    if (!sessionCode || typeof sessionCode !== 'string') return false;
    return AiChatRepository.closeSession(sessionCode.trim(), { userId, permanent });
  }
}

module.exports = AiChatService;

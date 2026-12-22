const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const AiChatRepository = require('./ai.repository');
const { isId } = require('./ai.validator');
const state = require('./ai.state-manager');
const { parseImage } = require('../products/product-image');
const VisualSearchService = require('../products/visual-search.service');
const {
  generatePlan,
  executePlan,
  rowsReply,
  VOUCHER_REFUSAL,
  refusal
} = require('./ai.text-to-sql');
const logger = require('../../utils/logger');

async function saveChatAttachment(parsedImage) {
  if (!parsedImage) return null;
  const dir = path.resolve(__dirname, '../../../uploads/chat');
  await fs.mkdir(dir, { recursive: true });
  const filename = randomUUID() + '.' + parsedImage.extension;
  const file = path.join(dir, filename);
  await fs.writeFile(file, parsedImage.bytes, { flag: 'wx' });
  return {
    file,
    url: '/uploads/chat/' + filename,
    mimeType: parsedImage.extension === 'jpg' ? 'image/jpeg' : 'image/' + parsedImage.extension
  };
}

function prepareInput({ message = '', imageData = null, userId = null, sessionCode } = {}) {
  if (typeof message !== 'string' || message.length > 1500 || (userId !== null && !isId(userId))
    || (sessionCode != null && (typeof sessionCode !== 'string' || sessionCode.length > 64))) {
    throw Object.assign(new Error('Thông tin phiên hoặc tin nhắn không hợp lệ.'), { statusCode: 400 });
  }
  const text = message.trim();
  if (!text && !imageData) {
    throw Object.assign(new Error('Vui lòng nhập tin nhắn hoặc chọn hình ảnh để AI tư vấn.'), { statusCode: 400 });
  }
  return { text };
}

function apiPlan(textPlan) {
  const intent = textPlan.intent;
  const entities = {
    productId: null,
    productName: null,
    compareProductId: null,
    compareProductName: null,
    position: null,
    comparePosition: null,
    category: null,
    audience: null,
    size: null,
    color: null,
    material: null,
    minPrice: null,
    maxPrice: null,
    heightCm: null,
    weightKg: null,
    orderCode: null,
    policyTopic: null,
    attribute: null
  };
  const params = textPlan.params || {};
  if (Number.isSafeInteger(Number(params.productId))) entities.productId = Number(params.productId);
  if (!entities.productId && Number.isSafeInteger(Number(params.contextProductId))) entities.productId = Number(params.contextProductId);
  if (typeof params.search === 'string') entities.productName = params.search;
  if (typeof params.searchTerm === 'string') entities.productName = params.searchTerm;
  if (typeof params.size === 'string') entities.size = params.size;
  if (typeof params.color === 'string') entities.color = params.color;
  if (Number.isSafeInteger(Number(params.minPrice))) entities.minPrice = Number(params.minPrice);
  if (Number.isSafeInteger(Number(params.maxPrice))) entities.maxPrice = Number(params.maxPrice);
  const missingSlots = intent === 'CLARIFICATION_NEEDED'
    ? (textPlan.missingSlots.length ? textPlan.missingSlots : ['intent'])
    : [];
  const stateAction = intent === 'CLARIFICATION_NEEDED' ? 'KEEP'
    : intent === 'GENERAL_CONVERSATION' ? 'KEEP'
      : intent === 'GET_PRODUCT_DETAILS' ? 'SELECT' : 'MERGE';
  return {
    intent,
    confidence: textPlan.confidence,
    entities,
    missingSlots,
    stateAction,
    responseMode: textPlan.sql ? 'GROUNDED' : (intent === 'COUPON_QUERY' ? 'REFUSE' : 'CLARIFY')
  };
}

function productsFromRows(rows) {
  const seen = new Set();
  return rows.map(row => {
    const id = Number(row.id ?? row.product_id);
    if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id) || !row.name) return null;
    const price = Number(row.price ?? row.variant_price);
    const img = String(row.img ?? row.image_url ?? '').trim();
    if (!Number.isFinite(price) || price <= 0 || !img) return null;
    seen.add(id);
    return {
      id,
      name: row.name,
      price,
      img,
      category: row.category || row.category_name || row.catSlug || null,
      material: row.material || null,
      fit: row.fit || null,
      stock_quantity: Number(row.stock_quantity || 0)
    };
  }).filter(Boolean).slice(0, 5);
}

function productsForState(rows) {
  const seen = new Set();
  return rows.map(row => {
    const id = Number(row.id ?? row.product_id);
    if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id) || !row.name) return null;
    seen.add(id);
    return { id, name: row.name };
  }).filter(Boolean).slice(0, 20);
}

function orderReply(rows) {
  if (!rows.length) return 'Tài khoản của Quý khách hiện chưa có đơn hàng phù hợp.';
  return rows.slice(0, 3).map(row =>
    'Đơn ' + row.order_code + ' — trạng thái ' + row.status
    + (row.total_amount != null ? ', tổng tiền ' + Number(row.total_amount).toLocaleString('vi-VN') + ' ₫' : '')
  ).join('\n');
}

async function buildReply(plan, result, message = '') {
  if (result.blocked) return result.blocked;
  if (plan.intent === 'COUPON_QUERY') return VOUCHER_REFUSAL;
  if (plan.intent === 'OUT_OF_DOMAIN') {
    return result.clarification || 'Mình chỉ hỗ trợ sản phẩm, thời trang, chính sách và đơn hàng của Quý khách tại AURALIÈ.';
  }
  if (plan.intent === 'GENERAL_CONVERSATION') {
    return 'Xin chào! Mình có thể giúp Quý khách tìm sản phẩm, so sánh giá, kiểm tra size, tồn kho, chính sách hoặc đơn hàng.';
  }
  if (plan.intent === 'CLARIFICATION_NEEDED') {
    return plan.clarification || 'Quý khách có thể cho mình biết rõ sản phẩm hoặc điều kiện cần kiểm tra không?';
  }
  if (plan.intent === 'POLICY_QUERY') {
    return 'Nội dung chính sách chưa được lưu trong các bảng SQL cho phép ChatBox đọc. Quý khách vui lòng xem trang chính sách của AURALIÈ.';
  }
  if (plan.intent === 'ORDER_TRACKING') return orderReply(result.rows);
  return rowsReply(result.rows, message);
}

function audit(trace, started, llmDurationMs) {
  const traces = trace ? [trace] : [];
  const queryTraces = traces.filter(item => item.status !== 'MODEL_UNAVAILABLE');
  const queryAudit = Object.fromEntries(traces.map(item => [item.tool, {
    status: item.status,
    source: item.source,
    referenceId: item.referenceId,
    queriedAt: item.queriedAt,
    recordCount: item.recordCount,
    dataFreshness: item.dataFreshness,
    durationMs: item.durationMs,
    ...(item.reason ? { reason: item.reason } : {})
  }]));
  return {
    queryAudit,
    evidence: traces.map(item => ({
      tool: item.tool,
      status: item.status,
      referenceId: item.referenceId,
      recordCount: item.recordCount
    })),
    performance: {
      totalDurationMs: Date.now() - started,
      databaseDurationMs: queryTraces.reduce((sum, item) => sum + Number(item.durationMs || 0), 0),
      llmDurationMs,
      queryCount: queryTraces.length
    }
  };
}

const pendingTurns = new Map();

class AiChatService {
  static prepareInput = prepareInput;

  static async handleChat(input) {
    const started = Date.now();
    const { text } = prepareInput(input);
    const { sessionCode, userId = null, channel = 'WEB_WIDGET' } = input;
    const key = sessionCode?.trim() || randomUUID();
    const previousTask = pendingTurns.get(key);

    const task = (previousTask || Promise.resolve()).catch(() => {}).then(async () => {
      const session = await AiChatRepository.findOrCreateSession({
        sessionCode,
        userId,
        channel: typeof channel === 'string' ? channel.slice(0, 30) : 'WEB_WIDGET',
        reopenIfFound: true
      });
      const before = await state.loadState(session, AiChatRepository);
      const history = await AiChatRepository.getHistory(session.session_code, {
        userId, limit: 12, includeClosed: true
      });
      const image = input.imageData ? parseImage(input.imageData) : null;

      let imageCategory = null;
      let imageBlock = null;
      if (image && !refusal(text)) {
        try {
          const categories = await VisualSearchService.getActiveCategories();
          const classification = await VisualSearchService.classifyImageCategory(input.imageData, categories);
          const thresholdValue = Number(process.env.VISUAL_SEARCH_CATEGORY_MIN_CONFIDENCE);
          const threshold = Number.isFinite(thresholdValue) && thresholdValue >= 0 && thresholdValue <= 1
            ? thresholdValue : 0.65;
          if (!classification.ok || classification.confidence < threshold) {
            imageBlock = 'Mình chưa nhận diện đủ chắc chắn loại sản phẩm trong ảnh để tìm sản phẩm cùng loại. Quý khách vui lòng gửi ảnh rõ hơn.';
          } else {
            imageCategory = classification;
          }
        } catch (error) {
          imageBlock = 'Mình chưa thể nhận diện ảnh lúc này. Quý khách vui lòng thử lại với ảnh PNG, JPEG hoặc WebP rõ hơn.';
          logger.warn('[AI Vision] Không thể phân loại danh mục ảnh', { message: error.message });
        }
      }

      let semantic;
      if (imageBlock) {
        semantic = {
          plan: {
            intent: 'CLARIFICATION_NEEDED',
            confidence: 0.99,
            sql: null,
            params: {},
            missingSlots: ['imageCategory'],
            clarification: imageBlock
          },
          model: null,
          durationMs: 0,
          blocked: imageBlock
        };
      } else try {
        semantic = await generatePlan({
          message: text,
          state: before,
          history: history.messages,
          image,
          imageCategory
        });
      } catch (error) {
        logger.warn('[AI Text-to-SQL] Nhà cung cấp không khả dụng', {
          code: error.code || 'AI_PROVIDER_ERROR',
          providerStatus: error.providerStatus || null,
          message: error.message
        });
        semantic = {
          plan: {
            intent: 'CLARIFICATION_NEEDED',
            confidence: 0,
            sql: null,
            params: {},
            missingSlots: [],
            clarification: null
          },
          model: null,
          durationMs: 0,
          blocked: null,
          error: error.message
        };
      }

      let textPlan = semantic.plan;
      if (semantic.blocked) textPlan = semantic.plan;
      if (textPlan.confidence < 0.85 && textPlan.intent !== 'CLARIFICATION_NEEDED') {
        textPlan = {
          ...textPlan,
          intent: 'CLARIFICATION_NEEDED',
          missingSlots: textPlan.missingSlots?.length ? textPlan.missingSlots : ['intent'],
          clarification: 'Quý khách có thể nói rõ sản phẩm hoặc điều kiện muốn kiểm tra không?'
        };
      }

      let plan;
      try {
        plan = apiPlan(textPlan);
      } catch {
        textPlan = {
          intent: 'CLARIFICATION_NEEDED',
          confidence: 0,
          sql: null,
          params: {},
          missingSlots: [],
          clarification: null
        };
        plan = apiPlan(textPlan);
      }

      let result = { rows: [], trace: null, issue: null, blocked: semantic.blocked };
      if (semantic.error && !semantic.blocked) {
        result = {
          rows: [],
          trace: {
            tool: 'textToSql',
            status: 'MODEL_UNAVAILABLE',
            source: 'gemini:text-to-sql',
            referenceId: 'AI-SQL-MODEL-' + randomUUID(),
            queriedAt: new Date().toISOString(),
            recordCount: 0,
            durationMs: 0,
            dataFreshness: 'NOT_AVAILABLE',
            reason: semantic.error
          },
          issue: 'MODEL_UNAVAILABLE',
          blocked: null
        };
      }
      try {
        if (!semantic.error && !semantic.blocked && plan.intent !== 'POLICY_QUERY' && plan.intent !== 'GENERAL_CONVERSATION'
          && plan.intent !== 'OUT_OF_DOMAIN' && plan.intent !== 'CLARIFICATION_NEEDED') {
          result = await executePlan(textPlan, { userId, imageCategory });
        }
      } catch (error) {
        result = {
          rows: [],
          trace: {
            tool: 'textToSql',
            status: 'QUERY_ERROR',
            source: 'sqlserver:validated-text-to-sql',
            referenceId: 'AI-SQL-ERROR-' + randomUUID(),
            queriedAt: new Date().toISOString(),
            recordCount: 0,
            durationMs: Date.now() - started,
            dataFreshness: 'NOT_AVAILABLE',
            reason: error.message
          },
          issue: 'QUERY_ERROR',
          blocked: null
        };
      }

      const reply = result.issue === 'MODEL_UNAVAILABLE'
        ? 'Dịch vụ Text-to-SQL đang tạm thời không khả dụng. ChatBox không dùng luồng dự phòng và chưa thể truy vấn dữ liệu lúc này.'
        : result.issue === 'QUERY_ERROR'
        ? 'AURALIÈ chưa truy vấn được dữ liệu. Quý khách vui lòng thử lại sau.'
        : await buildReply(plan, result, text);
      const products = productsFromRows(result.rows);
      const next = state.nextState(before, { plan }, productsForState(result.rows));
      const metrics = audit(result.trace, started, semantic.durationMs);
      const aiProvider = semantic.error
        ? 'gemini_text_to_sql_unavailable'
        : semantic.blocked
          ? 'text_to_sql_guardrail'
          : 'gemini_text_to_sql';
      const guardrail = Boolean(semantic.blocked || result.issue || plan.responseMode === 'REFUSE'
        || plan.responseMode === 'CLARIFY');
      const metadata = {
        ...plan,
        textToSql: true,
        generatedSql: textPlan.sql || null,
        conversationState: next,
        aiProvider,
        aiModel: semantic.model || null,
        aiGuardrailApplied: guardrail,
        queryAudit: metrics.queryAudit,
        performance: metrics.performance,
        evidenceValidation: {
          valid: !result.issue,
          reason: semantic.blocked ? 'BLOCKED' : result.issue || (textPlan.sql ? 'TEXT_TO_SQL_VALIDATED' : plan.responseMode)
        },
        ...(imageCategory ? {
          visualCategory: {
            slug: imageCategory.categorySlug,
            name: imageCategory.categoryName,
            confidence: imageCategory.confidence,
            model: imageCategory.model || null
          }
        } : {}),
        ...(products.length ? { recommendedProducts: products } : {})
      };

      const attachment = await saveChatAttachment(image);
      try {
        await AiChatRepository.saveMessage({
          sessionId: session.id,
          senderType: 'USER',
          messageText: text || '[Đã gửi hình ảnh trang phục]',
          attachmentType: attachment ? 'PHOTO_STYLING' : 'NONE',
          attachmentUrl: attachment?.url || null,
          intentDetected: plan.intent
        });
      } catch (error) {
        if (attachment) await fs.unlink(attachment.file).catch(() => {});
        throw error;
      }

      const aiMessageId = await AiChatRepository.saveMessage({
        sessionId: session.id,
        senderType: 'AI_BOT',
        messageText: reply,
        intentDetected: plan.intent,
        metadata
      });
      state.remember(session, next);
      logger.info('[AI Text-to-SQL Audit]', {
        intent: plan.intent,
        provider: aiProvider,
        guardrailApplied: guardrail,
        queryStatus: metrics.evidence[0]?.status || 'NO_QUERY'
      });
      return {
        ...plan,
        sessionCode: session.session_code,
        reply,
        recommendedProduct: products[0] || null,
        recommendedProducts: products,
        coupon: null,
        attachmentUrl: attachment?.url || null,
        aiMessageId,
        aiProvider,
        aiModel: semantic.model || null,
        aiGuardrailApplied: guardrail,
        ...(imageCategory ? {
          visualCategory: {
            slug: imageCategory.categorySlug,
            name: imageCategory.categoryName,
            confidence: imageCategory.confidence,
            model: imageCategory.model || null
          }
        } : {}),
        evidence: metrics.evidence,
        performance: metrics.performance,
        timestamp: new Date().toISOString()
      };
    });

    pendingTurns.set(key, task);
    try { return await task; }
    finally { if (pendingTurns.get(key) === task) pendingTurns.delete(key); }
  }

  static async saveFeedback({ messageId, feedback, note = null, sessionCode, userId = null }) {
    const numericMessageId = Number(messageId);
    const status = String(feedback || '').trim().toUpperCase();
    const code = typeof sessionCode === 'string' ? sessionCode.trim().slice(0, 64) : '';
    if (!Number.isSafeInteger(numericMessageId) || numericMessageId <= 0) {
      throw Object.assign(new Error('Mã câu trả lời AI không hợp lệ.'), { statusCode: 400 });
    }
    if (!['HELPFUL', 'NOT_HELPFUL'].includes(status)) {
      throw Object.assign(new Error('Phản hồi AI không hợp lệ.'), { statusCode: 400 });
    }
    if (!code) {
      throw Object.assign(new Error('Thiếu mã phiên tư vấn AI.'), { statusCode: 400 });
    }
    return AiChatRepository.saveFeedback({
      messageId: numericMessageId,
      feedback: status,
      note: typeof note === 'string' ? note.trim().slice(0, 500) : null,
      sessionCode: code,
      userId
    });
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

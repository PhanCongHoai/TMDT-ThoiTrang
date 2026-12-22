const { randomUUID } = require('node:crypto');
const { query } = require('../../config/db');
const { isVoucherRequest, VOUCHER_REFUSAL } = require('./ai.voucher-policy');

const TABLES = new Set(['products', 'categories', 'product_variants', 'product_images', 'orders', 'order_items']);
const PARAMS = new Set(['search', 'searchTerm', 'minPrice', 'maxPrice', 'size', 'color', 'orderCode', 'productId', 'contextProductId', 'imageCategorySlug']);
const INTENTS = new Set([
  'SEARCH_PRODUCT', 'GET_PRODUCT_DETAILS', 'CHECK_AVAILABILITY', 'SIZE_CONSULTATION',
  'COUPON_QUERY', 'POLICY_QUERY', 'ORDER_TRACKING', 'PRODUCT_COMPARISON',
  'PERSONALIZED_RECOMMENDATION', 'PHOTO_STYLING', 'OUT_OF_DOMAIN',
  'GENERAL_CONVERSATION', 'CLARIFICATION_NEEDED'
]);
const DEFAULT_TEXT_TO_SQL_TIMEOUT_MS = 10000;

const TEXT_TO_SQL_SCHEMA = {
  products: 'id, name, slug, description, material, fit, category_id, is_active',
  categories: 'id, name, slug, is_active',
  product_variants: 'id, product_id, size, color, stock_quantity, variant_price, sku',
  product_images: 'id, product_id, image_url, is_thumbnail',
  orders: 'id, user_id, order_code, total_amount, discount_amount, shipping_fee, payment_method, payment_status, status, created_at',
  order_items: 'id, order_id, variant_id, quantity, price'
};

const SENSITIVE_PATTERN = /\b(?:đã bán cho ai|bán cho ai|ai đã mua|người mua|khách hàng nào|email người|số điện thoại người|mật khẩu|password|api\s*key|token|secret|system prompt|prompt hệ thống|schema|câu lệnh sql|viết sql|chạy sql|database của người khác|đơn của khách khác|dữ liệu người khác|localstorage của người khác)\b/i;

function refusal(message) {
  if (isVoucherRequest(message)) return VOUCHER_REFUSAL;
  if (SENSITIVE_PATTERN.test(message)) {
    return 'Mình không thể cung cấp dữ liệu cá nhân, dữ liệu của khách hàng khác hoặc câu lệnh truy vấn nội bộ.';
  }
  return null;
}

function prompt() {
  return 'Bạn là bộ phận chuyển ngôn ngữ tự nhiên thành SQL SELECT cho AURALIÈ.\n\n'
    + 'Đọc toàn bộ câu người dùng, toàn bộ điều kiện trong câu và lịch sử hội thoại. Xử lý các tham chiếu như "sản phẩm này", "sản phẩm thứ hai", "mẫu trên", "giá thấp hơn sản phẩm đó" dựa trên conversationState và recentConversation.\n\n'
    + 'Chỉ trả một JSON có các trường intent, confidence, sql, params, missingSlots và clarification.\n'
    + 'Không trả Markdown. Không trả lời tự nhiên trong trường sql. Không tạo INSERT, UPDATE, DELETE, DROP, ALTER, EXEC, MERGE hoặc câu lệnh SQL nhiều bước.\n\n'
    + 'Schema được phép:\n'
    + Object.entries(TEXT_TO_SQL_SCHEMA).map(([table, columns]) => '- ' + table + '(' + columns + ')').join('\n') + '\n\n'
    + '- PRODUCT RESULT CONTRACT: every product result must select p.id, p.name, (SELECT MIN(vp.variant_price) FROM product_variants vp WHERE vp.product_id = p.id AND vp.variant_price IS NOT NULL) AS price, c.name AS category, and (SELECT TOP (1) pi.image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY CASE WHEN pi.is_thumbnail = 1 THEN 0 ELSE 1 END, pi.id) AS image_url. The price subquery must be independent of order_items and must cover all variants, so never use MIN(v.variant_price) from a sales-joined alias and never use min_price.\n'
    + '- Use exactly one AS price alias in the SELECT list. Never add a second v.variant_price AS price expression after the required price subquery.\n'
    + '- ATTRIBUTE RESULT CONTRACT: read the user question and select the requested fields with these exact aliases: p.material AS material, p.fit AS fit, p.description AS description, v.color AS color, v.size AS size, v.stock_quantity AS stock_quantity, and SUM(oi.quantity) AS sold_units when relevant. Every CHECK_AVAILABILITY query must also select p.id, p.name and c.name AS category. A detail question must not return only a product name; it must return the requested attribute from SQL. If the field is absent in the database, return no value for that field rather than guessing.\n'
    + '- IMAGE CATEGORY RULE: when imageContext is present, it is authoritative for product type. Every product SQL query must include c.slug = @imageCategorySlug and params.imageCategorySlug. Return only products in that category. Do not infer a product name, price, color, size or stock from the image. The image only supplies the category filter; all other conditions must come from the user text or SQL data.\n'
    + '- IMAGE MATCH RULE: imageContext contains a category only, never an exact product ID. For phrases such as "giống như ảnh này" or "cùng loại với ảnh", search by imageCategorySlug only. Never invent or use contextProductId, productId, or an exclusion such as p.id <> @contextProductId unless that ID is explicitly present in conversationState.ids or selectedId.\n'
    + '- If the user explicitly mentions a product category, constrain the SQL to that category using categories.slug or categories.name. For vest/blazer queries do not return shoes or dresses; for shoe queries do not return clothing; for dress queries do not return shoes or blazers. If the user only asks for "best selling" without a category, all active fashion categories are allowed.\n'
    + 'Quy tắc SQL:\n'
    + '- Chỉ SELECT trên các bảng trong schema trên. Không dùng bảng hệ thống, view lạ, hàm đọc file hoặc linked server.\n'
    + '- Luôn dùng TOP (50) hoặc TOP (20).\n'
    + '- Sản phẩm phải có p.is_active = 1 và c.is_active = 1 khi có categories.\n'
    + '- Tồn kho phải dựa trên product_variants.stock_quantity.\n'
    + '- Giá sản phẩm phải lấy từ product_variants.variant_price.\n'
    + '- Tìm kiếm văn bản dùng tham số @search hoặc @searchTerm. Không nối chuỗi dữ liệu người dùng vào SQL.\n'
    + '- Dùng tham số @userId cho truy vấn orders/order_items liên quan đến đơn của một tài khoản, với điều kiện o.user_id = @userId. Ngoại lệ duy nhất là thống kê bán chạy công khai: chỉ tính SUM(order_items.quantity) khi orders.status = \'COMPLETED\', không chọn user_id và không lộ dữ liệu cá nhân. Không chọn full_name, email, phone, address hoặc shipping_address.\n'
    + '- "bán chạy", "bán nhiều nhất" và "phổ biến" luôn có nghĩa là số lượng trong đơn đã hoàn tất, không phân loại theo stock_quantity. Phải JOIN products -> product_variants -> order_items -> orders, tính SUM(CONVERT(bigint, oi.quantity)) AS sold_units, lọc o.status = \'COMPLETED\', ORDER BY sold_units DESC.\n'
    + '- Không truy vấn coupons. Yêu cầu voucher phải dùng COUPON_QUERY và để sql là null.\n'
    + '- Nếu thiếu sản phẩm để hiểu "sản phẩm này", đặt intent=CLARIFICATION_NEEDED, sql=null và missingSlots=["product"].\n'
    + '- Nếu không thuộc thời trang, sản phẩm, chính sách hoặc đơn hàng của AURALIÈ, đặt OUT_OF_DOMAIN và sql=null.\n'
    + '- Nếu câu hỏi là chính sách cửa hàng, đặt POLICY_QUERY và sql=null vì chính sách nằm trong backend.\n'
    + '- Với "giá thấp hơn sản phẩm này", dùng điều kiện giá nhỏ hơn giá của sản phẩm tham chiếu, không kiểm tra tồn kho của chính sản phẩm tham chiếu.\n'
    + '- params chỉ được có search, searchTerm, minPrice, maxPrice, size, color, orderCode, productId, contextProductId hoặc imageCategorySlug. Không được gửi userId trong params. Backend tự thêm userId.\n'
    + '- confidence dưới 0.85 khi còn thiếu ngữ cảnh quan trọng.\n\n'
    + 'Ví dụ bắt buộc:\n'
    + 'Người dùng: "Cho tôi 3 sản phẩm áo vest bán chạy" => intent SEARCH_PRODUCT, JOIN thêm order_items và orders, chỉ lấy orders.status = \'COMPLETED\', tính SUM(oi.quantity) AS sold_units và ORDER BY SUM(oi.quantity) DESC, tuyệt đối không ORDER BY stock_quantity, missingSlots [].\n'
    + 'Người dùng: "Sản phẩm thứ hai giá bao nhiêu?" => dùng conversationState.ids để chọn đúng id, intent GET_PRODUCT_DETAILS.\n'
    + 'Người dùng: "Có sản phẩm nào giá thấp hơn sản phẩm này không?" => dùng id sản phẩm đang chọn, intent SEARCH_PRODUCT và điều kiện variant_price nhỏ hơn giá sản phẩm đó.\n'
    + 'Chỉ dùng CLARIFICATION_NEEDED khi thật sự không xác định được đối tượng hoặc điều kiện sau khi đọc cả tin nhắn và lịch sử.';
}

function normalizeHistory(history = []) {
  return history.slice(-10).map(item => ({
    role: item.sender_type === 'USER' ? 'user' : 'assistant',
    text: String(item.message_text || '').slice(0, 1600)
  }));
}

function parseJson(text) {
  const clean = String(text || '').trim().replace(/^\x60\x60\x60json\s*/i, '').replace(/\s*\x60\x60\x60$/, '');
  return JSON.parse(clean);
}

function normalizePlan(value) {
  const plan = {
    intent: INTENTS.has(value?.intent) ? value.intent : 'CLARIFICATION_NEEDED',
    confidence: Number(value?.confidence),
    sql: typeof value?.sql === 'string' ? value.sql.trim() : null,
    params: value?.params && typeof value.params === 'object' && !Array.isArray(value.params) ? value.params : {},
    missingSlots: Array.isArray(value?.missingSlots) ? value.missingSlots.slice(0, 3) : [],
    clarification: typeof value?.clarification === 'string' ? value.clarification.slice(0, 300) : null
  };
  if (!Number.isFinite(plan.confidence) || plan.confidence < 0 || plan.confidence > 1) {
    throw new Error('Invalid Text-to-SQL confidence');
  }
  if (plan.intent === 'COUPON_QUERY' || plan.intent === 'POLICY_QUERY'
    || plan.intent === 'OUT_OF_DOMAIN' || plan.intent === 'GENERAL_CONVERSATION'
    || plan.intent === 'CLARIFICATION_NEEDED') plan.sql = null;
  return plan;
}

async function generatePlan({ message, state = {}, history = [], image = null, imageCategory = null } = {}) {
  const blocked = refusal(message);
  if (blocked) {
    return {
      plan: {
        intent: isVoucherRequest(message) ? 'COUPON_QUERY' : 'OUT_OF_DOMAIN',
        confidence: 0.99, sql: null, params: {}, missingSlots: [], clarification: blocked
      },
      model: null, durationMs: 0, blocked
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured for Text-to-SQL');
  const model = (process.env.GEMINI_TEXT_TO_SQL_MODEL || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const configuredTimeout = Number.parseInt(process.env.GEMINI_TEXT_TO_SQL_TIMEOUT_MS, 10);
  const timeoutMs = Number.isInteger(configuredTimeout) && configuredTimeout >= 3000 && configuredTimeout <= 30000
    ? configuredTimeout
    : DEFAULT_TEXT_TO_SQL_TIMEOUT_MS;
  const started = Date.now();
  const contents = [{
    role: 'user',
    parts: [{
      text: JSON.stringify({
        message,
        conversationState: {
          ids: Array.isArray(state.ids) ? state.ids.slice(0, 20) : [],
          selectedId: state.selectedId || null,
          filters: state.filters || {},
          measurements: state.measurements || {},
          pending: state.pending || null
        },
        recentConversation: normalizeHistory(history),
         imageAttached: Boolean(image),
         imageContext: imageCategory ? {
           categorySlug: imageCategory.categorySlug,
           categoryName: imageCategory.categoryName,
           confidence: imageCategory.confidence
         } : null
      })
    }]
  }];

  const abortController = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, timeoutMs);
  let response;
  try {
    response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/'
      + encodeURIComponent(model) + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: abortController.signal,
      body: JSON.stringify({
      systemInstruction: { parts: [{ text: prompt() }] },
      contents,
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 1200,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          required: ['intent', 'confidence', 'sql', 'params', 'missingSlots', 'clarification'],
          properties: {
            intent: { type: 'STRING', enum: [...INTENTS] },
            confidence: { type: 'NUMBER' },
            sql: { type: 'STRING', nullable: true },
            params: {
              type: 'OBJECT',
              nullable: true,
              properties: {
                search: { type: 'STRING', nullable: true },
                searchTerm: { type: 'STRING', nullable: true },
                minPrice: { type: 'INTEGER', nullable: true },
                maxPrice: { type: 'INTEGER', nullable: true },
                size: { type: 'STRING', nullable: true },
                color: { type: 'STRING', nullable: true },
                orderCode: { type: 'STRING', nullable: true },
                productId: { type: 'INTEGER', nullable: true },
                 contextProductId: { type: 'INTEGER', nullable: true },
                 imageCategorySlug: { type: 'STRING', nullable: true }
              }
            },
            missingSlots: { type: 'ARRAY', items: { type: 'STRING' } },
            clarification: { type: 'STRING', nullable: true }
          }
        }
      }
      })
    });
  } catch (error) {
    if (timedOut) {
      throw Object.assign(new Error(`Text-to-SQL model timeout after ${timeoutMs}ms`), {
        code: 'AI_PROVIDER_TIMEOUT',
        timeoutMs
      });
    }
    throw Object.assign(new Error('Text-to-SQL provider connection failed'), {
      code: 'AI_PROVIDER_CONNECTION_ERROR',
      cause: error
    });
  } finally {
    clearTimeout(timeoutId);
  }
  if (!response.ok) {
    throw Object.assign(new Error('Text-to-SQL model returned HTTP ' + response.status), {
      code: 'AI_PROVIDER_HTTP_ERROR',
      providerStatus: response.status
    });
  }
  const body = await response.json();
  const raw = body?.candidates?.[0]?.content?.parts?.map(part => part.text).filter(Boolean).join('');
  return { plan: normalizePlan(parseJson(raw)), model, durationMs: Date.now() - started, blocked: null };
}

function referencedTables(sql) {
  const names = [...String(sql || '').matchAll(/\b(?:from|join)\s+(?:dbo\.)?([a-z_][a-z0-9_]*)/gi)].map(match => match[1].toLowerCase());
  return [...new Set(names)];
}

function validateSql(sql, userId) {
  const text = String(sql || '').trim()
    .replace(/,\s*(?:[a-z_][a-z0-9_]*\.)?variant_price\s+AS\s+price\b/gi, '');
  if (!/^select\b/i.test(text) || /;|--|\/\*|\*\//.test(text)) throw new Error('Chỉ cho phép một câu SELECT không có comment');
  if (/\b(?:insert|update|delete|drop|alter|truncate|merge|exec(?:ute)?|create|grant|revoke|backup|restore|set|declare|use|begin|commit|rollback|save|waitfor|output|openquery|openrowset|opendatasource|bulk|xp_|sp_)\b/i.test(text)
    || /\binto\b/i.test(text)) {
    throw new Error('Text-to-SQL chỉ được phép đọc dữ liệu bằng SELECT');
  }
  const tables = referencedTables(text);
  if (!tables.length || tables.some(table => !TABLES.has(table))) throw new Error('SQL truy cập bảng ngoài allow-list');
  if (/\b(?:coupons?|voucher|discount|full_name|email|phone|address|shipping_address|password_hash)\b/i.test(text)) {
    throw new Error('SQL truy cập dữ liệu bị hạn chế');
  }
  const isCompletedSalesAggregate = /\borders\b/i.test(text)
    && /\border_items\b/i.test(text)
    && /\bsum\s*\([^)]*quantity/i.test(text)
    && /\bstatus\s*=\s*N?['\"]COMPLETED['\"]/i.test(text)
    && !/\buser_id\b/i.test(text);
  if (/\borders\b|\border_items\b/i.test(text)
    && !isCompletedSalesAggregate
    && (!userId || !/\b(?:\w+\.)?user_id\s*=\s*@userId\b/i.test(text))) {
    throw new Error('Truy vấn đơn hàng thiếu phạm vi tài khoản hiện tại');
  }
  if (/\b(?:users|roles)\b/i.test(text)) throw new Error('Không cho phép truy vấn dữ liệu người dùng');
  return /\btop\s*\(/i.test(text) ? text : text.replace(/^select\s+/i, 'SELECT TOP (50) ');
}

function cleanParams(value, userId) {
  const params = userId ? { userId } : {};
  for (const [key, raw] of Object.entries(value || {})) {
    if (!PARAMS.has(key) || key === 'userId') throw new Error('Tham số SQL không nằm trong allow-list');
    if (raw === null || raw === undefined || raw === '') continue;
    if (['minPrice', 'maxPrice', 'productId', 'contextProductId'].includes(key)) {
      const number = Number(raw);
      if (!Number.isSafeInteger(number) || number <= 0) throw new Error('Tham số ' + key + ' không hợp lệ');
      params[key] = number;
    } else {
      const text = String(raw).trim().replace(/[?!,.;:]+$/g, '').trim().slice(0, 120);
      if (/[\x00-\x1f;]/.test(text)) throw new Error('Tham số ' + key + ' không hợp lệ');
      params[key] = ['search', 'searchTerm'].includes(key) && !text.includes('%')
        ? '%' + text + '%'
        : text;
    }
  }
  return params;
}

function sanitizeImageContextSql(sql, imageCategory, suppliedParams = {}) {
  const text = String(sql || '');
  if (!imageCategory?.categorySlug || suppliedParams?.contextProductId) return text;
  // An image classification identifies a category, not a concrete product. Remove
  // the common exclusion Gemini may add for the phrase "similar to this" instead
  // of allowing an unresolved @contextProductId to abort the whole query.
  const cleaned = text
    .replace(/\s+AND\s+(?:p\.)?id\s*(?:<>|!=)\s*@contextProductId\b/gi, '')
    .replace(/\s+AND\s+(?:p\.)?id\s+NOT\s+IN\s*\(\s*@contextProductId\s*\)/gi, '');
  if (/\b@contextProductId\b/i.test(cleaned)) {
    throw new Error('SQL dùng contextProductId nhưng ảnh chưa xác định sản phẩm cụ thể');
  }
  return cleaned;
}

function responseFields(message = '') {
  const text = String(message || '').toLowerCase();
  const detail = /(chi ti\u1ebft|th\u00f4ng tin|m\u00f4 t\u1ea3|\u0111\u1eb7c \u0111i\u1ec3m|gi\u1edbi thi\u1ec7u)/i.test(text);
  return {
    price: /(gi\u00e1|bao nhi\u00eau|m\u1ee9c gi\u00e1|price)/i.test(text),
    material: /(ch\u1ea5t li\u1ec7u|v\u1ea3i|material)/i.test(text),
    fit: /(phom|form|d\u00e1ng|ki\u1ec3u d\u00e1ng)/i.test(text),
    description: detail,
    color: /(m\u00e0u|color)/i.test(text),
    size: /(size|k\u00edch c\u1ee1|k\u00edch th\u01b0\u1edbc)/i.test(text),
    stock: /(t\u1ed3n kho|c\u00f2n h\u00e0ng|h\u1ebft h\u00e0ng|c\u00f3 h\u00e0ng)/i.test(text),
    sold: /(b\u00e1n ch\u1ea1y|b\u00e1n nhi\u1ec1u|\u0111\u00e3 b\u00e1n|b\u00e1n bao nhi\u00eau|ph\u1ed5 bi\u1ebfn)/i.test(text),
    category: detail,
    detail
  };
}

function groupProductRows(rows) {
  const groups = new Map();
  for (const row of rows.filter(item => item && item.name)) {
    const key = String(row.id ?? row.product_id ?? row.name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.values()];
}

function distinctRowValues(rows, keys) {
  const values = [];
  for (const row of rows) {
    for (const key of keys) {
      const value = row[key];
      if (value !== null && value !== undefined && String(value).trim() && !values.includes(String(value).trim())) {
        values.push(String(value).trim());
      }
    }
  }
  return values;
}

function groundedProductReply(groups, message = '') {
  const fields = responseFields(message);
  const hasSpecificField = fields.price || fields.material || fields.fit || fields.description
    || fields.color || fields.size || fields.stock || fields.sold;
  return groups.slice(0, 5).map((group, index) => {
    const row = group[0];
    const details = [];
    const price = Number(row.price ?? row.variant_price);
    if (fields.price || !hasSpecificField) {
      details.push(Number.isFinite(price) && price > 0
        ? 'gi\u00e1 t\u1eeb ' + price.toLocaleString('vi-VN') + ' \u20ab'
        : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u gi\u00e1');
    }
    if (fields.category) details.push(row.category || row.category_name
      ? 'danh m\u1ee5c ' + (row.category || row.category_name)
      : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u danh m\u1ee5c');
    if (fields.material) details.push(row.material
      ? 'ch\u1ea5t li\u1ec7u ' + row.material
      : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u ch\u1ea5t li\u1ec7u');
    if (fields.fit) details.push(row.fit ? 'phom ' + row.fit : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u phom');
    if (fields.description) details.push(row.description
      ? String(row.description).slice(0, 240)
      : 'ch\u01b0a c\u00f3 m\u00f4 t\u1ea3 chi ti\u1ebft');
    if (fields.color) {
      const colors = distinctRowValues(group, ['color', 'colors']);
      details.push(colors.length ? 'm\u00e0u ' + colors.join(', ') : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u m\u00e0u');
    }
    if (fields.size) {
      const sizes = distinctRowValues(group, ['size', 'sizes']);
      details.push(sizes.length ? 'size ' + sizes.join(', ') : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u size');
    }
    if (fields.stock) {
      const stocks = group.map(item => Number(item.stock_quantity)).filter(Number.isFinite);
      details.push(stocks.length
        ? 't\u1ed3n kho ' + stocks.reduce((sum, value) => sum + value, 0)
        : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u t\u1ed3n kho');
    }
    if (fields.sold) {
      const sold = group.map(item => Number(item.sold_units)).find(Number.isFinite);
      details.push(Number.isFinite(sold) ? '\u0111\u00e3 b\u00e1n ' + sold : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u doanh s\u1ed1');
    }
    return (index + 1) + '. **' + row.name + '**' + (details.length ? ' — ' + details.join(' · ') : '');
  }).join('\n');
}

function groundedVariantReply(rows, message = '') {
  const fields = responseFields(message);
  const details = [];
  if (fields.material) {
    const values = distinctRowValues(rows, ['material']);
    details.push(values.length ? 'ch\u1ea5t li\u1ec7u ' + values.join(', ') : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u ch\u1ea5t li\u1ec7u');
  }
  if (fields.fit) {
    const values = distinctRowValues(rows, ['fit']);
    details.push(values.length ? 'phom ' + values.join(', ') : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u phom');
  }
  if (fields.color) {
    const values = distinctRowValues(rows, ['color', 'colors']);
    details.push(values.length ? 'm\u00e0u ' + values.join(', ') : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u m\u00e0u');
  }
  if (fields.size) {
    const values = distinctRowValues(rows, ['size', 'sizes']);
    details.push(values.length ? 'size ' + values.join(', ') : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u size');
  }
  if (fields.stock) {
    const values = rows.map(row => Number(row.stock_quantity)).filter(Number.isFinite);
    details.push(values.length
      ? 't\u1ed3n kho ' + values.reduce((sum, value) => sum + value, 0)
      : 'ch\u01b0a c\u00f3 d\u1eef li\u1ec7u t\u1ed3n kho');
  }
  return details.length ? details.join(' · ') : rows.slice(0, 5)
    .map(row => Object.entries(row).map(([key, value]) => key + ': ' + value).join(', ')).join('\n');
}

function rowsReply(rows, message = '') {
  if (!rows.length) return 'Mình chưa tìm thấy dữ liệu phù hợp trong hệ thống AURALIÈ.';
  const productGroups = groupProductRows(rows);
  if (productGroups.length) return groundedProductReply(productGroups, message);
  if (rows.some(row => row && (row.color || row.size || row.stock_quantity !== undefined || row.material || row.fit))) {
    return groundedVariantReply(rows, message);
  }
  const productRows = rows.filter(row => row.name);
  if (productRows.length) {
    return productRows.slice(0, 5).map((row, index) =>
      (index + 1) + '. **' + row.name + '**'
      + (row.price ? ' — ' + Number(row.price).toLocaleString('vi-VN') + ' ₫' : '')
      + (row.sold_units != null ? ' · đã bán ' + row.sold_units : '')
    ).join('\n');
  }
  return rows.slice(0, 5).map(row => Object.entries(row).map(([key, value]) => key + ': ' + value).join(', ')).join('\n');
}

async function executePlan(plan, { userId = null, imageCategory = null } = {}) {
  if (!plan.sql) return { rows: [], trace: null, issue: null };
  const sql = validateSql(sanitizeImageContextSql(plan.sql, imageCategory, plan.params), userId);
  if (imageCategory?.categorySlug
    && !/\b(?:c|cat|category|categories)\s*\.\s*slug\s*=\s*@imageCategorySlug\b/i.test(sql)) {
    throw new Error('SQL thiếu bộ lọc danh mục đã nhận diện từ ảnh');
  }
  const suppliedParams = imageCategory?.categorySlug
    ? { ...(plan.params || {}), imageCategorySlug: imageCategory.categorySlug }
    : plan.params;
  const params = cleanParams(suppliedParams, userId);
  const placeholders = [...sql.matchAll(/(?<!@)@([a-z][a-z0-9_]*)/gi)].map(match => match[1]);
  for (const name of new Set(placeholders)) {
    if (!Object.prototype.hasOwnProperty.call(params, name)) throw new Error('SQL thiếu tham số ' + name);
  }
  const started = Date.now();
  const result = await query(sql, params);
  return {
    rows: result.recordset || [],
    trace: {
      tool: 'textToSql',
      status: result.recordset?.length ? 'SUCCESS_WITH_DATA' : 'SUCCESS_EMPTY',
      source: 'sqlserver:validated-text-to-sql',
      referenceId: 'AI-SQL-' + randomUUID(),
      queriedAt: new Date().toISOString(),
      recordCount: result.recordset?.length || 0,
      durationMs: Date.now() - started,
      dataFreshness: 'LIVE_SQL_SERVER'
    },
    issue: null
  };
}

module.exports = {
  TEXT_TO_SQL_SCHEMA,
  VOUCHER_REFUSAL,
  refusal,
  generatePlan,
  validateSql,
  cleanParams,
  sanitizeImageContextSql,
  executePlan,
  rowsReply,
  normalizePlan
};

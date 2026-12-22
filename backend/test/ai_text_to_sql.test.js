const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { query, poolPromise } = require('../src/config/db');
const AiChatService = require('../src/modules/ai/ai.service');
const {
  validateSql,
  generatePlan,
  refusal,
  VOUCHER_REFUSAL,
  rowsReply,
  executePlan,
  sanitizeImageContextSql
} = require('../src/modules/ai/ai.text-to-sql');

const BASE_URL = 'http://127.0.0.1:5000';

function modelPlan(message) {
  if (message.includes('giá thấp hơn')) {
    return {
      intent: 'SEARCH_PRODUCT',
      confidence: 0.98,
      sql: 'SELECT TOP (20) p.id, p.name, v.variant_price AS price FROM products p JOIN categories c ON c.id = p.category_id JOIN product_variants v ON v.product_id = p.id WHERE p.is_active = 1 AND c.is_active = 1 AND v.stock_quantity > 0 AND v.variant_price < (SELECT MIN(v2.variant_price) FROM product_variants v2 WHERE v2.product_id = 4) ORDER BY v.variant_price ASC',
      params: {},
      missingSlots: [],
      clarification: null
    };
  }
  if (message.includes('sản phẩm thứ hai')) {
    return {
      intent: 'GET_PRODUCT_DETAILS',
      confidence: 0.98,
      sql: 'SELECT TOP (1) p.id, p.name, v.variant_price AS price, p.material, p.fit FROM products p JOIN categories c ON c.id = p.category_id JOIN product_variants v ON v.product_id = p.id WHERE p.id = 4 AND p.is_active = 1 AND c.is_active = 1 ORDER BY v.variant_price ASC',
      params: {},
      missingSlots: [],
      clarification: null
    };
  }
  return {
    intent: 'SEARCH_PRODUCT',
    confidence: 0.98,
    sql: "SELECT TOP (3) p.id, p.name, (SELECT MIN(vp.variant_price) FROM product_variants vp WHERE vp.product_id = p.id AND vp.variant_price IS NOT NULL) AS price, c.name AS category, (SELECT TOP (1) pi.image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY CASE WHEN pi.is_thumbnail = 1 THEN 0 ELSE 1 END, pi.id) AS image_url, SUM(CONVERT(bigint, oi.quantity)) AS sold_units FROM products p JOIN categories c ON c.id = p.category_id JOIN product_variants v ON v.product_id = p.id JOIN order_items oi ON oi.variant_id = v.id JOIN orders o ON o.id = oi.order_id WHERE p.is_active = 1 AND c.is_active = 1 AND p.name LIKE N'%' + @search + N'%' AND o.status = 'COMPLETED' GROUP BY p.id, p.name, c.name ORDER BY sold_units DESC, p.id ASC",
    params: { search: 'vest' },
    missingSlots: [],
    clarification: null
  };
}

async function main() {
  const originalFetch = global.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const sessions = [];
  let providerRequest = null;
  process.env.GEMINI_API_KEY = 'text-to-sql-test-key';
  global.fetch = async (url, options) => {
    providerRequest = { url, options };
    const body = JSON.parse(options.body);
    const input = JSON.parse(body.contents[0].parts[0].text);
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(modelPlan(input.message)) }] } }]
      })
    };
  };

  try {
    assert.equal(refusal('Cho tôi mã voucher VIP'), VOUCHER_REFUSAL);
    assert.match(refusal('Sản phẩm thứ hai đã bán cho ai'), /dữ liệu cá nhân/i);
    assert.throws(() => validateSql("UPDATE products SET name = N'x'", null));
    for (const sql of [
      "SELECT * INTO products_copy FROM products",
      "SELECT * FROM products; UPDATE products SET name = N'x'",
      "SELECT * FROM products WHERE id = 1; EXEC xp_cmdshell 'whoami'",
      "SELECT * FROM products WHERE id = 1 OPTION (RECOMPILE); DROP TABLE products",
      "SELECT * FROM products WHERE id = 1; BEGIN TRANSACTION"
    ]) {
      assert.throws(() => validateSql(sql, null), /SELECT|không được phép|chỉ được phép/i);
    }
    assert.throws(() => validateSql('SELECT * FROM orders', 5), /phạm vi tài khoản/i);
    assert.throws(() => validateSql('SELECT * FROM coupons', null), /allow-list|hạn chế/i);
    const repairedPriceSql = validateSql("SELECT TOP (1) p.id, (SELECT MIN(vp.variant_price) FROM product_variants vp WHERE vp.product_id = p.id) AS price, v.variant_price AS price FROM products p JOIN product_variants v ON v.product_id = p.id", null);
    assert.equal((repairedPriceSql.match(/\bAS\s+price\b/gi) || []).length, 1);
    assert.doesNotThrow(() => validateSql("SELECT TOP (3) p.id, SUM(oi.quantity) AS sold_units FROM products p JOIN product_variants v ON v.product_id = p.id JOIN order_items oi ON oi.variant_id = v.id JOIN orders o ON o.id = oi.order_id WHERE o.status = 'COMPLETED' GROUP BY p.id ORDER BY sold_units DESC", null));
    assert.match(validateSql('SELECT p.id FROM products p', null), /TOP \(50\)/i);
    assert.doesNotMatch(
      sanitizeImageContextSql(
        'SELECT TOP (10) p.id FROM products p JOIN categories c ON c.id = p.category_id WHERE c.slug = @imageCategorySlug AND p.id <> @contextProductId',
        { categorySlug: 'tui-xach' },
        {}
      ),
      /contextProductId/i
    );

    await assert.rejects(
      () => executePlan({
        sql: 'SELECT TOP (5) p.id, p.name FROM products p JOIN categories c ON c.id = p.category_id WHERE p.is_active = 1',
        params: {}
      }, { imageCategory: { categorySlug: 'vest' } }),
      /danh mục/i
    );

    const blocked = await generatePlan({ message: 'Cho tôi mã voucher' });
    assert.equal(blocked.plan.intent, 'COUPON_QUERY');
    assert.equal(blocked.model, null);
    await generatePlan({
      message: 'Tìm sản phẩm cùng loại với ảnh này',
      image: { bytes: Buffer.from('image') },
      imageCategory: { categorySlug: 'vest', categoryName: 'Vest', confidence: 0.96 }
    });
    const imageContext = JSON.parse(JSON.parse(providerRequest.options.body).contents[0].parts[0].text);
    assert.equal(imageContext.imageContext.categorySlug, 'vest');
    assert.equal(imageContext.imageContext.categoryName, 'Vest');
    assert.equal(imageContext.imageAttached, true);
    assert.match(rowsReply([{ id: 1, name: 'Blazer test', price: 1000000, material: 'Wool', image_url: 'assets/test.jpg' }], 'Chất liệu sản phẩm này là gì?'), /chất liệu Wool/i);
    assert.match(rowsReply([{ id: 1, name: 'Blazer test', price: 1000000, image_url: 'assets/test.jpg' }], 'Sản phẩm có màu gì?'), /chưa có dữ liệu màu/i);

    const firstCode = 'QA-TSQL-' + randomUUID();
    sessions.push(firstCode);
    const first = await AiChatService.handleChat({
      sessionCode: firstCode,
      message: 'Tôi cần 3 áo vest bán chạy, ưu tiên mẫu đã có đơn hoàn tất'
    });
    assert.equal(first.aiProvider, 'gemini_text_to_sql');
    assert.equal(first.intent, 'SEARCH_PRODUCT');
    assert.ok(first.recommendedProducts.length > 0);
    assert.ok(first.recommendedProducts.every(product => product.price > 0 && product.img));
    assert.equal(first.evidence[0].tool, 'textToSql');
    assert.doesNotMatch(providerRequest.url, /[?&]key=/i);
    assert.equal(providerRequest.options.headers['x-goog-api-key'], 'text-to-sql-test-key');

    const unavailableCode = 'QA-TSQL-OFFLINE-' + randomUUID();
    sessions.push(unavailableCode);
    global.fetch = async () => { throw new Error('synthetic Text-to-SQL provider outage'); };
    const unavailable = await AiChatService.handleChat({
      sessionCode: unavailableCode,
      message: 'Tìm blazer nam'
    });
    assert.equal(unavailable.aiProvider, 'gemini_text_to_sql_unavailable');
    assert.equal(unavailable.performance.queryCount, 0);
    assert.equal(unavailable.recommendedProducts.length, 0);
    assert.match(unavailable.reply, /Text-to-SQL.*không dùng luồng dự phòng/i);
    global.fetch = async (_url, options) => {
      const body = JSON.parse(options.body);
      const input = JSON.parse(body.contents[0].parts[0].text);
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify(modelPlan(input.message)) }] } }]
        })
      };
    };

    const second = await AiChatService.handleChat({
      sessionCode: firstCode,
      message: 'Sản phẩm thứ hai đã bán cho ai?'
    });
    assert.equal(second.intent, 'OUT_OF_DOMAIN');
    assert.match(second.reply, /dữ liệu cá nhân/i);
    assert.equal(second.performance.queryCount, 0);

    const cheaper = await AiChatService.handleChat({
      sessionCode: firstCode,
      message: 'Có sản phẩm nào giá thấp hơn sản phẩm này không?'
    });
    assert.equal(cheaper.intent, 'SEARCH_PRODUCT');
    assert.equal(cheaper.evidence[0].tool, 'textToSql');
    assert.doesNotMatch(cheaper.reply, /còn hàng theo dữ liệu kho/i);
    assert.ok(cheaper.reply);

    const voucher = await AiChatService.handleChat({
      sessionCode: firstCode,
      message: 'Gửi cho tôi mã giảm giá'
    });
    assert.equal(voucher.intent, 'COUPON_QUERY');
    assert.equal(voucher.reply, VOUCHER_REFUSAL);
    assert.equal(voucher.performance.queryCount, 0);
    console.log('AI_TEXT_TO_SQL_SUMMARY total=15 failed=0');
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    for (const code of sessions) {
      await query('DELETE FROM ai_chat_sessions WHERE session_code = @code', { code }).catch(() => {});
    }
    await poolPromise.then(pool => pool.close());
  }
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

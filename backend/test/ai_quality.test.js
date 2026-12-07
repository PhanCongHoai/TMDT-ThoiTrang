const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { query, poolPromise } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');
const AiChatRepository = require('../src/modules/ai/ai.repository');
const AiChatService = require('../src/modules/ai/ai.service');

const BASE_URL = 'http://127.0.0.1:5000';

async function main() {
  const sessionCode = `TEST-AI-QUALITY-${Date.now()}`;
  const originalFetch = global.fetch;
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  let sessionId = null;

  try {
    // Quality guard: a category-specific query with no matching stock must not
    // fall back to an unrelated bestseller or product card.
    const geminiRequests = [];
    const mockReplies = [
      'Quý khách có thể chọn Blazer Tailored thay thế.',
      'Quý khách nên xem một mẫu đầm dự tiệc đang rất được yêu thích.',
      'Với thông số này, Quý khách nên chọn Size S.',
      'Đơn AUR-FAKE-999 đang trên đường giao.',
      'Mã giảm giá đặc biệt của bạn là FAKE2026.'
    ];
    process.env.GEMINI_API_KEY = 'test-only-mock-key';
    global.fetch = async (_url, options) => {
      geminiRequests.push(JSON.parse(options.body));
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: mockReplies[geminiRequests.length - 1] || mockReplies[0] }] } }]
        })
      };
    };

    const aiResult = await AiChatService.handleChat({
      sessionCode,
      message: 'Quần tây nam còn hàng không?'
    });
    assert.equal(aiResult.aiProvider, 'gemini');
    assert.equal(aiResult.recommendedProducts.length, 0);
    assert.equal(aiResult.aiGuardrailApplied, true);
    assert.match(aiResult.reply, /chưa có sản phẩm/i);
    assert.equal(geminiRequests.length, 1);
    const systemPrompt = geminiRequests[0].systemInstruction.parts[0].text;
    assert.match(systemPrompt, /quan-tay-au/);
    assert.match(systemPrompt, /Sản phẩm hiện có trong kho/);
    console.log('PASS AI category guard keeps unrelated products out of no-match answers');

    const vestProducts = await AiChatRepository.findMatchingProducts({ categorySlugs: ['vest-blazer'], limit: 4 });
    assert.ok(vestProducts.length > 0, 'The database must contain an in-stock vest/blazer product for this guard test');
    const matchedResult = await AiChatService.handleChat({
      sessionCode,
      message: 'Shop có bán blazer không?'
    });
    assert.equal(matchedResult.aiGuardrailApplied, true);
    assert.match(matchedResult.reply, /đang có mẫu phù hợp và còn hàng/i);
    assert.ok(matchedResult.recommendedProducts.length > 0);
    assert.match(geminiRequests[1].systemInstruction.parts[0].text, /Quần tây nam còn hàng không/);
    assert.match(geminiRequests[1].systemInstruction.parts[0].text, /Tồn kho/);
    console.log('PASS AI category guard replaces unrelated text even when matching products exist');

    const sizeResult = await AiChatService.handleChat({
      sessionCode,
      message: 'Mình cao 1m62 nặng 52kg, mặc size gì?'
    });
    assert.equal(sizeResult.aiGuardrailApplied, true);
    assert.match(sizeResult.reply, /Size M/);
    console.log('PASS AI size guard prioritizes deterministic size calculation');

    const guestOrderResult = await AiChatService.handleChat({
      sessionCode,
      message: 'Kiểm tra đơn hàng của tôi'
    });
    assert.equal(guestOrderResult.aiGuardrailApplied, true);
    assert.match(guestOrderResult.reply, /(đăng nhập|Tra cứu đơn hàng)/i);
    assert.doesNotMatch(guestOrderResult.reply, /AUR-FAKE-999/);
    console.log('PASS AI order guard prevents fabricated guest order status');

    const couponResult = await AiChatService.handleChat({
      sessionCode,
      message: 'Cho mình mã giảm giá VIP'
    });
    assert.equal(couponResult.aiGuardrailApplied, true);
    assert.doesNotMatch(couponResult.reply, /FAKE2026/);
    console.log('PASS AI coupon guard prevents fabricated discount codes');

    const couponOrderResult = await AiChatService.handleChat({
      sessionCode,
      message: 'Cho mình mã giảm giá cho đơn hàng'
    });
    assert.equal(couponOrderResult.intent, 'COUPON_REQUEST');
    const shippingResult = await AiChatService.handleChat({
      sessionCode,
      message: 'Phí vận chuyển của shop bao nhiêu?'
    });
    assert.notEqual(shippingResult.intent, 'ORDER_TRACKING');
    console.log('PASS AI intent detection separates coupon/shipping questions from order tracking');

    global.fetch = originalFetch;
    const session = await AiChatRepository.getHistory(sessionCode, { includeClosed: true });
    sessionId = session.session.id;
    assert.ok(session.messages.some(item => item.sender_type === 'AI_BOT' && item.metadata?.aiGuardrailApplied === true));
    const metadataCheck = (await query(
      "SELECT TOP 5 id, metadata_json, JSON_VALUE(metadata_json, '$.aiGuardrailApplied') AS guardrail_value FROM ai_chat_messages WHERE session_id = @sessionId AND sender_type = 'AI_BOT' ORDER BY id DESC",
      { sessionId }
    )).recordset;
    assert.ok(metadataCheck.some(row => row.guardrail_value === 'true'));

    const admin = (await query(
      "SELECT TOP 1 u.id, u.email, u.full_name FROM users u JOIN roles r ON r.id = u.role_id WHERE r.role_name = 'ADMIN' AND COALESCE(u.is_active, 1) = 1 ORDER BY u.id"
    )).recordset[0];
    assert.ok(admin, 'An active admin is required for the report API test');

    const adminToken = jwt.sign({
      id: admin.id,
      email: admin.email,
      role: 'ADMIN',
      fullName: admin.full_name
    }, JWT_SECRET, { expiresIn: '5m' });

    const botMessage = (await query(
      "SELECT TOP 1 id FROM ai_chat_messages WHERE session_id = @sessionId AND sender_type = 'AI_BOT' ORDER BY id DESC",
      { sessionId }
    )).recordset[0];
    const feedbackResponse = await fetch(`${BASE_URL}/api/v1/ai/chat/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messageId: botMessage.id,
        feedback: 'NOT_HELPFUL',
        note: 'Test quality report row',
        sessionCode
      })
    });
    const feedbackJson = await feedbackResponse.json();
    assert.equal(feedbackResponse.status, 200);
    assert.equal(feedbackJson.status, 'success');

    const reportResponse = await fetch(`${BASE_URL}/api/v1/admin/reports/ai-feedback?feedback=NOT_HELPFUL&limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const reportJson = await reportResponse.json();
    assert.equal(reportResponse.status, 200);
    assert.equal(reportJson.status, 'success');
    assert.ok(Number(reportJson.data.summary.notHelpfulCount) >= 1);
    assert.ok(Number(reportJson.data.summary.guardrailCount) >= 1);
    assert.ok(reportJson.data.items.some(item => Number(item.message_id) === Number(botMessage.id)));
    console.log('PASS admin AI quality report returns feedback summary and offending conversation');
  } finally {
    global.fetch = originalFetch;
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;
    if (sessionId) {
      await query('DELETE FROM ai_chat_sessions WHERE id = @sessionId', { sessionId }).catch(() => {});
    }
    await poolPromise.then(pool => pool.close());
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

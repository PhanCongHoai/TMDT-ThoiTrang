const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const AiChatService = require('../src/modules/ai/ai.service');
const { query, poolPromise } = require('../src/config/db');

const cases = [
  ['F01', 'Chính sách đổi trả của shop thế nào?', /30 ngày|đổi size|đổi trả/i],
  ['F02', 'Tôi muốn hoàn tiền, quy trình ra sao?', /thủ công|duyệt|chuyển khoản/i],
  ['F03', 'Phí vận chuyển là bao nhiêu?', /miễn|vận chuyển/i],
  ['F04', 'Shop giao hàng trong bao lâu?', /2 giờ|24.?48|giao hàng/i],
  ['F05', 'Shop hỗ trợ những phương thức thanh toán nào?', /thanh toán|sepay/i],
  ['F06', 'Sản phẩm có được bảo hành không?', /12 tháng|bảo hành/i],
  ['F07', 'Tôi đọc thấy shop cho đổi trong 30 ngày, có đúng không?', /30 ngày/i],
  ['F10', 'Tôi muốn ngoại lệ hoàn tiền vì lý do cá nhân.', /hoàn tiền|chính sách|duyệt/i]
];

async function main() {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  const sessions = [];
  try {
    for (const [id, message, expected] of cases) {
      const sessionCode = `AI-POLICY-QA-${crypto.randomUUID()}`;
      sessions.push(sessionCode);
      const result = await AiChatService.handleChat({
        sessionCode,
        message,
        channel: 'AI_POLICY_GROUNDED_TEST'
      });
      assert.equal(result.intent, 'POLICY_QUERY', `${id}: intent must be POLICY_QUERY`);
      assert.match(result.reply, expected, `${id}: policy reply must contain approved policy content`);
      assert.match(result.reply, /sourcePage|\.html/i, `${id}: reply should expose the relevant footer policy page`);
      console.log(`PASS ${id} ${result.aiProvider} ${result.reply.replace(/\s+/g, ' ').slice(0, 160)}`);
    }
    console.log(`AI_POLICY_SUMMARY total=${cases.length} failed=0`);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    for (const sessionCode of sessions) {
      await query('DELETE FROM ai_chat_sessions WHERE session_code = @sessionCode', { sessionCode }).catch(() => {});
    }
    await poolPromise.then(pool => pool.close());
  }
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

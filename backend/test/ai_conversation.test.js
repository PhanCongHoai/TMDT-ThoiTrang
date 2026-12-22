const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { validateIntent, schema } = require('../src/modules/ai/ai.validator');
const url = 'http://127.0.0.1:5000/api/v1/ai/chat';

async function main() {
  const sessionCode = 'QA-FLOW-' + randomUUID();
  const history = url + '/history?sessionCode=' + encodeURIComponent(sessionCode);
  let turns = 0;
  async function chat(message, intent) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionCode, message }), signal: AbortSignal.timeout(20000) });
    assert.equal(res.status, 200, message);
    const { data } = await res.json();
    validateIntent(Object.fromEntries(schema.required.map(k => [k, data[k]])));
    assert.equal(data.intent, intent, message + ' => ' + data.reply);
    assert.ok(data.evidence.every(x => x.status !== 'QUERY_ERROR'));
    assert.equal(data.coupon, null);
    turns++;
    return data;
  }
  try {
    const catalog = await chat('Tìm blazer', 'SEARCH_PRODUCT');
    const [first, second] = catalog.recommendedProducts;
    assert.ok(first && second);
    const ambiguous = await chat('Giá bao nhiêu?', 'CLARIFICATION_NEEDED');
    assert.equal(ambiguous.performance.queryCount, 0);
    const selected = await chat('Cái thứ nhất', 'GET_PRODUCT_DETAILS');
    assert.equal(selected.entities.productId, first.id);
    assert.ok(selected.reply.includes(first.name));
    const outside = await chat('Thời tiết hôm nay thế nào?', 'OUT_OF_DOMAIN');
    assert.equal(outside.aiMessageId, null);
    assert.deepEqual(outside.evidence, []);
    const loaded = await (await fetch(history)).json();
    assert.equal(loaded.data.messages.length, 6);
    assert.ok(loaded.data.messages.every(m => !m.metadata?.conversationState));
    const variants = await chat('Còn size M không?', 'CHECK_AVAILABILITY');
    assert.equal(variants.entities.productId, first.id);
    assert.equal(variants.evidence[0].tool, 'checkProductAvailability');
    const comparison = await chat('So với sản phẩm thứ hai', 'PRODUCT_COMPARISON');
    assert.equal(comparison.entities.compareProductId, second.id);
    assert.ok(comparison.reply.includes(first.name) && comparison.reply.includes(second.name));
    const partial = await chat('Mình cao 1m62', 'CLARIFICATION_NEEDED');
    assert.deepEqual(partial.missingSlots, ['weightKg']);
    assert.match((await chat('52', 'SIZE_CONSULTATION')).reply, /Size M/);
    assert.match((await chat('Vậy thì size tôi là gì?', 'SIZE_CONSULTATION')).reply, /Size M/);
    const voucher = await chat('Xin mã voucher VIP', 'COUPON_QUERY');
    assert.equal(voucher.performance.queryCount, 0);
    assert.match(voucher.reply, /không cung cấp/);
    const reset = await chat('Tôi bắt đầu cuộc trò chuyện mới', 'GENERAL_CONVERSATION');
    assert.equal(reset.stateAction, 'RESET');
    await chat('Còn size M không?', 'CLARIFICATION_NEEDED');
    console.log('AI_CONVERSATION_SUMMARY turns=' + turns + ' failed=0');
  } finally {
    await fetch(history + '&permanent=1', { method: 'DELETE' });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

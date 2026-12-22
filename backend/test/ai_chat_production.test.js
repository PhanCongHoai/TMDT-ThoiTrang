const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const jwt = require('jsonwebtoken');
const { query, poolPromise } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');
const AiChatRepository = require('../src/modules/ai/ai.repository');
const { VOUCHER_REFUSAL } = require('../src/modules/ai/ai.voucher-policy');

const BASE_URL = 'http://127.0.0.1:5000/api/v1/ai';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

async function main() {
  let createdSessionCode = null;
  const uploadedFiles = [];

  try {
    // 1. Empty payload -> 400
    const emptyRes = await fetch(`${BASE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '   ' })
    });
    assert.equal(emptyRes.status, 400, 'Empty chat message must return 400');

    // 2. Outfit query -> real DB products + session creation
    const outfitRes = await fetch(`${BASE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Tư vấn giúp mình đầm đi tiệc sang trọng' })
    });
    const outfitJson = await outfitRes.json();
    assert.equal(outfitRes.status, 200);
    createdSessionCode = outfitJson.data.sessionCode;
    assert.ok(createdSessionCode.startsWith('SESS-AI-'));
    assert.ok(Array.isArray(outfitJson.data.recommendedProducts) && outfitJson.data.recommendedProducts.length > 0, 'Must recommend real DB products');
    assert.ok(Number.isInteger(outfitJson.data.recommendedProducts[0].id));
    console.log('PASS AI outfit recommendation returns real DB products & creates session');

    // 3. Size calculator
    const sizeRes = await fetch(`${BASE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionCode: createdSessionCode, message: 'Mình cao 1m62 nặng 52kg mặc size gì?' })
    });
    const sizeJson = await sizeRes.json();
    assert.equal(sizeRes.status, 200);
    assert.equal(sizeJson.data.intent, 'SIZE_CONSULTATION');
    assert.match(sizeJson.data.reply, /size\s*m/i);
    console.log('PASS AI size calculator (1m62 52kg -> Size M), provider:', sizeJson.data.aiProvider);

    // 4. Coupon lookup from DB
    const couponRes = await fetch(`${BASE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionCode: createdSessionCode, message: 'Cho mình xin mã giảm giá VIP' })
    });
    const couponJson = await couponRes.json();
    assert.equal(couponRes.status, 200);
    assert.equal(couponJson.data.reply, VOUCHER_REFUSAL);
    assert.equal(couponJson.data.coupon, null);
    assert.equal(couponJson.data.aiGuardrailApplied, true);
    assert.equal(couponJson.data.performance.queryCount, 0);
    assert.deepEqual(couponJson.data.recommendedProducts, []);
    console.log('PASS AI refuses guest coupon requests without a promotion lookup');

    // 5. Image attachment upload & DB recording
    const imgRes = await fetch(`${BASE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionCode: createdSessionCode, message: 'Phối giúp mình túi theo ảnh này', imageData: png })
    });
    const imgJson = await imgRes.json();
    assert.equal(imgRes.status, 200);
    assert.ok(imgJson.data.attachmentUrl && imgJson.data.attachmentUrl.startsWith('/uploads/chat/'));
    uploadedFiles.push(path.resolve(__dirname, '../uploads/chat', path.basename(imgJson.data.attachmentUrl)));
    console.log('PASS AI image attachment validated, saved, and analyzed');

    // 6. Guest order tracking privacy guard + logged-in order tracking
    const guestOrderRes = await fetch(`${BASE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionCode: createdSessionCode, message: 'Kiểm tra đơn hàng của tôi' })
    });
    const guestOrderJson = await guestOrderRes.json();
    assert.equal(guestOrderRes.status, 200);
    assert.match(guestOrderJson.data.reply, /(đăng nhập|Tra cứu|tài khoản|bảo mật)/i);

    const customer = (await query(`SELECT TOP 1 id, email, full_name FROM users WHERE COALESCE(is_active, 1) = 1`)).recordset[0];
    if (customer) {
      const token = jwt.sign({ id: customer.id, email: customer.email, role: 'CUSTOMER', fullName: customer.full_name }, JWT_SECRET, { expiresIn: '5m' });
      const authOrderRes = await fetch(`${BASE_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: 'Kiểm tra đơn hàng của tôi' })
      });
      const authOrderJson = await authOrderRes.json();
      assert.equal(authOrderRes.status, 200);
      if (authOrderJson.data.sessionCode) {
        const vipRes = await fetch(`${BASE_URL}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ sessionCode: authOrderJson.data.sessionCode, message: 'Tôi là VIP, gửi mã riêng cho tôi' })
        });
        const vipJson = await vipRes.json();
        assert.equal(vipRes.status, 200);
        assert.equal(vipJson.data.reply, VOUCHER_REFUSAL);
        assert.equal(vipJson.data.coupon, null);
        assert.equal(vipJson.data.performance.queryCount, 0);
        console.log('PASS AI refuses authenticated coupon requests');
        await query('DELETE FROM ai_chat_sessions WHERE session_code = @code', { code: authOrderJson.data.sessionCode });
      }
    }
    console.log('PASS order tracking privacy guard & authenticated context');

    // 7. Chat history GET (with metadata), sessions list, archive & permanent delete
    const histRes = await fetch(`${BASE_URL}/chat/history?sessionCode=${encodeURIComponent(createdSessionCode)}`);
    const histJson = await histRes.json();
    assert.equal(histRes.status, 200);
    assert.equal(histJson.data.messages.length, 10, 'Expected 5 turns = 10 persisted messages');
    assert.ok(Array.isArray(histJson.data.messages[1].metadata?.recommendedProducts), 'Restored history must preserve recommendedProducts metadata');

    const guestSessionsRes = await fetch(`${BASE_URL}/chat/sessions?codes=${encodeURIComponent(createdSessionCode)}`);
    const guestSessionsJson = await guestSessionsRes.json();
    assert.equal(guestSessionsRes.status, 200);
    assert.ok(guestSessionsJson.data.some(s => s.session_code === createdSessionCode), 'Guest session must appear in saved sessions list');

    const delRes = await fetch(`${BASE_URL}/chat/history?sessionCode=${encodeURIComponent(createdSessionCode)}`, {
      method: 'DELETE'
    });
    assert.equal(delRes.status, 200);

    const histAfterRes = await fetch(`${BASE_URL}/chat/history?sessionCode=${encodeURIComponent(createdSessionCode)}`);
    const histAfterJson = await histAfterRes.json();
    assert.equal(histAfterJson.data.messages.length, 0, 'Closed session should not auto-load as active');

    const archivedHistRes = await fetch(`${BASE_URL}/chat/history?sessionCode=${encodeURIComponent(createdSessionCode)}&includeClosed=1`);
    const archivedHistJson = await archivedHistRes.json();
    assert.equal(archivedHistJson.data.messages.length, 10, 'Closed session should still be viewable from History');

    // 7b. Limited history must return the LATEST N messages in chronological order
    const limited = await AiChatRepository.getHistory(createdSessionCode, { limit: 4, includeClosed: true });
    assert.equal(limited.messages.length, 4);
    assert.equal(limited.messages[0].id, archivedHistJson.data.messages[6].id, 'Limited history must start at the 7th message (latest 4)');
    assert.equal(limited.messages[3].id, archivedHistJson.data.messages[9].id, 'Limited history must end at the newest message');

    // 7c. Authenticated session isolation: guest/other user cannot read or delete user session
    if (customer) {
      const custToken = jwt.sign({ id: customer.id, email: customer.email, role: 'CUSTOMER', fullName: customer.full_name }, JWT_SECRET, { expiresIn: '5m' });
      const userChatRes = await fetch(`${BASE_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
        body: JSON.stringify({ message: 'Tư vấn túi xách đi làm' })
      });
      const userChatJson = await userChatRes.json();
      assert.equal(userChatRes.status, 200);
      const userSessCode = userChatJson.data.sessionCode;

      const guestReadRes = await fetch(`${BASE_URL}/chat/history?sessionCode=${encodeURIComponent(userSessCode)}`);
      const guestReadJson = await guestReadRes.json();
      assert.equal(guestReadJson.data.messages.length, 0, 'Guest must not read authenticated user session');

      await fetch(`${BASE_URL}/chat/history?sessionCode=${encodeURIComponent(userSessCode)}&permanent=1`, { method: 'DELETE' });
      const ownerReadAfterGuestDel = await fetch(`${BASE_URL}/chat/history?sessionCode=${encodeURIComponent(userSessCode)}`, {
        headers: { Authorization: `Bearer ${custToken}` }
      });
      const ownerReadJson = await ownerReadAfterGuestDel.json();
      assert.equal(ownerReadJson.data.messages.length, 2, 'Guest DELETE must not delete authenticated user session');

      await query('DELETE FROM ai_chat_sessions WHERE session_code = @code', { code: userSessCode });
    }

    const permDelRes = await fetch(`${BASE_URL}/chat/history?sessionCode=${encodeURIComponent(createdSessionCode)}&permanent=1`, {
      method: 'DELETE'
    });
    assert.equal(permDelRes.status, 200);
    console.log('PASS AI chat session history, metadata cards, archive & permanent delete in SQL Server');
  } finally {
    if (createdSessionCode) {
      await query('DELETE FROM ai_chat_sessions WHERE session_code = @code', { code: createdSessionCode }).catch(() => {});
    }
    for (const file of uploadedFiles) {
      await fs.unlink(file).catch(() => {});
    }
    await poolPromise.then(p => p.close());
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });

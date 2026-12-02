const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { query, poolPromise } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');

const BASE_URL = 'http://127.0.0.1:5000/api/v1';

async function main() {
  const adminRow = (await query(`
    SELECT TOP 1 u.id, u.email, u.full_name
    FROM users u
    JOIN roles r ON u.role_id = r.id
    WHERE r.role_name = 'ADMIN' AND COALESCE(u.is_active, 1) = 1
  `)).recordset[0];
  assert.ok(adminRow, 'Expected at least 1 active ADMIN user in DB');

  const adminToken = jwt.sign(
    { id: adminRow.id, email: adminRow.email, role: 'ADMIN', fullName: adminRow.full_name },
    JWT_SECRET,
    { expiresIn: '10m' }
  );
  const adminHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` };

  let testUserId = null;
  const testEmail = `prod.cust.${Date.now()}@auralie.local`;

  try {
    // 1. RBAC & removed endpoints checks
    const unauthRes = await fetch(`${BASE_URL}/users`);
    assert.equal(unauthRes.status, 401, 'Unauthenticated GET /users must return 401');

    const removedAddRes = await fetch(`${BASE_URL}/users`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ fullName: 'Removed', email: testEmail, password: 'Password123@' })
    });
    assert.equal(removedAddRes.status, 404, 'Removed POST /users must return 404');

    const removedPromoRes = await fetch(`${BASE_URL}/users/promotions/send`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ targetTier: 'ALL', subject: 'Hi', title: 'Hi', content: 'Hello' })
    });
    assert.equal(removedPromoRes.status, 404, 'Removed POST /users/promotions/send must return 404');
    console.log('PASS RBAC & removed endpoints (POST /users, /users/promotions/send -> 404)');

    // 2. Register customer via /auth/register & verify CUSTOMER 403 RBAC
    const regRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: "Nguyễn O'Neil Production Test",
        email: testEmail,
        password: 'Password123@',
        phone: '0909123456',
        address: 'Quận 1, TP.HCM'
      })
    });
    const regJson = await regRes.json();
    assert.equal(regRes.status, 201, `Expected 201, got ${regRes.status}: ${JSON.stringify(regJson)}`);
    testUserId = regJson.data.id;
    const customerToken = regJson.token;

    // Upgrade to GOLD so tier filter test works
    const setGoldRes = await fetch(`${BASE_URL}/users/${testUserId}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ vipTier: 'GOLD', roleName: 'CUSTOMER', reason: 'Khởi tạo hạng kiểm thử' })
    });
    assert.equal(setGoldRes.status, 200);

    const custListRes = await fetch(`${BASE_URL}/users`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(custListRes.status, 403, 'Customer calling GET /users must get 403');
    console.log('PASS user registration, GOLD tier update, and CUSTOMER 403 RBAC');

    // 4. Server-side pagination + filtering
    const pageRes = await fetch(
      `${BASE_URL}/users?page=1&limit=5&search=${encodeURIComponent(testEmail)}&tier=GOLD&status=ACTIVE`,
      { headers: adminHeaders }
    );
    const pageJson = await pageRes.json();
    assert.equal(pageRes.status, 200);
    assert.equal(pageJson.data.length, 1);
    assert.equal(pageJson.data[0].id, testUserId);
    assert.equal(pageJson.pagination.total, 1);
    console.log('PASS server-side pagination and tier/status/search filters');

    // 5. Update membership floor with reason -> membership_history
    const updRes = await fetch(`${BASE_URL}/users/${testUserId}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ vipTier: 'VIP', roleName: 'CUSTOMER', reason: 'Nâng hạng VIP kiểm thử production' })
    });
    const updJson = await updRes.json();
    assert.equal(updRes.status, 200);
    assert.equal(updJson.data.vip_tier, 'VIP');

    // 6. Lock account validation & enforcement
    const noReasonLock = await fetch(`${BASE_URL}/users/${testUserId}/status`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isActive: false, reason: '  ' })
    });
    assert.equal(noReasonLock.status, 400, 'Locking without reason must fail with 400');

    const selfLock = await fetch(`${BASE_URL}/users/${adminRow.id}/status`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isActive: false, reason: 'Self lock check' })
    });
    assert.equal(selfLock.status, 400, 'Admin cannot self-lock');

    const lockRes = await fetch(`${BASE_URL}/users/${testUserId}/status`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isActive: false, reason: 'Vi phạm chính sách đặt đơn ảo kiểm thử' })
    });
    const lockJson = await lockRes.json();
    assert.equal(lockRes.status, 200);
    assert.equal(Boolean(lockJson.data.is_active), false);
    assert.equal(lockJson.data.locked_reason, 'Vi phạm chính sách đặt đơn ảo kiểm thử');

    // Existing token blocked (401) + new login blocked (403 with reason)
    const blockedProfile = await fetch(`${BASE_URL}/users/profile`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(blockedProfile.status, 401, 'Locked user existing token must be rejected with 401');

    const blockedLogin = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'Password123@' })
    });
    const blockedLoginJson = await blockedLogin.json();
    assert.equal(blockedLogin.status, 403, 'Locked user login must be rejected with 403');
    assert.ok(blockedLoginJson.message.includes('Vi phạm chính sách đặt đơn ảo kiểm thử'));

    // Profile details (admin) includes membershipHistory & statusHistory
    const profileAdminRes = await fetch(`${BASE_URL}/users/profile?userId=${testUserId}`, {
      headers: adminHeaders
    });
    const profileAdminJson = await profileAdminRes.json();
    assert.equal(profileAdminRes.status, 200);
    assert.ok(profileAdminJson.data.membershipHistory.length >= 2);
    assert.equal(profileAdminJson.data.statusHistory[0].action, 'LOCKED');
    console.log('PASS lock account with mandatory reason, history audit, token revocation (401), and login block (403)');

    // 7. Unlock account
    const unlockRes = await fetch(`${BASE_URL}/users/${testUserId}/status`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isActive: true, reason: 'Đã xác minh hoàn tất' })
    });
    const unlockJson = await unlockRes.json();
    assert.equal(unlockRes.status, 200);
    assert.equal(Boolean(unlockJson.data.is_active), true);
    assert.equal(unlockJson.data.locked_reason, null);

    const reLoginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'Password123@' })
    });
    assert.equal(reLoginRes.status, 200, 'Unlocked user must be able to login again');
    console.log('PASS unlock account restores login access cleanly');

    // 8. DELETE disabled (405)
    const delRes = await fetch(`${BASE_URL}/users/${testUserId}`, {
      method: 'DELETE',
      headers: adminHeaders
    });
    assert.equal(delRes.status, 405, 'Hard DELETE /users/:id must return 405');
    console.log('PASS hard delete disabled (405)');
  } finally {
    if (testUserId) {
      await query('DELETE FROM account_status_history WHERE user_id = @id', { id: testUserId }).catch(() => {});
      await query('DELETE FROM membership_history WHERE user_id = @id', { id: testUserId }).catch(() => {});
      await query('DELETE FROM users WHERE id = @id', { id: testUserId }).catch(() => {});
    }
    await poolPromise.then(p => p.close());
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });

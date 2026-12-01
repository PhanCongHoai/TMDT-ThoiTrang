// Integration tests for Google Identity Services Sign-In
// Run: node backend/test/google_auth.test.js
const assert = require('node:assert/strict');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const express = require('express');
const { poolPromise } = require('../src/config/db');
const { getGoogleConfig, googleLogin, createGoogleLoginHandler } = require('../src/modules/auth/google-auth');
const authRoutes = require('../src/modules/auth/auth.routes');
const errorHandler = require('../src/middlewares/error.middleware');

async function main() {
  const pool = await poolPromise;
  const prevClientId = process.env.GOOGLE_CLIENT_ID;
  const testEmail = `google-oauth-${randomUUID()}@example.invalid`;
  const testClientId = '1234567890-testclient.apps.googleusercontent.com';
  let createdUserId;

  // Test app mounting real auth routes + custom Google verifier route
  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', authRoutes);
  app.post('/api/v1/auth/google-mock-verified', createGoogleLoginHandler(async (credential, aud) => {
    if (credential === 'bad-sig') throw new Error('Invalid token');
    if (credential === 'unverified') return { aud, email: testEmail, email_verified: false, name: 'Unverified' };
    if (credential === 'wrong-aud') return { aud: 'other-app.apps.googleusercontent.com', email: testEmail, email_verified: true, name: 'Other App' };
    if (credential === 'valid-google-id-token') return { aud, email: testEmail, email_verified: true, name: 'Lê Hoàng Gia Bảo' };
    throw new Error('Unexpected');
  }));
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/auth`;

  const callJson = async (method, path, body, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    return { status: res.status, data: await res.json() };
  };

  try {
    // 1. Unconfigured returns enabled: false & 503 on POST /google
    delete process.env.GOOGLE_CLIENT_ID;
    const cfgOff = await callJson('GET', '/google/config');
    assert.equal(cfgOff.status, 200);
    assert.equal(cfgOff.data.data.enabled, false);
    const postOff = await callJson('POST', '/google', { credential: 'abc' });
    assert.equal(postOff.status, 503);
    console.log('PASS [1/6]: Khi chưa cấu hình GOOGLE_CLIENT_ID -> config=false & POST trả 503');

    // 2. Configured returns clientId & missing credential returns 400
    process.env.GOOGLE_CLIENT_ID = testClientId;
    const cfgOn = await callJson('GET', '/google/config');
    assert.equal(cfgOn.status, 200);
    assert.equal(cfgOn.data.data.enabled, true);
    assert.equal(cfgOn.data.data.clientId, testClientId);
    const missingCred = await callJson('POST', '/google', {});
    assert.equal(missingCred.status, 400);
    console.log('PASS [2/6]: /google/config trả đúng Client ID & chặn credential rỗng (400)');

    // 3. Reject unverified email (403) & wrong audience (401) & invalid sig (401)
    const badSig = await callJson('POST', '/google-mock-verified', { credential: 'bad-sig' });
    assert.equal(badSig.status, 401);
    const wrongAud = await callJson('POST', '/google-mock-verified', { credential: 'wrong-aud' });
    assert.equal(wrongAud.status, 401);
    const unverified = await callJson('POST', '/google-mock-verified', { credential: 'unverified' });
    assert.equal(unverified.status, 403);
    console.log('PASS [3/6]: Chặn chữ ký sai (401), sai audience (401) & Gmail chưa verify (403)');

    // 4. First login creates new CUSTOMER user & valid JWT working on /me
    const firstLogin = await callJson('POST', '/google-mock-verified', { credential: 'valid-google-id-token' });
    assert.equal(firstLogin.status, 200);
    assert.equal(firstLogin.data.isNewUser, true);
    assert.equal(firstLogin.data.data.email, testEmail);
    assert.equal(firstLogin.data.data.role, 'CUSTOMER');
    assert.ok(firstLogin.data.token);
    createdUserId = firstLogin.data.data.id;

    const meRes = await callJson('GET', '/me', undefined, firstLogin.data.token);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.data.id, createdUserId);
    console.log('PASS [4/6]: Tự tạo tài khoản mới (CUSTOMER) & cấp JWT hợp lệ trên /auth/me');

    // 5. Second login reuses existing account without creating duplicate
    const secondLogin = await callJson('POST', '/google-mock-verified', { credential: 'valid-google-id-token' });
    assert.equal(secondLogin.status, 200);
    assert.equal(secondLogin.data.isNewUser, false);
    assert.equal(secondLogin.data.data.id, createdUserId);

    const dbCount = await pool.request().input('email', testEmail).query('SELECT COUNT(*) AS cnt, MAX(LEN(password_hash)) AS hashLen FROM users WHERE email = @email');
    assert.equal(dbCount.recordset[0].cnt, 1);
    assert.ok(dbCount.recordset[0].hashLen >= 50, 'password_hash phải là bcrypt NOT NULL');
    console.log('PASS [5/6]: Đăng nhập lại không tạo trùng user & password_hash được bảo vệ');

    // 6. Real verifier rejects malformed Google ID token against Google endpoint
    const realReject = await callJson('POST', '/google', { credential: 'invalid.jwt.token' });
    assert.equal(realReject.status, 401);
    console.log('PASS [6/6]: Endpoint /api/v1/auth/google thật từ chối token giả mạo (401)');
  } finally {
    if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevClientId;
    await new Promise(resolve => server.close(resolve));
    const req = pool.request().input('email', testEmail);
    if (createdUserId) req.input('id', createdUserId);
    await req.query(`DELETE FROM users WHERE email = @email${createdUserId ? ' OR id = @id' : ''}`);
    await pool.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

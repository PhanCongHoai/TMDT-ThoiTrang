// End-to-end production test for Forgot Password / Password Reset + Session Revocation
// Run: node backend/test/password_reset_production.test.js
const assert = require('node:assert/strict');
const net = require('node:net');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { poolPromise } = require('../src/config/db');

function startMockSmtpServer() {
  const capturedEmails = [];
  const server = net.createServer(socket => {
    let buffer = '';
    let inData = false;
    let currentMail = { to: [], raw: '' };

    socket.write('220 localhost ESMTP MockSMTP\r\n');
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      while (buffer.includes('\r\n')) {
        const idx = buffer.indexOf('\r\n');
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);

        if (inData) {
          if (line === '.') {
            inData = false;
            capturedEmails.push({ ...currentMail });
            currentMail = { to: [], raw: '' };
            socket.write('250 2.0.0 Ok: queued\r\n');
          } else {
            currentMail.raw += (line.startsWith('..') ? line.slice(1) : line) + '\n';
          }
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-localhost\r\n250 OK\r\n');
        } else if (upper.startsWith('MAIL FROM:')) {
          socket.write('250 2.1.0 Ok\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          currentMail.to.push(line.slice(8).trim());
          socket.write('250 2.1.5 Ok\r\n');
        } else if (upper === 'DATA') {
          inData = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 Ok\r\n');
        }
      }
    });
  });

  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port, capturedEmails });
    });
  });
}

function waitForCount(arr, count, timeoutMs = 4000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (arr.length >= count) return resolve();
      if (Date.now() - start > timeoutMs) return reject(new Error(`Timeout waiting for ${count} email(s), got ${arr.length}`));
      setTimeout(check, 50);
    };
    check();
  });
}

function decodeQuotedPrintable(str) {
  return str.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

async function main() {
  const pool = await poolPromise;
  const smtp = await startMockSmtpServer();

  // Configure env before mounting express app for isolated E2E test
  const prevEnv = {
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_SECURE: process.env.SMTP_SECURE,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASSWORD: process.env.SMTP_PASSWORD,
    SMTP_FROM: process.env.SMTP_FROM,
    PASSWORD_RESET_URL: process.env.PASSWORD_RESET_URL
  };
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(smtp.port);
  process.env.SMTP_SECURE = 'false';
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASSWORD;
  process.env.SMTP_FROM = 'AURALIE <noreply@auralie.fashion>';
  process.env.PASSWORD_RESET_URL = 'https://auralie.fashion/login.html';

  const app = require('../src/app');
  const httpServer = http.createServer(app);
  await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${httpServer.address().port}/api/v1/auth`;

  const email = `pwreset-${randomUUID()}@example.invalid`;
  const oldPassword = `OldPass#${randomUUID().slice(0, 8)}`;
  const newPassword = `NewPass#${randomUUID().slice(0, 8)}`;
  let userId;

  const post = async (path, body, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const get = async (path, token) => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(`${baseUrl}${path}`, { headers });
    return { status: res.status, data: await res.json() };
  };

  try {
    // 1. Register user & obtain initial session JWT
    const reg = await post('/register', { fullName: 'Nguyễn Minh Thư', email, password: oldPassword, phone: '0909888777' });
    assert.equal(reg.status, 201);
    userId = reg.data.data.id;
    const oldToken = reg.data.token;
    assert.ok(oldToken);
    console.log('PASS [1/8]: Đăng ký user & cấp session JWT ban đầu');

    const meBefore = await get('/me', oldToken);
    assert.equal(meBefore.status, 200);
    console.log('PASS [2/8]: JWT ban đầu hợp lệ trên /auth/me');

    // 2. Invalid email rejected & unknown email anti-enumeration returns 202
    const invalidReq = await post('/forgot-password', { email: 'not-an-email' });
    assert.equal(invalidReq.status, 400);
    const unknownReq = await post('/forgot-password', { email: `missing-${randomUUID()}@example.invalid` });
    assert.equal(unknownReq.status, 202);
    console.log('PASS [3/8]: Từ chối email sai định dạng (400) & chống dò email (202)');

    // 3. Request real reset email & capture from mock SMTP
    const resetReq1 = await post('/forgot-password', { email });
    assert.equal(resetReq1.status, 202);
    await waitForCount(smtp.capturedEmails, 1);
    const delivered = decodeQuotedPrintable(smtp.capturedEmails[0].raw);
    assert.ok(delivered.includes('AURALI'), 'Email phải chứa thương hiệu AURALIÈ');
    const tokenMatch = delivered.match(/https:\/\/auralie\.fashion\/login\.html#reset=([^\s"<]+)/);
    assert.ok(tokenMatch && tokenMatch[1], 'Email phải chứa link https://auralie.fashion/login.html#reset=<token>');
    const resetToken = tokenMatch[1];
    console.log('PASS [4/8]: Gửi thật email HTML+Text qua SMTP chứa liên kết HTTPS #reset=<token>');

    // 4. Per-email cooldown blocks 2nd immediate burst email while still returning 202
    const resetReq2 = await post('/forgot-password', { email });
    assert.equal(resetReq2.status, 202);
    await new Promise(r => setTimeout(r, 300));
    assert.equal(smtp.capturedEmails.length, 1, 'Cooldown theo email phải chặn gửi trùng trong 60s');
    console.log('PASS [5/8]: Per-email 60s cooldown chặn spam hộp thư cùng 1 user');

    // 5. Complete password reset with delivered token
    const doReset = await post('/reset-password', { token: resetToken, password: newPassword });
    assert.equal(doReset.status, 200);
    console.log('PASS [6/8]: Đặt lại mật khẩu mới thành công (HTTP 200)');

    // 6. CRITICAL PRODUCTION CHECK: Old session JWT is immediately revoked!
    const meAfterOld = await get('/me', oldToken);
    assert.equal(meAfterOld.status, 401, 'JWT đăng nhập cũ phải bị thu hồi ngay sau khi reset password');
    const replay = await post('/reset-password', { token: resetToken, password: 'AnotherPassword#99' });
    assert.equal(replay.status, 400, 'Token reset không thể tái sử dụng lần 2');
    console.log('PASS [7/8]: Thu hồi ngay toàn bộ JWT đăng nhập cũ (401) & chặn tái sử dụng token (400)');

    // 7. Old password fails, new password succeeds & issues working JWT
    const loginOld = await post('/login', { email, password: oldPassword });
    assert.equal(loginOld.status, 401);
    const loginNew = await post('/login', { email, password: newPassword });
    assert.equal(loginNew.status, 200);
    const meNew = await get('/me', loginNew.data.token);
    assert.equal(meNew.status, 200);
    console.log('PASS [8/8]: Mật khẩu cũ bị khóa (401), mật khẩu mới đăng nhập & xác thực /me thành công (200)');
  } finally {
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
    await new Promise(resolve => httpServer.close(resolve));
    await new Promise(resolve => smtp.server.close(resolve));
    const req = pool.request().input('email', email);
    if (userId) req.input('id', userId);
    await req.query(`DELETE FROM users WHERE email = @email${userId ? ' OR id = @id' : ''}`);
    await pool.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

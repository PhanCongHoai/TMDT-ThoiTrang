const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../src/config/env');

const FRONTEND = 'http://localhost:3000';
const API = 'http://localhost:5000';

async function request(base, endpoint, options = {}) {
  const response = await fetch(`${base}${endpoint}`, {
    redirect: 'manual',
    ...options,
    headers: { ...(options.headers || {}) }
  });
  return { response, text: await response.text() };
}

async function main() {
  const checks = [];
  const check = async (name, fn) => {
    try {
      await fn();
      checks.push({ name, status: 'PASS' });
      console.log(`PASS ${name}`);
    } catch (error) {
      checks.push({ name, status: 'FAIL', error: error.message });
      console.error(`FAIL ${name}: ${error.message}`);
    }
  };

  const pages = [
    '/', '/index.html', '/collections.html', '/cart.html', '/checkout.html',
    '/login.html', '/profile.html', '/admin.html', '/blog.html', '/blog-detail.html',
    '/contact.html', '/wishlist.html', '/voucher-wallet.html', '/shipping.html',
    '/shipping-policy.html', '/return-policy.html', '/warranty-policy.html', '/privacy-policy.html'
  ];
  for (const page of pages) {
    await check(`FE page ${page}`, async () => {
      const { response, text } = await request(FRONTEND, page);
      assert.equal(response.status, 200);
      assert.ok(text.includes('<html') || text.includes('<!DOCTYPE'), 'HTML document expected');
    });
  }

  for (const asset of ['/js/admin-tools.js', '/js/admin-core.js', '/js/admin-behavior-ai.js', '/js/api/client.js']) {
    await check(`FE asset ${asset}`, async () => {
      const { response, text } = await request(FRONTEND, asset);
      assert.equal(response.status, 200);
      assert.ok(text.length > 100, 'JavaScript asset must not be empty');
    });
  }

  const publicEndpoints = [
    '/api/health',
    '/api/v1/categories',
    '/api/v1/products?limit=1',
    '/api/v1/products/filters?category=all',
    '/api/v1/products/1',
    '/api/v1/products/1/reviews?limit=1',
    '/api/v1/blogs?limit=1',
    '/api/v1/recommendations?limit=1',
    '/api/v1/recommendations/similar/1?limit=1'
  ];
  for (const endpoint of publicEndpoints) {
    await check(`API public ${endpoint}`, async () => {
      const { response } = await request(API, endpoint);
      assert.equal(response.status, 200);
    });
  }

  await check('API invalid login validation', async () => {
    const { response } = await request(API, '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: '', password: '' })
    });
    assert.equal(response.status, 400);
  });

  for (const endpoint of ['/api/v1/users/profile', '/api/v1/wishlist', '/api/v1/categories/1/attributes']) {
    await check(`API protected without token ${endpoint}`, async () => {
      const { response } = await request(API, endpoint);
      assert.equal(response.status, 401);
    });
  }

  const token = jwt.sign({ id: 1, email: 'admin@auralie.local', role: 'ADMIN', fullName: 'Administrator' }, JWT_SECRET, { expiresIn: '10m' });
  const adminEndpoints = [
    '/api/v1/categories/admin?all=1',
    '/api/v1/categories/1/attributes?includeSystem=1',
    '/api/v1/admin/products?page=1&limit=1',
    '/api/v1/admin/stats'
  ];
  for (const endpoint of adminEndpoints) {
    await check(`API admin ${endpoint}`, async () => {
      const { response } = await request(API, endpoint, { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(response.status, 200);
    });
  }

  const failed = checks.filter(item => item.status === 'FAIL');
  console.log(`SMOKE_SUMMARY total=${checks.length} passed=${checks.length - failed.length} failed=${failed.length}`);
  if (failed.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

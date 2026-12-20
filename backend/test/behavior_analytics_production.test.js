const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { poolPromise, query } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');
const app = require('../src/app');

async function reqJson(baseUrl, endpoint, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, headers: res.headers, text, json };
}

async function run() {
  const pool = await poolPromise;
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const adminRow = (await query(
    "SELECT TOP 1 u.id, u.email, u.full_name FROM users u JOIN roles r ON r.id = u.role_id WHERE r.role_name = 'ADMIN' AND COALESCE(u.is_active, 1) = 1 ORDER BY u.id"
  )).recordset[0];
  const custRow = (await query(
    "SELECT TOP 1 u.id, u.email, u.full_name FROM users u JOIN roles r ON r.id = u.role_id WHERE r.role_name = 'CUSTOMER' AND COALESCE(u.is_active, 1) = 1 ORDER BY u.id"
  )).recordset[0];
  const productRow = (await query(
    'SELECT TOP 1 p.id, p.name, pv.variant_price FROM products p JOIN product_variants pv ON pv.product_id = p.id WHERE p.is_active = 1 AND pv.variant_price IS NOT NULL ORDER BY p.id, pv.id'
  )).recordset[0];

  assert.ok(adminRow && custRow && productRow, 'Expected seeded admin, customer, and active product');

  const adminToken = jwt.sign({ id: adminRow.id, email: adminRow.email, role: 'ADMIN', fullName: adminRow.full_name }, JWT_SECRET, { expiresIn: '5m' });
  const custToken = jwt.sign({ id: custRow.id, email: custRow.email, role: 'CUSTOMER', fullName: custRow.full_name }, JWT_SECRET, { expiresIn: '5m' });

  const suffix = Date.now();
  const anonId = `anon-beh-prod-${suffix}`;
  const sessId = `sess-beh-prod-${suffix}`;

  try {
    // 1. RBAC guards (401 unauthenticated, 403 customer)
    const unauthRes = await reqJson(baseUrl, '/api/admin/analytics/overview');
    assert.equal(unauthRes.status, 401);
    const custForbidden = await reqJson(baseUrl, '/api/admin/analytics/overview', { token: custToken });
    assert.equal(custForbidden.status, 403);
    console.log('[PASS] RBAC blocks unauthenticated (401) and non-admin (403)');

    // 2. Custom invalid date -> 400
    const badRange = await reqJson(baseUrl, '/api/admin/analytics/overview?from=2026-12-10&to=2026-12-01', { token: adminToken });
    assert.equal(badRange.status, 400);
    console.log('[PASS] Invalid custom date range cleanly rejected with 400');

    // 3. Full guest -> authenticated tracking flow with UTM attribution, search CTR, scroll depth, and abandoned cart
    const startRes = await reqJson(baseUrl, '/api/tracking/session/start', {
      method: 'POST',
      body: {
        session_id: sessId,
        anonymous_id: anonId,
        landing_page: '/index.html?utm_source=instagram&utm_medium=cpc',
        referrer: 'https://www.instagram.com/',
        device_type: 'MOBILE',
        browser: 'Safari',
        operating_system: 'iOS',
        utm_source: 'instagram',
        utm_medium: 'cpc',
        utm_campaign: 'winter_vip'
      }
    });
    assert.equal(startRes.status, 200);

    const eventsPayload = [
      {
        event_id: `evt-pv-${suffix}`,
        event_name: 'page_view',
        anonymous_id: anonId,
        session_id: sessId,
        page_url: '/index.html',
        device_type: 'MOBILE',
        browser: 'Safari'
      },
      {
        event_id: `evt-srch-${suffix}`,
        event_name: 'search',
        anonymous_id: anonId,
        session_id: sessId,
        page_url: '/index.html',
        event_properties: { keyword: 'VestCashmereProdTest', result_count: 3 }
      },
      {
        event_id: `evt-sclick-${suffix}`,
        event_name: 'search_result_click',
        anonymous_id: anonId,
        session_id: sessId,
        product_id: productRow.id,
        page_url: '/index.html',
        event_properties: { keyword: 'VestCashmereProdTest', title: productRow.name }
      },
      {
        event_id: `evt-pview-${suffix}`,
        event_name: 'product_view',
        anonymous_id: anonId,
        session_id: sessId,
        product_id: productRow.id,
        page_url: '/index.html'
      },
      {
        event_id: `evt-wl-${suffix}`,
        event_name: 'wishlist_add',
        anonymous_id: anonId,
        session_id: sessId,
        product_id: productRow.id,
        page_url: '/index.html'
      },
      {
        event_id: `evt-cart-${suffix}`,
        event_name: 'add_to_cart',
        anonymous_id: anonId,
        session_id: sessId,
        product_id: productRow.id,
        page_url: '/index.html'
      },
      {
        event_id: `evt-exit-${suffix}`,
        event_name: 'page_exit',
        anonymous_id: anonId,
        session_id: sessId,
        page_url: '/index.html',
        event_properties: { duration_sec: 42, max_scroll_pct: 75 }
      }
    ];
    const batchRes = await reqJson(baseUrl, '/api/tracking/events/batch', { method: 'POST', body: { events: eventsPayload } });
    assert.ok([200, 201].includes(batchRes.status), `Expected 200 or 201, got ${batchRes.status}`);
    assert.equal(batchRes.json.data.inserted, 7);

    // Sync abandoned cart as guest first
    const cartRes = await reqJson(baseUrl, '/api/tracking/cart-sync', {
      method: 'POST',
      body: {
        anonymous_id: anonId,
        session_id: sessId,
        cart_items: [{ id: productRow.id, name: productRow.name, price: Number(productRow.variant_price || 1000000), qty: 2 }]
      }
    });
    assert.equal(cartRes.status, 200);

    // Now simulate login linkage
    const linkStartRes = await reqJson(baseUrl, '/api/tracking/session/start', {
      method: 'POST',
      token: custToken,
      body: {
        session_id: sessId,
        anonymous_id: anonId,
        landing_page: '/index.html',
        device_type: 'MOBILE',
        browser: 'Safari',
        operating_system: 'iOS'
      }
    });
    assert.equal(linkStartRes.status, 200);
    console.log('[PASS] Session attribution, event batching, cart sync & anonymous-to-user login linking');

    // 4. Verify all production analytics endpoints (with 10-item pagination)
    const [ovRes, funnelRes, tlRes, audRes, srchRes, abRes, topRes, rtRes, cjRes, expRes] = await Promise.all([
      reqJson(baseUrl, '/api/admin/analytics/overview?range=today', { token: adminToken }),
      reqJson(baseUrl, '/api/admin/analytics/conversion-funnel?range=today', { token: adminToken }),
      reqJson(baseUrl, '/api/admin/analytics/timeline?range=today', { token: adminToken }),
      reqJson(baseUrl, '/api/admin/analytics/audience?range=today&page=1&limit=10', { token: adminToken }),
      reqJson(baseUrl, '/api/admin/analytics/search?range=today&page=1&limit=10', { token: adminToken }),
      reqJson(baseUrl, '/api/admin/analytics/abandoned-carts?page=1&limit=10&status=PENDING', { token: adminToken }),
      reqJson(baseUrl, '/api/admin/analytics/top-products?range=today&page=1&limit=10', { token: adminToken }),
      reqJson(baseUrl, '/api/admin/analytics/realtime?page=1&limit=10&eventName=product_view', { token: adminToken }),
      reqJson(baseUrl, `/api/admin/analytics/customer/${custRow.id}?page=1&limit=10`, { token: adminToken }),
      reqJson(baseUrl, '/api/admin/analytics/export?range=today', { token: adminToken })
    ]);

    assert.equal(ovRes.status, 200);
    assert.ok(ovRes.json.data.totalEvents >= 7);
    assert.ok(ovRes.json.data.openAbandonedCartsCount >= 1);
    assert.ok(typeof ovRes.json.data.bounceRate === 'number');
    assert.ok(typeof ovRes.json.data.avgScrollDepthPct === 'number');

    assert.equal(funnelRes.status, 200);
    assert.ok(funnelRes.json.data.dropOffs && typeof funnelRes.json.data.dropOffs.visitToViewDropPct === 'number');

    assert.equal(tlRes.status, 200);
    assert.equal(tlRes.json.data.granularity, 'hour');
    assert.ok(Array.isArray(tlRes.json.data.series) && tlRes.json.data.series.length >= 1);

    assert.equal(audRes.status, 200);
    assert.ok(audRes.json.data.trafficSources.some(s => String(s.label).includes('instagram')));
    assert.ok(audRes.json.data.pagesPagination.limit === 10);

    assert.equal(srchRes.status, 200);
    const kw = srchRes.json.data.topKeywords.find(k => k.keyword === 'VestCashmereProdTest');
    assert.ok(kw && kw.search_count >= 1 && kw.click_count >= 1 && kw.ctr_pct > 0, 'Expected keyword with real search CTR');

    assert.equal(abRes.status, 200);
    assert.equal(abRes.json.pagination.limit, 10);
    const abCart = abRes.json.data.find(c => c.anonymous_id === anonId);
    assert.ok(abCart && abCart.user_id === custRow.id && abCart.item_count === 2, 'Expected linked abandoned cart with 2 items');

    assert.equal(topRes.status, 200);
    assert.equal(topRes.json.pagination.limit, 10);

    assert.equal(rtRes.status, 200);
    assert.equal(rtRes.json.data.pagination.limit, 10);
    assert.ok(rtRes.json.data.recentEvents.length <= 10);
    assert.ok(rtRes.json.data.recentEvents.every(e => e.event_name === 'product_view'));

    assert.equal(cjRes.status, 200);
    assert.equal(cjRes.json.data.pagination.limit, 10);

    assert.equal(expRes.status, 200);
    assert.match(expRes.headers.get('content-type') || '', /text\/csv/i);
    assert.ok(expRes.text.includes('BAO CAO PHAN TICH HANH VI'));

    console.log('[PASS] Overview, Funnel, Timeline, Audience, Search CTR, Abandoned Carts, Live Feed (10/page), Customer Journey & CSV Export all passed');
    console.log('\nALL PRODUCTION BEHAVIORAL ANALYTICS TESTS PASSED (100%)!');
  } finally {
    await query('DELETE FROM abandoned_carts WHERE anonymous_id = @aid', { aid: anonId });
    await query('DELETE FROM user_search_history WHERE session_id = @sid', { sid: sessId });
    await query('DELETE FROM product_interactions WHERE session_id = @sid', { sid: sessId });
    await query('DELETE FROM user_events WHERE session_id = @sid', { sid: sessId });
    await query('DELETE FROM tracking_consents WHERE anonymous_id = @aid', { aid: anonId });
    await query('DELETE FROM user_sessions WHERE session_id = @sid', { sid: sessId });
    await new Promise(resolve => server.close(resolve));
    await pool.close();
  }
}

run().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

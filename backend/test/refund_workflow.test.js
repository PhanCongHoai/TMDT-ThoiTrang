const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { poolPromise, query } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');
const app = require('../src/app');

async function request(baseUrl, endpoint, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body === null ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  return { status: response.status, json, text };
}

async function run() {
  const pool = await poolPromise;
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  let refundId = null;
  let orderId = null;
  let originalPaymentStatus = null;

  try {
    const adminRes = await query("SELECT TOP 1 u.id, u.email, u.full_name FROM users u JOIN roles r ON r.id = u.role_id WHERE r.role_name = 'ADMIN' ORDER BY u.id");
    const customerRes = await query("SELECT TOP 1 u.id, u.email, u.full_name FROM users u JOIN roles r ON r.id = u.role_id WHERE r.role_name = 'CUSTOMER' AND COALESCE(u.is_active, 1) = 1 ORDER BY u.id");
    assert.ok(adminRes.recordset[0], 'Cần tài khoản admin');
    assert.ok(customerRes.recordset[0], 'Cần tài khoản customer');
    const admin = adminRes.recordset[0];
    const customer = customerRes.recordset[0];
    const adminToken = jwt.sign({ id: admin.id, email: admin.email, role: 'ADMIN', fullName: admin.full_name }, JWT_SECRET, { expiresIn: '10m' });
    const customerToken = jwt.sign({ id: customer.id, email: customer.email, role: 'CUSTOMER', fullName: customer.full_name }, JWT_SECRET, { expiresIn: '10m' });

    const orderRes = await query(`
      SELECT TOP 1 o.id, o.order_code, o.total_amount, o.payment_status
      FROM orders o
      WHERE o.user_id = @userId
        AND o.status IN ('CONFIRMED', 'PROCESSING')
        AND o.payment_status IN ('PAID', 'PARTIALLY_PAID')
        AND COALESCE(o.refund_eligible, 1) = 1
        AND NOT EXISTS (SELECT 1 FROM refund_records rr WHERE rr.order_id = o.id)
      ORDER BY o.id DESC
    `, { userId: customer.id });
    const order = orderRes.recordset[0];
    assert.ok(order, 'Cần một đơn đã thanh toán chưa có lịch sử hoàn để test');
    orderId = order.id;
    originalPaymentStatus = order.payment_status;
    const amount = 1;

    const carrierBlocked = await request(baseUrl, `/orders/${orderId}/refund-requests`, {
      method: 'POST', token: customerToken,
      body: {
        requestType: 'CARRIER_DELAY', amount, reason: 'Giao hàng chậm',
        bankName: 'Test Bank', bankAccountName: 'TEST USER', bankAccountNumber: '123456789'
      }
    });
    assert.equal(carrierBlocked.status, 400);
    assert.match(carrierBlocked.json?.message || '', /vận chuyển/i);

    const created = await request(baseUrl, `/orders/${orderId}/refund-requests`, {
      method: 'POST', token: customerToken,
      body: {
        requestType: 'ORDER_CANCELLATION', amount, reason: 'Hủy đơn đã thanh toán trước khi giao trong bài kiểm thử',
        bankName: 'Test Bank', bankAccountName: 'TEST USER', bankAccountNumber: '123456789',
        customerNote: 'Không chuyển tiền thật trong bài kiểm thử.'
      }
    });
    assert.equal(created.status, 201, created.text);
    assert.equal(created.json?.data?.status, 'PENDING');
    refundId = created.json.data.id;

    const customerHistory = await request(baseUrl, `/orders/${orderId}/refund-requests`, { token: customerToken });
    assert.equal(customerHistory.status, 200);
    assert.equal(customerHistory.json?.data?.[0]?.status, 'PENDING');
    const ordersResponse = await request(baseUrl, '/orders/my-orders?page=1&limit=10', { token: customerToken });
    assert.equal(ordersResponse.status, 200, ordersResponse.text);

    const approved = await request(baseUrl, `/admin/reports/refunds/${refundId}`, {
      method: 'PATCH', token: adminToken, body: { status: 'APPROVED' }
    });
    assert.equal(approved.status, 200, approved.text);
    assert.equal(approved.json?.data?.status, 'APPROVED');

    const confirmed = await request(baseUrl, `/admin/reports/refunds/${refundId}`, {
      method: 'PATCH', token: adminToken,
      body: { status: 'CONFIRMED', transferReference: `TEST-REFUND-${Date.now()}` }
    });
    assert.equal(confirmed.status, 200, confirmed.text);
    assert.equal(confirmed.json?.data?.status, 'CONFIRMED');

    const updatedOrder = await query('SELECT payment_status FROM orders WHERE id = @orderId', { orderId });
    assert.equal(updatedOrder.recordset[0].payment_status, 'PARTIALLY_PAID');
    console.log('[PASS] Refund workflow: carrier blocked -> customer request -> admin approve -> manual transfer confirmation');
  } finally {
    if (refundId) {
      await query('DELETE FROM refund_records WHERE id = @refundId', { refundId }).catch(() => {});
    }
    if (orderId && originalPaymentStatus) {
      await query('UPDATE orders SET payment_status = @status WHERE id = @orderId', { orderId, status: originalPaymentStatus }).catch(() => {});
    }
    await new Promise(resolve => server.close(resolve));
    await pool.close();
  }
}

run().catch(error => {
  console.error('[FAIL] Refund workflow:', error.message);
  process.exitCode = 1;
});

const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { poolPromise, query } = require('../src/config/db');
const { JWT_SECRET, SEPAY } = require('../src/config/env');
const OrderService = require('../src/modules/orders/orders.service');
const OrderRepository = require('../src/modules/orders/orders.repository');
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
  let testOrderCode = null;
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

    const productRes = await query(`
      SELECT TOP 1 pv.id AS variant_id, pv.variant_price
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      WHERE p.is_active = 1 AND pv.stock_quantity > 0 AND pv.variant_price IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM inventory_units iu
          WHERE iu.variant_id = pv.id AND iu.status = N'AVAILABLE'
        )
      ORDER BY pv.id
    `);
    assert.ok(productRes.recordset[0], 'Cần biến thể còn tồn kho và đơn vị vật lý để tạo order refund fixture');
    const product = productRes.recordset[0];
    const checkout = await OrderService.createOrder({
      fullName: customer.full_name,
      phone: '0909123456',
      address: 'Quận 1, TP.HCM',
      paymentMethod: 'SEPAY_QR',
      cartItems: [{ variantId: product.variant_id, quantity: 1 }],
      user: { id: customer.id }
    });
    testOrderCode = checkout.orderCode;
    await OrderService.handleSepayWebhook(
      { authorization: `Apikey ${SEPAY.apiKey}` },
      {
        id: `REFUND-WORKFLOW-${Date.now()}`,
        transferType: 'in',
        transferAmount: Number(product.variant_price),
        content: `AURALIE ${testOrderCode}`
      }
    );
    const orderRes = await query(`
      SELECT TOP 1 o.id, o.order_code, o.total_amount, o.payment_status
      FROM orders o
      WHERE o.order_code = @orderCode AND o.user_id = @userId
    `, { orderCode: testOrderCode, userId: customer.id });
    const order = orderRes.recordset[0];
    assert.ok(order, 'Webhook phải materialize order refund fixture');
    orderId = order.id;
    originalPaymentStatus = order.payment_status;
    await OrderRepository.cancelAndRestockOrder(orderId, 'Hủy đơn tạo fixture refund workflow');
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
    const paidAmountRes = await query(`
      SELECT COALESCE(SUM(amount), 0) AS total_paid
      FROM payment_transactions
      WHERE order_id = @orderId
        AND status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')
    `, { orderId });
    assert.equal(
      Number(created.json?.data?.amount),
      Number(paidAmountRes.recordset[0]?.total_paid || 0),
      'Yêu cầu của khách phải dùng đúng số tiền còn được hoàn, không dùng amount từ request'
    );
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
    assert.equal(updatedOrder.recordset[0].payment_status, 'REFUNDED');
    console.log('[PASS] Refund workflow: carrier blocked -> customer request -> admin approve -> manual transfer confirmation');
  } finally {
    if (refundId) {
      await query('DELETE FROM refund_records WHERE id = @refundId', { refundId }).catch(() => {});
    }
    if (orderId && originalPaymentStatus) {
      await query('UPDATE orders SET payment_status = @status WHERE id = @orderId', { orderId, status: originalPaymentStatus }).catch(() => {});
    }
    if (orderId) {
      await query('DELETE FROM inventory_movements WHERE source_ref = (SELECT order_code FROM orders WHERE id = @orderId)', { orderId }).catch(() => {});
      await query('DELETE FROM sepay_checkout_transfers WHERE checkout_code = @code', { code: testOrderCode }).catch(() => {});
      await query('DELETE FROM sepay_checkout_sessions WHERE code = @code', { code: testOrderCode }).catch(() => {});
      await query('DELETE FROM payment_transactions WHERE order_id = @orderId', { orderId }).catch(() => {});
      await query('DELETE FROM order_status_history WHERE order_id = @orderId', { orderId }).catch(() => {});
      await query('DELETE FROM inventory_unit_events WHERE order_id = @orderId OR order_item_id IN (SELECT id FROM order_items WHERE order_id = @orderId)', { orderId }).catch(() => {});
      await query('DELETE FROM inventory_unit_allocations WHERE order_id = @orderId OR order_item_id IN (SELECT id FROM order_items WHERE order_id = @orderId)', { orderId }).catch(() => {});
      await query('DELETE FROM inventory_units WHERE id IN (SELECT a.unit_id FROM inventory_unit_allocations a WHERE a.order_id = @orderId)', { orderId }).catch(() => {});
      await query('DELETE FROM order_items WHERE order_id = @orderId', { orderId }).catch(() => {});
      await query('DELETE FROM orders WHERE id = @orderId', { orderId }).catch(() => {});
    }
    await new Promise(resolve => server.close(resolve));
    await pool.close();
  }
}

run().catch(error => {
  console.error('[FAIL] Refund workflow:', error.message);
  process.exitCode = 1;
});

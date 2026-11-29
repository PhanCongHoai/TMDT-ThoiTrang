const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { poolPromise, query } = require('../src/config/db');
const { JWT_SECRET, SEPAY } = require('../src/config/env');
const OrderService = require('../src/modules/orders/orders.service');

async function request(baseUrl, endpoint, { method = 'GET', token = null, body = null, headers = {} } = {}) {
  const finalHeaders = { ...headers };
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  if (body !== null) finalHeaders['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: finalHeaders,
    body: body !== null ? JSON.stringify(body) : undefined
  });
  const arrayBuf = await res.arrayBuffer();
  const rawBuffer = Buffer.from(arrayBuf);
  const text = rawBuffer.toString('utf8');
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, headers: res.headers, rawBuffer, text, json };
}

async function run() {
  console.log('================================================================');
  console.log('   KIỂM THỬ TÍCH HỢP LIVE DB: BÁO CÁO QUẢN TRỊ & ĐỐI SOÁT');
  console.log('================================================================');

  const pool = await poolPromise;
  const app = require('../src/app');
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const adminRes = await query("SELECT TOP 1 u.id, u.email, u.full_name FROM users u JOIN roles r ON r.id = u.role_id WHERE r.role_name = 'ADMIN' ORDER BY u.id");
  const custRes = await query("SELECT TOP 1 u.id, u.email, u.full_name FROM users u JOIN roles r ON r.id = u.role_id WHERE r.role_name = 'CUSTOMER' ORDER BY u.id");
  assert.ok(adminRes.recordset.length > 0, 'Cần có tài khoản ADMIN trong DB');
  assert.ok(custRes.recordset.length > 0, 'Cần có tài khoản CUSTOMER trong DB');

  const adminUser = adminRes.recordset[0];
  const custUser = custRes.recordset[0];
  const adminToken = jwt.sign({ id: adminUser.id, email: adminUser.email, role: 'ADMIN', fullName: adminUser.full_name }, JWT_SECRET, { expiresIn: '5m' });
  const customerToken = jwt.sign({ id: custUser.id, email: custUser.email, role: 'CUSTOMER', fullName: custUser.full_name }, JWT_SECRET, { expiresIn: '5m' });

  const prodRes = await query(`
    SELECT TOP 1 p.id AS product_id, p.name, p.cost_price, pv.id AS variant_id, pv.stock_quantity, COALESCE(pv.variant_price, p.base_price) AS price
    FROM products p
    JOIN product_variants pv ON pv.product_id = p.id
    WHERE p.is_active = 1 AND pv.stock_quantity >= 3
  `);
  const sample = prodRes.recordset[0];
  assert.ok(sample, 'Cần có sản phẩm đủ tồn kho để test');

  let testOrderId = null;
  let testRefundId = null;
  const unmatchedTxCode = `FT-UNMATCH-${Date.now()}`;

  try {
    // 1. Auth & RBAC guard
    const unauthRes = await request(baseUrl, '/admin/reports/cash-flow');
    assert.strictEqual(unauthRes.status, 401);
    const custDenied = await request(baseUrl, '/admin/reports/cash-flow', { token: customerToken });
    assert.strictEqual(custDenied.status, 403);
    console.log('[PASS] 1. Auth & RBAC guard');

    // 2. Parameter validation
    const badDate = await request(baseUrl, '/admin/reports/cash-flow?from=2026-99-99', { token: adminToken });
    assert.strictEqual(badDate.status, 400);
    const badPeriod = await request(baseUrl, '/admin/reports/orders?period=weekly', { token: adminToken });
    assert.strictEqual(badPeriod.status, 400);
    console.log('[PASS] 2. Validation tham số kỳ/ngày');

    // 3. Live GET checks for all 9 endpoints
    const endpoints = [
      '/admin/reports/cash-flow?period=month',
      '/admin/reports/payment-reconciliation?status=ALL',
      '/admin/reports/refunds?period=month',
      '/admin/reports/orders?period=month',
      '/admin/reports/inventory-movements',
      '/admin/reports/gross-margin?period=month',
      '/admin/reports/reviews?period=month',
      '/admin/reports/memberships?period=month'
    ];
    for (const ep of endpoints) {
      const r = await request(baseUrl, ep, { token: adminToken });
      assert.strictEqual(r.status, 200, `${ep} failed with ${r.status}: ${r.text}`);
      assert.strictEqual(r.json?.status, 'success');
    }
    console.log('[PASS] 3. Tất cả 8 API GET JSON đều trả 200 trên dữ liệu SQL Server thật');

    // 4. End-to-end COD completion -> Paid timestamp, COD transaction, Status history, Inventory movement
    const createdOrder = await OrderService.createOrder({
      fullName: custUser.full_name,
      phone: '0909998877',
      address: '15 Đồng Khởi, Q.1, TP.HCM',
      paymentMethod: 'COD',
      cartItems: [{ variantId: sample.variant_id, quantity: 1 }],
      user: { id: custUser.id }
    });
    testOrderId = createdOrder.orderId;
    assert.ok(testOrderId, 'Phải tạo được đơn COD test');

    const shipRes = await request(baseUrl, `/orders/${testOrderId}/status`, { method: 'PUT', token: adminToken, body: { status: 'SHIPPED' } });
    assert.strictEqual(shipRes.status, 200);
    const compRes = await request(baseUrl, `/orders/${testOrderId}/status`, { method: 'PUT', token: adminToken, body: { status: 'COMPLETED' } });
    assert.strictEqual(compRes.status, 200);

    const dbOrd = await query('SELECT status, payment_status, paid_at, completed_at FROM orders WHERE id = @id', { id: testOrderId });
    assert.strictEqual(dbOrd.recordset[0].status, 'COMPLETED');
    assert.strictEqual(dbOrd.recordset[0].payment_status, 'PAID', 'COD COMPLETED phải tự ghi nhận payment_status = PAID');
    assert.ok(dbOrd.recordset[0].paid_at, 'COD COMPLETED phải ghi mốc paid_at');
    assert.ok(dbOrd.recordset[0].completed_at, 'COMPLETED phải ghi mốc completed_at');

    const codTx = await query("SELECT * FROM payment_transactions WHERE order_id = @id AND payment_method = 'COD'", { id: testOrderId });
    assert.strictEqual(codTx.recordset.length, 1, 'Phải có giao dịch thu COD trong payment_transactions');

    const statusHist = await query('SELECT * FROM order_status_history WHERE order_id = @id ORDER BY id', { id: testOrderId });
    assert.ok(statusHist.recordset.length >= 3, 'Phải lưu lịch sử chuyển trạng thái đơn hàng');

    const invMoves = await query('SELECT * FROM inventory_movements WHERE source_ref = @code', { code: createdOrder.orderCode });
    assert.strictEqual(invMoves.recordset.length, 1, 'Phải lưu biến động RESERVE vào inventory_movements');
    console.log('[PASS] 4. Luồng thu tiền COD, lịch sử trạng thái và biến động tồn kho');

    // 5. Partial refund + Over-refund guard + CSV server export consistency
    const refundAmount = Math.min(100000, Math.floor(Number(sample.price) / 2));
    const overRefundRes = await request(baseUrl, '/admin/reports/refunds', {
      method: 'POST',
      token: adminToken,
      body: { orderId: testOrderId, amount: Number(sample.price) + 100000, reason: 'Test hoàn vượt mức' }
    });
    assert.strictEqual(overRefundRes.status, 400, 'Không được cho phép hoàn tiền vượt quá số đã thu');

    const validRefundRes = await request(baseUrl, '/admin/reports/refunds', {
      method: 'POST',
      token: adminToken,
      body: { orderId: testOrderId, amount: refundAmount, reason: 'Hoàn một phần kiểm thử' }
    });
    assert.strictEqual(validRefundRes.status, 201);
    testRefundId = validRefundRes.json.data.id;

    const today = new Date().toISOString().slice(0, 10);
    const refundScreen = await request(baseUrl, `/admin/reports/refunds?period=day&from=${today}&to=${today}`, { token: adminToken });
    const csvExport = await request(baseUrl, `/admin/reports/revenue/export?period=day&from=${today}&to=${today}`, { token: adminToken });
    assert.strictEqual(csvExport.status, 200);
    assert.ok(csvExport.headers.get('content-type').includes('text/csv'));
    assert.ok(
      csvExport.rawBuffer[0] === 0xef && csvExport.rawBuffer[1] === 0xbb && csvExport.rawBuffer[2] === 0xbf,
      'File CSV phải có UTF-8 BOM (EF BB BF)'
    );
    assert.ok(csvExport.text.includes(String(refundScreen.json.data.summary.grossRevenue)), 'CSV phải khớp tổng doanh thu trước hoàn trên màn hình');
    assert.ok(csvExport.text.includes(String(refundScreen.json.data.summary.confirmedRefundTotal)), 'CSV phải khớp tổng hoàn tiền trên màn hình');
    assert.ok(csvExport.text.includes(String(refundScreen.json.data.summary.netRevenueAfterRefund)), 'CSV phải khớp doanh thu sau hoàn trên màn hình');
    console.log('[PASS] 5. Hoàn tiền một phần, chặn hoàn vượt mức và đối khớp 100% CSV server với màn hình');

    // 6. Unmatched SePay webhook -> payment reconciliation -> resolve
    const hookRes = await request(baseUrl, '/sepay/webhook', {
      method: 'POST',
      headers: { Authorization: `Apikey ${SEPAY.apiKey}` },
      body: {
        id: Date.now(),
        referenceCode: unmatchedTxCode,
        gateway: 'MBBank',
        transferType: 'in',
        transferAmount: 500000,
        content: 'CHUYEN KHOAN KHONG GHI MA DON'
      }
    });
    assert.strictEqual(hookRes.json.unmatchedRecorded, true);

    const reconUnmatched = await request(baseUrl, '/admin/reports/payment-reconciliation?status=UNMATCHED', { token: adminToken });
    const unmatchedItem = reconUnmatched.json.data.items.find(i => i.reference_code === unmatchedTxCode);
    assert.ok(unmatchedItem, 'Giao dịch SePay chưa khớp phải xuất hiện trong báo cáo đối soát');

    const resolveRes = await request(baseUrl, `/admin/reports/payment-reconciliation/unmatched/${unmatchedItem.unmatched_id}/resolve`, {
      method: 'POST',
      token: adminToken,
      body: { matchedStatus: 'IGNORED' }
    });
    assert.strictEqual(resolveRes.status, 200);
    console.log('[PASS] 6. Lưu và xử lý giao dịch SePay chưa khớp trong báo cáo đối soát');

    // 7. Cost price update & Gross margin calculation
    const costRes = await request(baseUrl, `/admin/products/${sample.product_id}/cost-price`, {
      method: 'PUT',
      token: adminToken,
      body: { costPrice: 1000000 }
    });
    assert.strictEqual(costRes.status, 200);
    const marginRes = await request(baseUrl, `/admin/reports/gross-margin?period=day&from=${today}&to=${today}&productId=${sample.product_id}`, { token: adminToken });
    assert.strictEqual(marginRes.status, 200);
    assert.ok(marginRes.json.data.summary.revenue > 0);
    console.log('[PASS] 7. Chuẩn hóa giá vốn và tính báo cáo lợi nhuận gộp');

    console.log('\n✅ ALL LIVE INTEGRATION TESTS PASSED (100%)!');
  } finally {
    // Cleanup test records safely so DB stays clean
    if (testRefundId) await query('DELETE FROM refund_records WHERE id = @id', { id: testRefundId }).catch(() => {});
    if (testOrderId) {
      await query('DELETE FROM inventory_movements WHERE source_ref = (SELECT order_code FROM orders WHERE id = @id)', { id: testOrderId }).catch(() => {});
      await query('UPDATE product_variants SET stock_quantity = stock_quantity + 1 WHERE id = @vid', { vid: sample.variant_id }).catch(() => {});
      await query('DELETE FROM orders WHERE id = @id', { id: testOrderId }).catch(() => {});
    }
    await query('DELETE FROM sepay_unmatched_transactions WHERE transaction_code = @code', { code: unmatchedTxCode }).catch(() => {});
    await query('UPDATE products SET cost_price = @cost WHERE id = @pid', { cost: sample.cost_price ?? null, pid: sample.product_id }).catch(() => {});
    await new Promise(resolve => server.close(resolve));
    await pool.close();
  }
}

run().catch(err => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});

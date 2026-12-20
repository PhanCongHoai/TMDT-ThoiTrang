/* Live SQL Server acceptance test for the voucher wallet.
   Only creates temporary voucher records and removes them in finally. */
process.env.VOUCHER_EMAIL_DISABLED = 'true';
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { query, poolPromise } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');
const app = require('../src/app');

async function request(base, path, { token, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

async function cleanupBatch(batchId) {
  if (!batchId) return;
  await query('DELETE FROM dbo.voucher_notifications WHERE customer_voucher_id IN (SELECT id FROM dbo.customer_vouchers WHERE batch_id = @id)', { id: Number(batchId) });
  await query('DELETE FROM dbo.voucher_email_deliveries WHERE customer_voucher_id IN (SELECT id FROM dbo.customer_vouchers WHERE batch_id = @id)', { id: Number(batchId) });
  await query('DELETE FROM dbo.voucher_audit_logs WHERE batch_id = @id OR customer_voucher_id IN (SELECT id FROM dbo.customer_vouchers WHERE batch_id = @id)', { id: Number(batchId) });
  await query('UPDATE dbo.voucher_issuance_recipients SET customer_voucher_id = NULL WHERE batch_id = @id', { id: Number(batchId) });
  await query('DELETE FROM dbo.customer_vouchers WHERE batch_id = @id', { id: Number(batchId) });
  await query('DELETE FROM dbo.voucher_issuance_recipients WHERE batch_id = @id', { id: Number(batchId) });
  await query('DELETE FROM dbo.voucher_issuance_batches WHERE id = @id', { id: Number(batchId) });
}

async function main() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const createdTemplates = [];
  const createdCampaigns = [];
  const createdBatches = [];
  try {
    const admins = await query("SELECT TOP 1 u.id, u.email, u.full_name FROM dbo.users u JOIN dbo.roles r ON r.id = u.role_id WHERE r.role_name = N'ADMIN' ORDER BY u.id");
    const customers = await query("SELECT TOP 10 u.id, u.email, u.full_name FROM dbo.users u JOIN dbo.roles r ON r.id = u.role_id WHERE r.role_name = N'CUSTOMER' AND COALESCE(u.is_active, 1) = 1 ORDER BY u.id");
    assert.ok(admins.recordset[0], 'DB phải có tài khoản Admin');
    assert.ok(customers.recordset.length >= 10, 'DB phải có ít nhất 10 khách hàng hoạt động để test phát bulk và concurrency');
    const admin = admins.recordset[0];
    const customer = customers.recordset[0];
    const secondCustomer = customers.recordset[1];
    const adminToken = jwt.sign({ id: admin.id, email: admin.email, fullName: admin.full_name, role: 'ADMIN' }, JWT_SECRET, { expiresIn: '5m' });
    const customerToken = jwt.sign({ id: customer.id, email: customer.email, fullName: customer.full_name, role: 'CUSTOMER' }, JWT_SECRET, { expiresIn: '5m' });

    let response = await request(base, '/api/v1/admin/vouchers/templates', { token: customerToken });
    assert.equal(response.status, 403);
    console.log('PASS V-01 Customer bị từ chối API Admin');

    response = await request(base, '/api/v1/admin/vouchers/templates', { token: adminToken, method: 'POST', body: { name: `Temporary acceptance ${Date.now()}`, voucherType: 'PERCENT', discountValue: 15, minOrderAmount: 0, issuanceLimit: 10, validDays: 7 } });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    const templateId = Number(response.body.data.id);
    createdTemplates.push(templateId);
    console.log('PASS V-02 Admin tạo mẫu voucher có giới hạn phát');

    response = await request(base, '/api/v1/admin/vouchers/preview', { token: adminToken, method: 'POST', body: { templateId, userIds: [customer.id], perCustomer: 1 } });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.eligibleCount, 1);
    console.log('PASS V-03 Preview xác định đúng khách đủ điều kiện');

    const idempotencyKey = `acceptance-${randomUUID()}`;
    response = await request(base, '/api/v1/admin/vouchers/issue', { token: adminToken, method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: { templateId, userIds: [customer.id], perCustomer: 1, reason: 'Acceptance test', idempotencyKey } });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    const batchId = Number(response.body.data.batch.id);
    createdBatches.push(batchId);
    assert.equal(response.body.data.batch.status, 'COMPLETED');
    const voucherRow = await query('SELECT TOP 1 id, user_id, status FROM dbo.customer_vouchers WHERE batch_id = @batchId', { batchId });
    assert.equal(voucherRow.recordset.length, 1);
    const voucherId = Number(voucherRow.recordset[0].id);
    console.log('PASS V-04 Phát voucher cho một khách hàng và ghi batch hoàn tất');

    const bulkTemplate = await request(base, '/api/v1/admin/vouchers/templates', { token: adminToken, method: 'POST', body: { name: `Temporary bulk ${Date.now()}`, voucherType: 'FIXED', discountValue: 50000, issuanceLimit: 10, validDays: 7 } });
    assert.equal(bulkTemplate.status, 201, JSON.stringify(bulkTemplate.body));
    const bulkTemplateId = Number(bulkTemplate.body.data.id);
    createdTemplates.push(bulkTemplateId);
    const bulkKey = `acceptance-bulk-${randomUUID()}`;
    const bulkIssue = await request(base, '/api/v1/admin/vouchers/issue', { token: adminToken, method: 'POST', headers: { 'Idempotency-Key': bulkKey }, body: { templateId: bulkTemplateId, userIds: customers.recordset.map(row => row.id), perCustomer: 1, reason: 'Bulk acceptance test', idempotencyKey: bulkKey } });
    assert.equal(bulkIssue.status, 201, JSON.stringify(bulkIssue.body));
    const bulkBatchId = Number(bulkIssue.body.data.batch.id);
    createdBatches.push(bulkBatchId);
    assert.equal(bulkIssue.body.data.batch.status, 'COMPLETED');
    assert.equal(Number((await query('SELECT COUNT(*) AS c FROM dbo.customer_vouchers WHERE batch_id = @batchId', { batchId: bulkBatchId })).recordset[0].c), 10);
    console.log('PASS V-04B Phát voucher bulk cho 10 khách hàng');

    const replay = await request(base, '/api/v1/admin/vouchers/issue', { token: adminToken, method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: { templateId, userIds: [customer.id], perCustomer: 1, reason: 'Retry', idempotencyKey } });
    assert.equal(replay.status, 201);
    assert.equal(Number(replay.body.data.batch.id), batchId);
    assert.equal(Number((await query('SELECT COUNT(*) AS c FROM dbo.customer_vouchers WHERE batch_id = @batchId', { batchId })).recordset[0].c), 1);
    console.log('PASS V-05 Retry cùng idempotency key không phát trùng');

    response = await request(base, '/api/v1/vouchers/wallet', { token: customerToken });
    assert.equal(response.status, 200);
    assert.ok(response.body.data.items.some(row => Number(row.id) === voucherId));
    response = await request(base, '/api/v1/vouchers/notifications', { token: customerToken });
    assert.equal(response.status, 200);
    assert.ok(response.body.data.items.some(row => Number(row.customer_voucher_id) === voucherId));
    console.log('PASS V-06 Voucher xuất hiện trong Ví và notification');

    const sample = (await query('SELECT TOP 1 pv.id AS variant_id, pv.variant_price AS price FROM dbo.product_variants pv JOIN dbo.products p ON p.id = pv.product_id WHERE p.is_active = 1 AND pv.stock_quantity > 0 AND pv.variant_price IS NOT NULL')).recordset[0];
    assert.ok(sample, 'DB phải có biến thể còn hàng để kiểm tra checkout voucher');
    response = await request(base, `/api/v1/vouchers/wallet/${voucherId}/validate`, { token: customerToken, method: 'POST', body: { subtotal: Number(sample.price), items: [{ variantId: sample.variant_id, quantity: 1 }] } });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(Number(response.body.data.discountAmount), Math.round(Number(sample.price) * 0.15));
    console.log('PASS V-07 Backend tự lấy giá/biến thể thật khi kiểm tra voucher');

    const denied = await request(base, `/api/v1/vouchers/wallet/${voucherId}/validate`, { token: jwt.sign({ id: secondCustomer.id, email: secondCustomer.email, fullName: secondCustomer.full_name, role: 'CUSTOMER' }, JWT_SECRET, { expiresIn: '5m' }), method: 'POST', body: { subtotal: 1, items: [{ variantId: sample.variant_id, quantity: 1 }] } });
    assert.equal(denied.status, 404);
    console.log('PASS V-08 Customer không truy cập voucher của người khác');

    const concurrencyTemplate = await request(base, '/api/v1/admin/vouchers/templates', { token: adminToken, method: 'POST', body: { name: `Temporary concurrency ${Date.now()}`, voucherType: 'FIXED', discountValue: 1000, issuanceLimit: 1, validDays: 7 } });
    assert.equal(concurrencyTemplate.status, 201);
    const limitedTemplateId = Number(concurrencyTemplate.body.data.id);
    createdTemplates.push(limitedTemplateId);
    const keys = [randomUUID(), randomUUID()];
    const concurrent = await Promise.all([customer, secondCustomer].map((target, index) => request(base, '/api/v1/admin/vouchers/issue', { token: adminToken, method: 'POST', headers: { 'Idempotency-Key': keys[index] }, body: { templateId: limitedTemplateId, userIds: [target.id], perCustomer: 1, reason: 'Concurrency acceptance', idempotencyKey: keys[index] } })));
    const limitedBatchIds = concurrent.filter(item => item.status === 201).map(item => Number(item.body.data.batch.id));
    createdBatches.push(...limitedBatchIds);
    const issuedCount = Number((await query('SELECT issued_count FROM dbo.voucher_templates WHERE id = @id', { id: limitedTemplateId })).recordset[0].issued_count);
    assert.ok(issuedCount <= 1, `issued_count=${issuedCount}`);
    console.log('PASS V-09 Hai request đồng thời không vượt giới hạn phát hành');

    const campaignTemplate = await request(base, '/api/v1/admin/vouchers/templates', { token: adminToken, method: 'POST', body: { name: `Temporary campaign ${Date.now()}`, voucherType: 'PERCENT', discountValue: 5, issuanceLimit: 5, validDays: 7 } });
    assert.equal(campaignTemplate.status, 201);
    const campaignTemplateId = Number(campaignTemplate.body.data.id);
    createdTemplates.push(campaignTemplateId);
    const campaign = await request(base, '/api/v1/admin/vouchers/campaigns', { token: adminToken, method: 'POST', body: { name: `Acceptance campaign ${Date.now()}`, campaignCode: `TEST-${Date.now()}`, templateId: campaignTemplateId, targetRules: {}, maxRecipients: 1, perCustomer: 1 } });
    assert.equal(campaign.status, 201, JSON.stringify(campaign.body));
    const campaignId = Number(campaign.body.data.id);
    createdCampaigns.push(campaignId);
    const executed = await request(base, `/api/v1/admin/vouchers/campaigns/${campaignId}/execute`, { token: adminToken, method: 'POST', body: {} });
    assert.equal(executed.status, 200, JSON.stringify(executed.body));
    if (executed.body.data?.batch?.id) createdBatches.push(Number(executed.body.data.batch.id));
    assert.ok(['COMPLETED', 'PARTIAL'].includes(executed.body.data.batch.status));
    console.log('PASS V-10 Tạo và thực thi chiến dịch theo nhóm khách hàng');

    const revoke = await request(base, `/api/v1/admin/vouchers/customer-vouchers/${voucherId}/revoke`, { token: adminToken, method: 'POST', body: { reason: 'Acceptance revoke' } });
    assert.equal(revoke.status, 200);
    const revoked = await query('SELECT status FROM dbo.customer_vouchers WHERE id = @id', { id: voucherId });
    assert.equal(revoked.recordset[0].status, 'REVOKED');
    console.log('PASS V-11 Thu hồi voucher chưa sử dụng và lưu trạng thái');

    const stats = await request(base, '/api/v1/admin/vouchers/stats', { token: adminToken });
    assert.equal(stats.status, 200);
    const history = await request(base, '/api/v1/admin/vouchers/history?limit=5', { token: adminToken });
    assert.equal(history.status, 200);
    console.log('PASS V-12 Admin xem được thống kê và lịch sử phát');
    console.log('VOUCHER_ACCEPTANCE_SUMMARY total=13 failed=0');
  } finally {
    for (const batchId of [...new Set(createdBatches)]) await cleanupBatch(batchId);
    for (const campaignId of createdCampaigns) await query('DELETE FROM dbo.voucher_campaigns WHERE id = @id', { id: campaignId });
    for (const templateId of createdTemplates) await query('DELETE FROM dbo.voucher_templates WHERE id = @id', { id: templateId });
    await new Promise(resolve => server.close(resolve));
    const pool = await poolPromise;
    await pool.close();
  }
}

main().catch(error => { console.error('VOUCHER_ACCEPTANCE_FAILED', error); process.exitCode = 1; });

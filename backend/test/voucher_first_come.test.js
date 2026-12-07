/* Live SQL Server acceptance test for first-come voucher campaigns. */
process.env.VOUCHER_EMAIL_DISABLED = 'true';
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const { query, poolPromise } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');
const app = require('../src/app');

async function request(base, path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

async function cleanupCampaign(campaignId) {
  const batches = await query('SELECT id FROM dbo.voucher_issuance_batches WHERE campaign_id = @id', { id: Number(campaignId) });
  for (const row of batches.recordset || []) {
    const batchId = Number(row.id);
    await query('DELETE FROM dbo.voucher_notifications WHERE customer_voucher_id IN (SELECT id FROM dbo.customer_vouchers WHERE batch_id = @id)', { id: batchId });
    await query('DELETE FROM dbo.voucher_email_deliveries WHERE customer_voucher_id IN (SELECT id FROM dbo.customer_vouchers WHERE batch_id = @id)', { id: batchId });
    await query('DELETE FROM dbo.voucher_audit_logs WHERE batch_id = @id OR customer_voucher_id IN (SELECT id FROM dbo.customer_vouchers WHERE batch_id = @id)', { id: batchId });
    await query('UPDATE dbo.voucher_issuance_recipients SET customer_voucher_id = NULL WHERE batch_id = @id', { id: batchId });
    await query('DELETE FROM dbo.customer_vouchers WHERE batch_id = @id', { id: batchId });
    await query('DELETE FROM dbo.voucher_issuance_recipients WHERE batch_id = @id', { id: batchId });
    await query('DELETE FROM dbo.voucher_issuance_batches WHERE id = @id', { id: batchId });
  }
  await query('DELETE FROM dbo.voucher_campaigns WHERE id = @id', { id: Number(campaignId) });
}

async function main() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let templateId = null;
  let campaignId = null;
  try {
    const adminResult = await query("SELECT TOP 1 u.id, u.email, u.full_name FROM dbo.users u JOIN dbo.roles r ON r.id = u.role_id WHERE r.role_name = N'ADMIN' ORDER BY u.id");
    const customersResult = await query("SELECT TOP 2 u.id, u.email, u.full_name FROM dbo.users u JOIN dbo.roles r ON r.id = u.role_id WHERE r.role_name = N'CUSTOMER' AND COALESCE(u.is_active, 1) = 1 ORDER BY u.id");
    assert.ok(adminResult.recordset[0]);
    assert.equal(customersResult.recordset.length, 2);
    const admin = adminResult.recordset[0];
    const customers = customersResult.recordset;
    const tokenFor = user => jwt.sign({ id: user.id, email: user.email, fullName: user.full_name, role: user === admin ? 'ADMIN' : 'CUSTOMER' }, JWT_SECRET, { expiresIn: '5m' });
    const adminToken = tokenFor(admin);
    const firstCustomerToken = tokenFor(customers[0]);
    const secondCustomerToken = tokenFor(customers[1]);

    const template = await request(base, '/api/v1/admin/vouchers/templates', { token: adminToken, method: 'POST', body: { name: `Temporary first come ${Date.now()}`, voucherType: 'FIXED', discountValue: 1000, issuanceLimit: 1, validDays: 7 } });
    assert.equal(template.status, 201, JSON.stringify(template.body));
    templateId = Number(template.body.data.id);
    const campaign = await request(base, '/api/v1/admin/vouchers/campaigns', { token: adminToken, method: 'POST', body: { name: `First come acceptance ${Date.now()}`, campaignCode: `FC-${Date.now()}`, issuanceMode: 'FIRST_COME', templateId, targetRules: {}, maxRecipients: 1, perCustomer: 1 } });
    assert.equal(campaign.status, 201, JSON.stringify(campaign.body));
    campaignId = Number(campaign.body.data.id);
    assert.equal(campaign.body.data.issuance_mode, 'FIRST_COME');
    const deniedExecute = await request(base, `/api/v1/admin/vouchers/campaigns/${campaignId}/execute`, { token: adminToken, method: 'POST', body: {} });
    assert.equal(deniedExecute.status, 409);
    console.log('PASS FC-00 Admin không thể phát trước chiến dịch first-come');

    const visible = await request(base, '/api/v1/vouchers/campaigns', { token: firstCustomerToken });
    assert.equal(visible.status, 200, JSON.stringify(visible.body));
    assert.equal(visible.body.data.items.find(item => Number(item.id) === campaignId)?.canClaim, true);
    console.log('PASS FC-01 Khách hàng nhìn thấy chiến dịch first-come và đủ điều kiện nhận');

    const claims = await Promise.all([
      request(base, `/api/v1/vouchers/campaigns/${campaignId}/claim`, { token: firstCustomerToken, method: 'POST', body: {} }),
      request(base, `/api/v1/vouchers/campaigns/${campaignId}/claim`, { token: secondCustomerToken, method: 'POST', body: {} })
    ]);
    assert.equal(claims.filter(item => item.status === 201).length, 1);
    assert.equal(claims.filter(item => item.status === 409).length, 1);
    const issued = await query('SELECT issued_count, status FROM dbo.voucher_campaigns WHERE id = @id', { id: campaignId });
    assert.equal(Number(issued.recordset[0].issued_count), 1);
    assert.equal(issued.recordset[0].status, 'COMPLETED');
    console.log('PASS FC-02 Hai request đồng thời chỉ có một khách nhận được voucher');

    const replay = await request(base, `/api/v1/vouchers/campaigns/${campaignId}/claim`, { token: firstCustomerToken, method: 'POST', body: {} });
    assert.equal(replay.status, 409);
    const vouchers = await query('SELECT COUNT(*) AS total FROM dbo.customer_vouchers WHERE campaign_id = @id', { id: campaignId });
    assert.equal(Number(vouchers.recordset[0].total), 1);
    console.log('PASS FC-03 Replay không phát trùng và tổng voucher không vượt quota');
  } finally {
    if (campaignId) await cleanupCampaign(campaignId);
    if (templateId) await query('DELETE FROM dbo.voucher_templates WHERE id = @id', { id: templateId });
    await new Promise(resolve => server.close(resolve));
    const pool = await poolPromise;
    await pool.close();
  }
}

main().catch(error => { console.error('VOUCHER_FIRST_COME_FAILED', error); process.exitCode = 1; });

/* Live SQL Server acceptance tests for voucher business invariants. */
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
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

async function cleanupCampaign(campaignId) {
  if (!campaignId) return;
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
  const templateIds = [];
  const campaignIds = [];
  try {
    const adminResult = await query("SELECT TOP 1 u.id, u.email, u.full_name FROM dbo.users u JOIN dbo.roles r ON r.id = u.role_id WHERE r.role_name = N'ADMIN' ORDER BY u.id");
    assert.ok(adminResult.recordset[0]);
    const admin = adminResult.recordset[0];
    const adminToken = jwt.sign({ id: admin.id, email: admin.email, fullName: admin.full_name, role: 'ADMIN' }, JWT_SECRET, { expiresIn: '5m' });

    let response = await request(base, '/api/v1/admin/vouchers/templates', {
      token: adminToken,
      method: 'POST',
      body: { name: `Temporary business rules ${Date.now()}`, voucherType: 'FIXED', discountValue: 1000, issuanceLimit: 9, validDays: 7 }
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    const templateId = Number(response.body.data.id);
    templateIds.push(templateId);

    response = await request(base, '/api/v1/admin/vouchers/campaigns', {
      token: adminToken,
      method: 'POST',
      body: { name: `Over quota ${Date.now()}`, campaignCode: `RULE-${Date.now()}`, issuanceMode: 'FIRST_COME', templateId, targetRules: {}, maxRecipients: 100, perCustomer: 1 }
    });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    assert.match(JSON.stringify(response.body), /9/);
    console.log('PASS BR-01 Còn 9 voucher không cho tạo chiến dịch yêu cầu 100 khách nhận');

    response = await request(base, '/api/v1/admin/vouchers/campaigns', {
      token: adminToken,
      method: 'POST',
      body: { name: `Per customer over quota ${Date.now()}`, campaignCode: `RULE-${Date.now()}-2`, issuanceMode: 'FIRST_COME', templateId, targetRules: {}, maxRecipients: 5, perCustomer: 2 }
    });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    console.log('PASS BR-02 Kiểm tra tổng quota = giới hạn khách nhận x voucher mỗi khách');

    response = await request(base, '/api/v1/admin/vouchers/campaigns', {
      token: adminToken,
      method: 'POST',
      body: { name: `No limit first come ${Date.now()}`, campaignCode: `RULE-${Date.now()}-3`, issuanceMode: 'FIRST_COME', templateId, targetRules: {}, perCustomer: 1 }
    });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    console.log('PASS BR-03 First-come bắt buộc có giới hạn khách nhận');

    response = await request(base, '/api/v1/admin/vouchers/campaigns', {
      token: adminToken,
      method: 'POST',
      body: { name: `Expired window ${Date.now()}`, campaignCode: `RULE-${Date.now()}-4`, issuanceMode: 'CAMPAIGN', templateId, targetRules: {}, maxRecipients: 1, perCustomer: 1, claimEndsAt: new Date(Date.now() - 60000).toISOString() }
    });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    console.log('PASS BR-04 Không cho tạo chiến dịch đã hết thời gian nhận');

    response = await request(base, '/api/v1/admin/vouchers/campaigns', {
      token: adminToken,
      method: 'POST',
      body: { name: `Draft execution ${Date.now()}`, campaignCode: `RULE-${Date.now()}-5`, issuanceMode: 'CAMPAIGN', templateId, targetRules: {}, maxRecipients: 1, perCustomer: 1 }
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    const draftCampaignId = Number(response.body.data.id);
    campaignIds.push(draftCampaignId);
    response = await request(base, `/api/v1/admin/vouchers/campaigns/${draftCampaignId}/status`, { token: adminToken, method: 'PATCH', body: { status: 'DRAFT' } });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    response = await request(base, `/api/v1/admin/vouchers/campaigns/${draftCampaignId}/execute`, { token: adminToken, method: 'POST', body: {} });
    assert.equal(response.status, 409, JSON.stringify(response.body));
    console.log('PASS BR-05 Không cho API phát chiến dịch đang ở trạng thái nháp');
    response = await request(base, '/api/v1/admin/vouchers/campaigns', {
      token: adminToken,
      method: 'POST',
      body: { name: `Editable campaign ${Date.now()}`, campaignCode: `RULE-${Date.now()}-6`, issuanceMode: 'CAMPAIGN', templateId, targetRules: {}, maxRecipients: 1, perCustomer: 1 }
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    const editableCampaignId = Number(response.body.data.id);
    campaignIds.push(editableCampaignId);
    response = await request(base, `/api/v1/admin/vouchers/campaigns/${editableCampaignId}`, {
      token: adminToken,
      method: 'PATCH',
      body: { name: `Edited campaign ${Date.now()}`, description: 'Đã cập nhật trước khi phát' }
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.data.name.startsWith('Edited campaign'), true);
    console.log('PASS BR-06 Cho sửa chiến dịch khi chưa phát và giữ được dữ liệu cấu hình');

    response = await request(base, `/api/v1/admin/vouchers/campaigns/${editableCampaignId}`, { token: adminToken, method: 'DELETE' });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.data.deleted, true);
    console.log('PASS BR-07 Cho xóa chiến dịch khi chưa phát');
  } finally {
    for (const campaignId of campaignIds) await cleanupCampaign(campaignId);
    for (const templateId of templateIds) await query('DELETE FROM dbo.voucher_templates WHERE id = @id', { id: templateId });
    await new Promise(resolve => server.close(resolve));
    const pool = await poolPromise;
    await pool.close();
  }
}

main().catch(error => { console.error('VOUCHER_BUSINESS_RULES_FAILED', error); process.exitCode = 1; });

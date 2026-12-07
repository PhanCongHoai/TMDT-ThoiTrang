const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { query, poolPromise } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');

(async () => {
  try {
    const admin = (await query(`
      SELECT TOP 1 u.id, u.email, u.full_name
      FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.role_name = 'ADMIN' AND COALESCE(u.is_active, 1) = 1
      ORDER BY u.id
    `)).recordset[0];
    assert.ok(admin, 'Active admin is required');
    const token = jwt.sign({ id: admin.id, email: admin.email, role: 'ADMIN', fullName: admin.full_name }, JWT_SECRET, { expiresIn: '5m' });
    const response = await fetch('http://127.0.0.1:5000/api/v1/admin/reports/ai-audit?limit=5', {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.status, 'success');
    assert.ok(body.data && body.data.summary);
    assert.ok(Array.isArray(body.data.toolDistribution));
    console.log('PASS AI admin audit endpoint returns tool/status/provider metrics');
  } finally {
    await poolPromise.then(pool => pool.close());
  }
})().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

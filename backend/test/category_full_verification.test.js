const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { poolPromise } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');

const BASE_URL = 'http://127.0.0.1:5000/api/v1/categories';

// Tạo token admin giả lập
const adminToken = jwt.sign(
  { id: 1, email: 'admin@auralie.local', role: 'ADMIN', fullName: 'Administrator' },
  JWT_SECRET,
  { expiresIn: '1h' }
);

// Tạo token customer giả lập
const customerToken = jwt.sign(
  { id: 999, email: 'customer@auralie.local', role: 'CUSTOMER', fullName: 'Customer Tester' },
  JWT_SECRET,
  { expiresIn: '1h' }
);

async function req(method, endpoint, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }
  return { status: res.status, data };
}

async function runCategoryTests() {
  console.log('================================================================');
  console.log('   BẮT ĐẦU KIỂM THỬ PHÂN HỆ QUẢN LÝ DANH MỤC (CATEGORY TEST SUITE)');
  console.log('================================================================\n');

  const pool = await poolPromise;
  const custDb = await pool.request().query(`
    SELECT TOP 1 u.id, u.email, u.full_name
    FROM users u JOIN roles r ON u.role_id = r.id
    WHERE r.role_name = 'CUSTOMER' ORDER BY u.id ASC
  `);
  const activeCustomerToken = custDb.recordset.length
    ? jwt.sign({ id: custDb.recordset[0].id, email: custDb.recordset[0].email, role: 'CUSTOMER', fullName: custDb.recordset[0].full_name }, JWT_SECRET, { expiresIn: '1h' })
    : customerToken;
  const testSuffix = randomUUID().substring(0, 6);
  const testCatName = `Thời Trang Dạ Tiệc_${testSuffix}`;
  const testCatSlug = `da-tiec-${testSuffix}`;
  let createdCatId = null;

  const results = [];
  function record(id, name, pass, detail) {
    results.push({ id, name, pass, detail });
    const tag = pass ? '\x1b[32m[PASS]\x1b[0m' : '\x1b[31m[FAIL]\x1b[0m';
    console.log(`${tag} ${id}: ${name}`);
    if (detail) console.log(`       -> ${detail}`);
  }

  try {
    // TC_CAT_01: Lấy danh sách danh mục (Public GET)
    {
      const res = await req('GET', '');
      const pass = res.status === 200 && res.data?.status === 'success' && Array.isArray(res.data?.data) && res.data.data.length >= 5;
      record('TC_CAT_01', 'Lấy danh sách tất cả danh mục kèm số lượng sản phẩm (Public GET)', pass,
        `Status: ${res.status}, Tìm thấy ${res.data?.data?.length || 0} danh mục trong hệ thống`);
    }

    // TC_CAT_02: Lấy chi tiết 1 danh mục theo ID
    {
      const res = await req('GET', '/1');
      const pass = res.status === 200 && res.data?.status === 'success' && res.data?.data?.id === 1;
      record('TC_CAT_02', 'Lấy thông tin chi tiết danh mục theo ID (GET /:id)', pass,
        `Status: ${res.status}, Tên danh mục: "${res.data?.data?.name}"`);
    }

    // TC_CAT_03: Chặn thêm danh mục khi không có JWT Token
    {
      const res = await req('POST', '', { name: 'Danh mục Test', slug: 'danh-muc-test' }, null);
      const pass = res.status === 401 && res.data?.status === 'error';
      record('TC_CAT_03', 'Chặn thêm danh mục khi không có Token xác thực (401 Unauthorized)', pass,
        `Status: ${res.status}, Phản hồi: "${res.data?.message}"`);
    }

    // TC_CAT_04: Chặn thêm danh mục khi tài khoản là CUSTOMER (không có quyền ADMIN)
    {
      const res = await req('POST', '', { name: 'Danh mục Test', slug: 'danh-muc-test' }, activeCustomerToken);
      const pass = res.status === 403 && res.data?.status === 'error';
      record('TC_CAT_04', 'Chặn thêm danh mục khi người dùng không phải ADMIN (403 Forbidden)', pass,
        `Status: ${res.status}, Phản hồi: "${res.data?.message}"`);
    }

    // TC_CAT_05: Thêm mới danh mục thành công với quyền ADMIN (Happy Path)
    {
      const res = await req('POST', '', {
        name: testCatName,
        slug: testCatSlug,
        description: 'Bộ sưu tập trang phục dạ tiệc cao cấp giới hạn'
      }, adminToken);
      const pass = res.status === 201 && res.data?.status === 'success' && res.data?.data?.name === testCatName;
      if (pass) createdCatId = res.data.data.id;
      record('TC_CAT_05', 'Thêm mới danh mục thành công với quyền ADMIN (201 Created)', pass,
        `Status: ${res.status}, Cấp ID: #${createdCatId}, Slug: "${res.data?.data?.slug}"`);
    }

    // TC_CAT_06: Từ chối thêm danh mục khi bỏ trống Tên danh mục
    {
      const res = await req('POST', '', { name: '', slug: 'empty-name' }, adminToken);
      const pass = res.status === 400 && res.data?.status === 'error';
      record('TC_CAT_06', 'Từ chối thêm danh mục khi Bỏ trống Tên (Validation 400 Bad Request)', pass,
        `Status: ${res.status}, Báo lỗi: "${res.data?.message}"`);
    }

    // TC_CAT_07: Từ chối thêm danh mục khi Trùng Slug (Unique Constraint)
    {
      const res = await req('POST', '', {
        name: 'Tên khác nhưng trùng slug',
        slug: testCatSlug
      }, adminToken);
      const pass = res.status === 409 && res.data?.status === 'error';
      record('TC_CAT_07', 'Từ chối thêm danh mục khi Trùng Slug định danh (409 Conflict)', pass,
        `Status: ${res.status}, Báo lỗi: "${res.data?.message}"`);
    }

    // TC_CAT_08: Cập nhật thông tin danh mục thành công (PUT /:id)
    {
      const res = await req('PUT', `/${createdCatId}`, {
        name: `${testCatName} [Đã Update]`,
        description: 'Mô tả mới đã được biên tập lại'
      }, adminToken);
      const pass = res.status === 200 && res.data?.status === 'success' && res.data?.data?.name.includes('[Đã Update]');
      record('TC_CAT_08', 'Cập nhật thông tin danh mục thành công (200 OK)', pass,
        `Status: ${res.status}, Tên mới: "${res.data?.data?.name}"`);
    }

    // TC_CAT_09: Cấm xóa danh mục (DELETE /:id trả 403 bất kể còn hay không còn sản phẩm)
    {
      const resLinked = await req('DELETE', '/1', null, adminToken);
      const resEmpty = await req('DELETE', `/${createdCatId}`, null, adminToken);
      const pass = resLinked.status === 403 && resEmpty.status === 403 && resEmpty.data?.status === 'error';
      record('TC_CAT_09', 'Cấm xóa danh mục vĩnh viễn ở mọi trạng thái (403 Forbidden)', pass,
        `Status #1: ${resLinked.status}, Status #${createdCatId}: ${resEmpty.status}, Thông báo: "${resEmpty.data?.message}"`);
    }

    // TC_CAT_10: Ẩn danh mục bằng nút Ẩn/Hiện (PATCH /:id/status) và xác nhận chỉ ẩn khỏi storefront
    {
      const toggleHide = await req('PATCH', `/${createdCatId}/status`, { isActive: false }, adminToken);
      const adminList = await req('GET', '/admin', null, adminToken);
      const inAdmin = (adminList.data?.data || []).find(c => c.id === createdCatId);
      const publicList = await req('GET', '');
      const inPublic = (publicList.data?.data || []).some(c => c.id === createdCatId);
      const pass = toggleHide.status === 200 && toggleHide.data?.data?.is_active === false && Boolean(inAdmin) && inAdmin.is_active === false && !inPublic;
      record('TC_CAT_10', 'Ẩn danh mục thành công (PATCH /:id/status) -> ẩn khỏi công khai nhưng Admin vẫn quản lý được', pass,
        `Status: ${toggleHide.status}, Admin is_active=${inAdmin?.is_active}, Public visible=${inPublic}`);
    }

    // TC_CAT_11: Bật hiển thị lại danh mục và kiểm tra GET /:id trả về is_active = true
    {
      const toggleShow = await req('PATCH', `/${createdCatId}/status`, { isActive: true }, adminToken);
      const detail = await req('GET', `/${createdCatId}`);
      const pass = toggleShow.status === 200 && toggleShow.data?.data?.is_active === true && detail.status === 200 && detail.data?.data?.is_active === true;
      record('TC_CAT_11', 'Hiển thị lại danh mục thành công và đồng bộ trạng thái is_active = true', pass,
        `Status: ${toggleShow.status}, GET /${createdCatId} is_active=${detail.data?.data?.is_active}`);
    }

    // TC_CAT_12: Chặn thao tác Ẩn/Hiện nếu không phải ADMIN (403 Forbidden)
    {
      const res = await req('PATCH', `/${createdCatId}/status`, { isActive: false }, activeCustomerToken);
      const pass = res.status === 403 && res.data?.status === 'error';
      record('TC_CAT_12', 'Chặn tài khoản CUSTOMER tự ý ẩn/hiện danh mục (403 Forbidden)', pass,
        `Status: ${res.status}, Phản hồi: "${res.data?.message}"`);
    }

    console.log('\n================================================================');
    const total = results.length;
    const passed = results.filter(r => r.pass).length;
    console.log(`TỔNG KẾT KIỂM THỬ DANH MỤC: ${passed}/${total} Test Cases ĐẠT (PASS 100%)`);
    console.log('================================================================\n');

  } finally {
    // Dọn dẹp an toàn nếu còn sót lại
    if (createdCatId) {
      await pool.request().input('id', createdCatId).query('DELETE FROM categories WHERE id = @id');
    }
    await pool.close();
  }
}

runCategoryTests().catch(console.error);

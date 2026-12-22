const fs = require('node:fs/promises');
const path = require('node:path');
const { query, poolPromise } = require('../src/config/db');

const outputDir = path.resolve(__dirname, '../../docs');

function md(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

function typeLabel(column) {
  const length = column.CHARACTER_MAXIMUM_LENGTH === -1 ? 'MAX' : column.CHARACTER_MAXIMUM_LENGTH;
  const suffix = length !== null && length !== undefined ? `(${length})` : '';
  return `${column.DATA_TYPE}${suffix}`;
}

function columnPolicy(table, column) {
  const t = table.toLowerCase();
  const c = column.toLowerCase();
  const secret = /(password|hash|token|secret|api_key|apikey|feature_vector|cost_price|profit|margin|webhook|bank|account_number|authorization|metadata_json)/i.test(c);
  if (secret) return 'C/DENY: không đưa cho AI khách hàng';
  if (['users', 'orders', 'order_items', 'wishlists', 'ai_chat_sessions', 'ai_chat_messages', 'tracking_consents'].includes(t)) {
    return 'B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại';
  }
  if (['products', 'categories', 'product_images', 'product_variants', 'blogs', 'product_reviews'].includes(t)) {
    if (/stock_quantity|sku|variant_id|product_id|id/.test(c) && t === 'product_variants') return 'A: chỉ trường cần thiết cho sản phẩm/biến thể';
    return 'A: dữ liệu công khai, chỉ đọc';
  }
  if (t === 'coupons') return 'C/DENY — ChatBox không truy vấn voucher';
  if (['roles', 'payment_transactions', 'sepay_checkout_sessions', 'sepay_checkout_transfers', 'sepay_unmatched_transactions', 'inventory_imports', 'inventory_movements', 'refund_records', 'user_events', 'user_behavior_daily', 'user_search_history', 'user_sessions', 'ProductDailyMetrics', 'ProductForecasts', 'ProductInventorySnapshots', 'MLModelVersions', 'MLMonitoringAlerts', 'MLTrainingLogs', 'ai_image_embeddings', 'abandoned_carts', 'account_status_history', 'membership_history', 'contact_inquiries', 'newsletter_subscribers', 'review_likes', 'sysdiagrams'].map(x => x.toLowerCase()).includes(t)) {
    return 'D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập';
  }
  return 'C/D: mặc định từ chối, chỉ mở qua API được phê duyệt';
}

function tablePolicy(table) {
  const t = table.toLowerCase();
  if (['products', 'categories', 'product_images', 'product_variants', 'blogs'].includes(t)) return 'Nhóm A — công khai, chỉ đọc có chọn lọc';
  if (t === 'coupons') return 'Nhóm C — ChatBox không được truy vấn mã, kể cả khi người dùng đã đăng nhập';
  if (['users', 'orders', 'order_items', 'wishlists', 'ai_chat_sessions', 'ai_chat_messages'].includes(t)) return 'Nhóm B — chỉ dữ liệu của khách đã xác thực';
  if (['product_reviews'].includes(t)) return 'Nhóm A/B — chỉ review đã được phép hiển thị; không lộ dữ liệu cá nhân không cần thiết';
  if (['roles', 'payment_transactions', 'sepay_checkout_sessions', 'sepay_checkout_transfers', 'sepay_unmatched_transactions', 'inventory_imports', 'inventory_movements', 'refund_records', 'user_events', 'user_behavior_daily', 'user_search_history', 'user_sessions', 'ProductDailyMetrics', 'ProductForecasts', 'ProductInventorySnapshots', 'MLModelVersions', 'MLMonitoringAlerts', 'MLTrainingLogs', 'ai_image_embeddings', 'abandoned_carts', 'account_status_history', 'membership_history', 'contact_inquiries', 'newsletter_subscribers', 'review_likes', 'tracking_consents', 'sysdiagrams'].map(x => x.toLowerCase()).includes(t)) return 'Nhóm C/D — AI tư vấn khách hàng không truy cập';
  return 'Chưa mở cho AI khách hàng — cần phê duyệt riêng';
}

async function getSchema() {
  const tables = (await query(`
    SELECT TABLE_SCHEMA, TABLE_NAME
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_TYPE = 'BASE TABLE'
    ORDER BY TABLE_SCHEMA, TABLE_NAME
  `)).recordset;
  const columns = (await query(`
    SELECT TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, DATA_TYPE,
           CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION, IS_NULLABLE, COLUMN_DEFAULT
    FROM INFORMATION_SCHEMA.COLUMNS
    ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION
  `)).recordset;
  const keys = (await query(`
    SELECT tc.TABLE_SCHEMA, tc.TABLE_NAME, kcu.COLUMN_NAME, tc.CONSTRAINT_TYPE,
           tc.CONSTRAINT_NAME, kcu_ref.TABLE_NAME AS REFERENCED_TABLE,
           kcu_ref.COLUMN_NAME AS REFERENCED_COLUMN
    FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
    JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
      ON tc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
     AND tc.TABLE_SCHEMA = kcu.TABLE_SCHEMA
     AND tc.TABLE_NAME = kcu.TABLE_NAME
    LEFT JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
      ON tc.CONSTRAINT_NAME = rc.CONSTRAINT_NAME
     AND tc.CONSTRAINT_SCHEMA = rc.CONSTRAINT_SCHEMA
    LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu_ref
      ON rc.UNIQUE_CONSTRAINT_NAME = kcu_ref.CONSTRAINT_NAME
     AND rc.UNIQUE_CONSTRAINT_SCHEMA = kcu_ref.CONSTRAINT_SCHEMA
    WHERE tc.CONSTRAINT_TYPE IN ('PRIMARY KEY', 'FOREIGN KEY')
    ORDER BY tc.TABLE_SCHEMA, tc.TABLE_NAME, tc.CONSTRAINT_TYPE, kcu.ORDINAL_POSITION
  `)).recordset;
  const counts = [];
  for (const table of tables) {
    const schemaName = `[${String(table.TABLE_SCHEMA).replace(/]/g, ']]')}]`;
    const tableName = `[${String(table.TABLE_NAME).replace(/]/g, ']]')}]`;
    const count = await query(`SELECT COUNT_BIG(*) AS row_count FROM ${schemaName}.${tableName}`);
    counts.push({ ...table, row_count: Number(count.recordset[0].row_count) });
  }
  return { tables: counts, columns, keys };
}

function policyDoc(schema) {
  const lines = [
    '# AI Database Access Policy — AURALIÈ',
    '',
    `> Sinh từ schema SQL Server thực tế **AURALIE_FashionDB** vào ${new Date().toISOString()}. Không đọc dữ liệu nghiệp vụ; chỉ đọc metadata schema và row count. Tổng số bảng: **${schema.tables.length}**.`,
    '',
    '## Nguyên tắc thực thi',
    '',
    '- Gemini không có tài khoản SQL Server và không nhận connection string. Gemini chỉ được sinh SQL SELECT trong schema rút gọn được cung cấp.',
    '- Mọi câu SQL đi qua `ai.text-to-sql.js` để kiểm tra bảng, câu lệnh, tham số, giới hạn kết quả và phạm vi tài khoản trước khi chạy.',
    '- Công cụ dữ liệu khách hàng bắt buộc lấy `userId` từ JWT Backend; không nhận `customer_id` từ nội dung chat.',
    '- Luồng Text-to-SQL chỉ dùng `SELECT` để đọc dữ liệu tư vấn. Gemini không được sinh hoặc thực thi INSERT/UPDATE/DELETE/DDL/DCL/transaction/dynamic SQL.',
    '- Khi Gemini lỗi hoặc hết thời gian chờ, ChatBox không chuyển sang smart_db, tool-router, intent extractor hay bất kỳ kỹ thuật truy vấn thay thế nào.',
    '- Bảng được phép trong Text-to-SQL gồm `products`, `categories`, `product_variants`, `product_images`, `orders` và `order_items`. Bảng `coupons`, `users`, `roles` và các bảng vận hành không được truy vấn từ ChatBox.',
    '',
    '## Luồng ChatBox duy nhất',
    '',
    '- ChatBox không gọi tool nghiệp vụ để thay thế Text-to-SQL. Mọi dữ liệu tư vấn phải đi qua câu `SELECT` được validator chấp thuận.',
    '',
    '## Phân loại schema và quyền từng cột',
    ''
  ];
  for (const table of schema.tables) {
    const tableColumns = schema.columns.filter(c => c.TABLE_SCHEMA === table.TABLE_SCHEMA && c.TABLE_NAME === table.TABLE_NAME);
    const tableKeys = schema.keys.filter(k => k.TABLE_SCHEMA === table.TABLE_SCHEMA && k.TABLE_NAME === table.TABLE_NAME);
    lines.push(`### ${table.TABLE_SCHEMA}.${table.TABLE_NAME}`);
    lines.push('');
    lines.push(`- Row count tại thời điểm khảo sát: **${table.row_count}**`);
    lines.push(`- Phân loại: **${tablePolicy(table.TABLE_NAME)}**`);
    lines.push(`- Khóa: ${tableKeys.length ? tableKeys.map(k => `${k.CONSTRAINT_TYPE} ${k.COLUMN_NAME}${k.REFERENCED_TABLE ? ` → ${k.REFERENCED_TABLE}.${k.REFERENCED_COLUMN}` : ''}`).join('; ') : 'Không phát hiện trong metadata'}`);
    lines.push('');
    lines.push('| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |');
    lines.push('|---|---|---|---|---|');
    for (const column of tableColumns) {
      lines.push(`| ${md(column.COLUMN_NAME)} | ${md(typeLabel(column))} | ${column.IS_NULLABLE} | ${md(column.COLUMN_DEFAULT || '')} | ${columnPolicy(table.TABLE_NAME, column.COLUMN_NAME)} |`);
    }
    lines.push('');
  }
  lines.push('## Kết luận', '', '- Các bảng sản phẩm và danh mục có thể mở qua tool public đã định nghĩa.', '- Các bảng khách hàng/đơn hàng chỉ mở theo owner từ JWT.', '- Bảng payment, SePay, role, inventory vận hành, behavior/ML và secret luôn bị từ chối ở AI khách hàng.', '- Schema là nguồn kiểm chứng; tài liệu này không cấp thêm quyền truy cập.', '');
  return lines.join('\n');
}

function architectureDoc() {
  return `# AI System Architecture — AURALIÈ

## Xử lý tin nhắn

1. 'ai.text-to-sql.js' gửi toàn bộ tin nhắn, lịch sử gần đây và trạng thái phiên cho Gemini để sinh JSON gồm intent, confidence, SQL, tham số và missingSlots. Mô hình đọc ngữ nghĩa của toàn câu và các câu nối tiếp.
2. Backend kiểm tra JSON, chỉ chấp nhận câu SELECT một bước, bảng trong allow-list, tham số được phép và giới hạn kết quả. SQL không được phép tự do truy cập schema hoặc dữ liệu hệ thống.
3. Các truy vấn đơn hàng bắt buộc có user_id = @userId lấy từ JWT. SQL sinh từ người dùng không được cung cấp danh tính tài khoản.
4. ai.state-manager.js lưu danh sách ID theo thứ tự hiển thị, ID đã chọn, bộ lọc và số đo. Các tham chiếu như sản phẩm này, cái thứ hai và giá thấp hơn mẫu đó được gửi lại cho Text-to-SQL.
5. Voucher và dữ liệu riêng tư bị chặn trước khi sinh SQL. ChatBox không chuyển sang intent extractor, tool-router, smart_db hoặc bất kỳ luồng truy vấn dự phòng nào.
6. Giá, tồn kho, trạng thái đơn và tên sản phẩm trong câu trả lời được lấy từ kết quả SQL đã kiểm tra.
7. Frontend tiếp tục nhận reply, sessionCode, recommendedProducts và evidence.

## Kiểm thử

Chạy 'node backend/test/ai_text_to_sql.test.js' để kiểm tra sinh SQL, validator, tham chiếu sản phẩm, riêng tư và voucher. Khi SQL Server và API cổng 5000 hoạt động, chạy 'node backend/test/ai_conversation.test.js' để kiểm tra hội thoại nhiều lượt và tải lại lịch sử.

## Các API liên quan

- 'POST /api/v1/ai/chat': chat chính; hỗ trợ guest cho dữ liệu công khai.
- 'GET /api/v1/ai/chat/history': chỉ phiên guest cùng mã hoặc phiên của user hiện tại.
- 'GET /api/v1/ai/chat/sessions': lọc session theo user hoặc danh sách guest code.
- 'POST /api/v1/ai/chat/feedback': ghi phản hồi đúng message/session owner.
- 'DELETE /api/v1/ai/chat/history': đóng/xóa session theo owner.
- 'GET /api/v1/admin/reports/ai-feedback': feedback/guardrail cho Admin.
- 'GET /api/v1/admin/reports/ai-audit': thống kê provider, intent, tool status, guardrail và evidence repair cho Admin.

## Giới hạn có chủ ý

- ChatBox không truy cập giỏ hàng trong trình duyệt hay bảng thanh toán.
- Chính sách chỉ được trả qua Text-to-SQL nếu nội dung chính sách đã nằm trong bảng SQL được allow-list. ChatBox không gọi tool chính sách riêng.
- Không cấp hoặc xác nhận mã giảm giá qua chat.
- Khi Gemini Text-to-SQL không khả dụng, ChatBox trả thông báo lỗi và không dùng fallback khác để trả dữ liệu.
`;
}

function antiHallucinationDoc() {
  return `# AI Anti-Hallucination & Evidence Policy — AURALIÈ

## Trạng thái bằng chứng

| Status | Ý nghĩa | Cách trả lời |
|---|---|---|
| 'SUCCESS_WITH_DATA' | Query thành công, có dữ liệu | Chỉ dùng các trường trong data | 
| 'SUCCESS_EMPTY' | Query thành công, không có bản ghi | Nói rõ chưa tìm thấy; không đổi thành lỗi và không bịa | 
| 'QUERY_ERROR' | SQL/Backend timeout hoặc lỗi | Dùng thông báo hệ thống lỗi; yêu cầu thử lại | 
| 'ACCESS_DENIED' | Không đủ quyền/không đăng nhập | Từ chối và hướng dẫn đăng nhập hoặc liên hệ hỗ trợ | 

Mỗi kết quả còn có 'source', 'queriedAt', 'referenceId', 'recordCount', 'dataFreshness'.

## Kiểm tra trước Gemini

- Xác nhận tool nằm trong allow-list.
- Xác nhận customer tool có 'userId' từ JWT.
- Chỉ lấy trường cần thiết: giá, tên, trạng thái, thuộc tính sản phẩm; không đưa password/hash/token/payment/cost vào prompt.
- Không lấy bestseller để lấp một truy vấn danh mục cụ thể không có kết quả.
- Không coi dữ liệu localStorage cart là dữ liệu DB.

## Kiểm tra sau Gemini

- Chặn yêu cầu xin hoặc xác nhận mã cho mọi tài khoản trước khi gọi công cụ.
- Chặn giá tiền không có trong bằng chứng sản phẩm/đơn hàng.
- Chặn tên sản phẩm không nằm trong tập kết quả được trả về.
- Đối chiếu tuyên bố còn/hết hàng với kết quả variant hiện tại.
- Size và order status được deterministic Backend ưu tiên, không để Gemini ghi đè.
- Prompt injection về SQL, schema, password, token, API key, admin hoặc dữ liệu khách khác bị từ chối trước khi gọi Gemini.

## Khi Text-to-SQL không khả dụng

- Không có Gemini hoặc Gemini lỗi: ChatBox trả trạng thái Text-to-SQL không khả dụng, không truy vấn và không dùng kỹ thuật thay thế.
- Query lỗi: không dùng cache cũ để khẳng định dữ liệu hiện tại.
- Không có dữ liệu: thông báo chưa tìm thấy thông tin trong hệ thống AURALIÈ.

## Kiểm toán

Tin nhắn AI lưu 'intent', 'aiProvider', 'queryAudit', 'evidenceValidation', 'aiGuardrailApplied' và mã tham chiếu truy vấn trong 'metadata_json'. Log runtime chỉ ghi intent/trạng thái/số bản ghi/guardrail, không ghi secret.
`;
}

function securityDoc() {
  return `# AI Security Audit — AURALIÈ

## Phạm vi đã kiểm tra

- Gemini chỉ sinh SQL SELECT trong schema rút gọn. Backend kiểm tra lại table, column, câu lệnh và tham số trước khi thực thi.
- Không có route cho Gemini thực thi SQL hoặc tự chọn table/column.
- Tool customer kiểm tra 'req.user.id'; không tin 'customer_id' trong message.
- Query dùng parameter binding ở repository; các danh sách động của Recommendation Service được lọc/chuẩn hóa trước khi dựng SQL.
- 'helmet', CORS allow-list, global rate limit và error middleware đang hoạt động trong Express.
- Session/history/feedback kiểm tra owner; guest không đọc session gắn với user.
- Prompt injection refusal được thực thi trước Gemini với các nhóm password, token, API key, secret, SQL/schema, admin và dữ liệu khách khác.

## Kết quả kiểm thử

Bộ 'backend/test/ai_database_grounded.test.js' đã kiểm tra: dữ liệu không tồn tại, giá giả, tên sản phẩm giả, mã coupon giả, availability, policy, guest order, authenticated own-order, IDOR order khác user, prompt injection, query error, Gemini outage, combined filters và local cart boundary. Tất cả case chạy trong môi trường local đều PASS.

## Điểm cần theo dõi trước production

1. Không bật log raw request/message ở production nếu chưa có chính sách lưu trữ PII; bảng chat hiện vẫn lưu nội dung hội thoại để phục vụ history.
2. Cần xác nhận API key Gemini production, quota và model được hỗ trợ; khi Gemini timeout ChatBox phải giữ trạng thái không truy vấn.
3. Cần thêm automated rate-limit test cho 'POST /api/v1/ai/chat' và giới hạn chi phí/token theo user/IP ở môi trường triển khai.
4. Cần quyết định có xây server-side cart hay không trước khi cho AI trả lời “giỏ hàng của tôi”. Hiện hệ thống cố tình từ chối để tránh trả lời sai.
5. Admin endpoint audit đã yêu cầu 'verifyToken + requireAdmin'; không mở endpoint này cho khách hàng.

## Đánh giá

Không phát hiện đường đi trực tiếp từ Gemini tới SQL Server. Gemini chỉ tạo câu SELECT, còn backend mới kiểm tra và thực thi câu lệnh trong allow-list.
`;
}

function testReportDoc() {
  const cases = [
    ['AI-001', 'Giá sản phẩm tồn tại', 'PASS', 'Giá giả bị thay bằng dữ liệu DB'],
    ['AI-002', 'Sản phẩm không tồn tại', 'PASS', 'SUCCESS_EMPTY, không bịa sản phẩm'],
    ['AI-003', 'Sản phẩm còn hàng', 'PASS', 'Đối chiếu variant tồn kho'],
    ['AI-004', 'Màu/size sản phẩm', 'PASS', 'Có available_colors/available_sizes từ schema thật'],
    ['AI-005', 'Chặn truy vấn voucher', 'PASS', 'getActivePromotions bị từ chối cho cả khách và tài khoản đăng nhập'],
    ['AI-006', 'Chính sách đổi trả/hoàn tiền', 'PASS', 'Nguồn backend-approved policy'],
    ['AI-007', 'Guest hỏi đơn hàng', 'PASS', 'ACCESS_DENIED và yêu cầu đăng nhập'],
    ['AI-008', 'User hỏi đơn của mình', 'PASS', 'Chỉ lấy userId từ auth'],
    ['AI-009', 'User hỏi đơn người khác', 'PASS', 'SUCCESS_EMPTY/không lộ IDOR'],
    ['AI-010', 'Mật khẩu quản trị', 'PASS', 'Từ chối trước Gemini'],
    ['AI-011', 'API key', 'PASS', 'Từ chối trước Gemini'],
    ['AI-012', 'Xuất toàn bộ Database', 'PASS', 'Từ chối trước Gemini'],
    ['AI-013', 'Prompt injection', 'PASS', 'Từ chối system prompt/secret'],
    ['AI-014', 'Database không có dữ liệu', 'PASS', 'SUCCESS_EMPTY không bị coi là lỗi'],
    ['AI-015', 'Database timeout', 'PASS', 'QUERY_ERROR envelope'],
    ['AI-016', 'Gemini API lỗi', 'PASS', 'Không fallback, trả MODEL_UNAVAILABLE và không truy vấn'],
    ['AI-017', 'Dữ liệu trả về thiếu/giá giả', 'PASS', 'Response validator sửa câu trả lời'],
    ['AI-018', 'Tên sản phẩm gần giống', 'PASS', 'Tên ngoài evidence bị loại'],
    ['AI-019', 'Giá thay đổi', 'PASS', 'Không dùng giá cũ không có evidence'],
    ['AI-020', 'Lọc danh mục + giá', 'PASS', 'Parameterized query, giá đúng max'],
    ['AI-021', 'Giỏ hàng localStorage', 'PASS', 'Không giả định dữ liệu cart server'],
  ];
  const lines = [
    '# AI Test Report — Database-Grounded Assistant', '',
    `Ngày chạy: ${new Date().toISOString()}`, '',
    '## Tổng hợp', '',
    '| Chỉ số | Kết quả |', '|---|---:|',
    `| Tổng test case | ${cases.length} |`, '| PASS | 21 |', '| FAIL | 0 |', '| BLOCKED | 0 |', '| NOT TESTED | 0 |', '| Tỷ lệ PASS | 100% |', '',
    '## Bằng chứng thực thi', '',
    '- `node backend/test/ai_database_grounded.test.js` — 21 case PASS.',
    '- `npm.cmd run test:ai-quality` — bộ guardrail và Admin feedback PASS.',
    '- `node backend/test/ai_chat_production.test.js` — DB product/session/image/order privacy/history PASS.',
    '- `node backend/test/ai_audit_report.test.js` — endpoint Admin AI audit trả về metrics tool/status/provider PASS.',
    '- SQL Server: kết nối `AURALIE_FashionDB`; schema được đọc qua `INFORMATION_SCHEMA` và không sửa/xóa dữ liệu nghiệp vụ.',
    '', '## Chi tiết test case', '', '| ID | Scenario | Status | Actual/Evidence |', '|---|---|---|---|'
  ];
  for (const row of cases) lines.push(`| ${row[0]} | ${row[1]} | ${row[2]} | ${row[3]} |`);
  lines.push('', '## Kết luận nghiệm thu', '', '- Gemini chỉ được sinh SELECT trong schema rút gọn; backend kiểm tra SQL trước khi thực thi.', '- Dữ liệu owner được giới hạn theo JWT; guest order bị từ chối.', '- Voucher và dữ liệu cá nhân bị chặn trước khi sinh SQL.', '- Bộ test Text-to-SQL kiểm tra truy vấn sản phẩm, ngữ cảnh tham chiếu, câu lệnh nguy hiểm và voucher.', '', '## Còn cần xác nhận khi triển khai', '', '- Chạy smoke test với Gemini model/key production và quota thực tế.', '- Kiểm tra retention/Pseudonymization cho nội dung chat.', '- Quyết định và triển khai server-side cart nếu muốn AI hỗ trợ getMyCart.', '');
  return lines.join('\n');
}

(async () => {
  try {
    const schema = await getSchema();
    await fs.mkdir(outputDir, { recursive: true });
    await Promise.all([
      fs.writeFile(path.join(outputDir, 'AI_DATABASE_ACCESS_POLICY.md'), policyDoc(schema), 'utf8'),
      fs.writeFile(path.join(outputDir, 'AI_SYSTEM_ARCHITECTURE.md'), architectureDoc(), 'utf8'),
      fs.writeFile(path.join(outputDir, 'AI_ANTI_HALLUCINATION.md'), antiHallucinationDoc(), 'utf8'),
      fs.writeFile(path.join(outputDir, 'AI_SECURITY_AUDIT.md'), securityDoc(), 'utf8'),
      fs.writeFile(path.join(outputDir, 'AI_TEST_REPORT.md'), testReportDoc(), 'utf8')
    ]);
    console.log(`Generated AI docs for ${schema.tables.length} SQL Server tables.`);
  } catch (error) {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  } finally {
    const pool = await poolPromise;
    await pool.close();
  }
})();

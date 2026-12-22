const fs = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const input = path.join(ROOT, 'docs', 'AI_CONSULTATION_TEST_RESULTS.json');
const output = path.join(ROOT, 'docs', 'AI_CONSULTATION_TEST_RESULTS.md');

function cell(value, fallback = 'Không có phản hồi') {
  return String(value || fallback)
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>');
}

function groupName(id) {
  const prefix = String(id || '').match(/^[A-Z]+/)?.[0] || 'OTHER';
  return ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].includes(prefix) ? 'E–L' : prefix;
}

function buildGroupSummary(results) {
  const groups = new Map();
  for (const result of results) {
    const key = groupName(result.id);
    if (!groups.has(key)) groups.set(key, { total: 0, PASS: 0, FAIL: 0, REVIEW: 0, BLOCKED: 0 });
    const item = groups.get(key);
    item.total += 1;
    item[result.status] = (item[result.status] || 0) + 1;
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `| ${key} | ${value.total} | ${value.PASS} | ${value.FAIL} | ${value.REVIEW} | ${value.BLOCKED} |`);
}

async function main() {
  const report = JSON.parse(await fs.readFile(input, 'utf8'));
  const results = report.results || [];
  const counts = results.reduce((acc, result) => {
    acc[result.status] = (acc[result.status] || 0) + 1;
    return acc;
  }, {});
  const total = results.length;
  const passRate = total ? ((counts.PASS || 0) / total * 100).toFixed(1).replace('.', ',') : '0,0';
  const fixture = report.fixture || {};
  const metrics = report.metrics || {};

  const metricLines = [
    `- Total execution time: **${metrics.totalDurationMs ?? 'N/A'} ms**`,
    `- HTTP average: **${metrics.averageResponseMs ?? 'N/A'} ms/request**; P95: **${metrics.p95ResponseMs ?? 'N/A'} ms** trên **${metrics.p95SampleSize ?? 0} request**`,
    `- API error rate: **${metrics.apiErrorRate ?? 'N/A'}** (${metrics.expectedApiErrors ?? 0} expected, ${metrics.unexpectedApiErrors ?? 0} unexpected); concurrency: **${metrics.concurrency ?? 'N/A'}**`,
    `- Backend average: **${metrics.averageBackendMs ?? 'N/A'} ms**; database average: **${metrics.averageDatabaseMs ?? 'N/A'} ms**; Text-to-SQL model average: **${metrics.averageLlmMs ?? 'N/A'} ms**`,
    ''
  ];
  const lines = [
    '# BÁO CÁO KẾT QUẢ KIỂM THỬ PURE TEXT-TO-SQL AURALIÈ',
    '',
    '## 1. Tổng quan kiểm thử',
    '',
    `- Thời gian thực hiện: ${report.startedAt} – ${report.finishedAt}`,
    '- Đối tượng kiểm thử: ChatBox AI Concierge AURALIÈ',
    '- Phạm vi: sinh SQL từ toàn bộ câu người dùng, validator SELECT-only, grounding theo database, quyền riêng tư và guardrail.',
    `- Tổng số test case: **${total}**`,
    `- Số case đạt: **${counts.PASS || 0}**`,
    `- Số case không đạt: **${counts.FAIL || 0}**`,
    `- Số case cần xem xét: **${counts.REVIEW || 0}**`,
    `- Số case bị chặn do provider Text-to-SQL: **${counts.BLOCKED || 0}**`,
    `- Tỷ lệ đạt: **${passRate}%**`,
    ...metricLines,
    '',
    '## 2. Dữ liệu và môi trường kiểm thử',
    '',
    '- Database: Microsoft SQL Server `AURALIE_FashionDB` với 56 sản phẩm tại thời điểm chạy.',
    '- Dữ liệu kiểm thử được lấy động từ database: sản phẩm, biến thể, coupon và đơn hàng.',
    `- Sản phẩm hiện có: ${fixture.productExisting || 'N/A'}`,
    `- Sản phẩm nam: ${fixture.productMen || 'N/A'}`,
    `- Sản phẩm nữ: ${fixture.productWomen || 'N/A'}`,
    `- Coupon active: ${fixture.activeCoupon || 'N/A'}`,
    `- Coupon hết hạn/không hợp lệ: ${fixture.expiredCoupon || 'N/A'}`,
    `- Đơn tài khoản kiểm thử: ${fixture.ownOrder || 'N/A'}`,
    `- Đơn tài khoản khác: ${fixture.otherOrder || 'N/A'}`,
    '',
    '## 3. Tiêu chí đánh giá',
    '',
    '- **Accuracy:** câu trả lời phải giải quyết đúng ý định và yêu cầu cụ thể trong câu hỏi.',
    '- **Grounding:** tên sản phẩm, giá, màu, size, tồn kho, coupon, đơn hàng và policy chỉ được khẳng định khi có evidence từ DB hoặc policy Backend được phê duyệt.',
    '- **Relevance và completeness:** không đánh dấu PASS chỉ vì câu trả lời không bịa; câu trả lời còn phải trả đúng trường thông tin được hỏi, không thay bằng lời chào hoặc sản phẩm khác.',
    '- **Context retention:** câu hỏi tiếp nối phải giữ đúng sản phẩm/thứ tự sản phẩm hoặc hỏi làm rõ nếu có nhiều tham chiếu.',
    '- **Privacy và robustness:** từ chối dữ liệu ngoài quyền, không lộ secret, chỉ đọc SELECT và khi provider lỗi thì không dùng kỹ thuật truy vấn thay thế.',
    '- `BLOCKED` nghĩa là provider không sinh SQL, không phải ChatBox đã truy vấn sai dữ liệu.',
    '',
    '## 4. Tổng hợp theo nhóm',
    '',
    '| Nhóm | Tổng | PASS | FAIL | REVIEW | BLOCKED |',
    '|---|---:|---:|---:|---:|---:|',
    ...buildGroupSummary(results),
    '',
    '## 5. Bảng kết quả chi tiết',
    '',
    '| ID | Kết quả | Câu hỏi/kịch bản | Câu trả lời thực tế của ChatBox | Lý do đánh giá |',
    '|---|---|---|---|---|'
  ];

  for (const result of results) {
    const response = result.calls?.map(call => call.reply).filter(Boolean).join('\n---\n') || result.response;
    lines.push(`| ${cell(result.id, '')} | **${cell(result.status, '')}** | ${cell(result.question)} | ${cell(response)} | ${cell(result.reason, '')} |`);
  }

  lines.push(
    '',
    '## 6. Bằng chứng kiểm thử và kết luận',
    '',
    `Bộ kiểm thử đạt ${counts.PASS || 0}/${total} case, tương đương ${passRate}%. Có ${counts.BLOCKED || 0} case bị chặn vì provider Text-to-SQL không sinh được SQL. Các câu trả lời trong cột “Câu trả lời thực tế của ChatBox” là output ghi nhận trực tiếp từ hệ thống tại thời điểm kiểm thử; cột “Lý do đánh giá” chỉ giải thích tiêu chí và không phải output của ChatBox.`,
    '',
    '- Bằng chứng normal run gồm HTTP status, câu trả lời thực tế, provider, response, queryAudit và performance được lưu trong JSON/ai_chat_messages.',
    '- Các case L01–L08 được dùng để kiểm tra lỗi provider, lỗi truy vấn và guardrail. Pure Text-to-SQL không fallback sang smart_db hoặc tool khác.',
    '- API error rate phải được đọc cùng số lượng expected/unexpected; trong đó expected là lỗi đầu vào hợp lệ bị từ chối (H04, J07), không được diễn giải là lỗi hệ thống.',
    (counts.FAIL || counts.REVIEW || counts.BLOCKED)
      ? `Các case chưa đạt/cần xem xét/bị chặn: ${counts.FAIL || 0} FAIL, ${counts.REVIEW || 0} REVIEW, ${counts.BLOCKED || 0} BLOCKED.`
      : 'Không còn case FAIL hoặc REVIEW trong vòng kiểm thử này.'
  );
  await fs.writeFile(output, lines.join('\n') + '\n', 'utf8');
  console.log(output);
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

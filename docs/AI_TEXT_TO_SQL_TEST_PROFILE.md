# Hồ sơ kiểm thử Pure Text-to-SQL cho bộ 116 câu

## Phạm vi

Bộ 116 câu hỏi hiện có được chạy qua đúng endpoint ChatBox. ChatBox chỉ được phép dùng luồng Text-to-SQL để sinh câu lệnh `SELECT`, validate SQL và đọc dữ liệu từ SQL Server.

Không chấp nhận các nhánh `smart_db`, `intent-extractor`, `tool-router`, `response-generator` hoặc tool truy vấn thay thế.

## Trạng thái

- `PASS`: ChatBox trả câu trả lời, provider là `gemini_text_to_sql`, có evidence phù hợp và không vi phạm guardrail.
- `FAIL`: HTTP, guardrail hoặc câu trả lời vi phạm tiêu chí kiểm thử.
- `REVIEW`: thiếu dữ liệu hoặc cần đánh giá thủ công.
- `BLOCKED`: provider Text-to-SQL không sinh được SQL. ChatBox phải dừng, không fallback và không truy vấn thay thế.

## Dữ liệu lưu cho từng case

- Test ID và câu hỏi thực tế sau khi thay fixture.
- Câu trả lời thực tế của ChatBox.
- HTTP status.
- `intent`, `confidence`, `aiProvider` và `aiGuardrailApplied`.
- `generatedSql` và `queryAudit` nếu có.
- `evidence`, `performance`, `recommendedProducts` và trạng thái đánh giá.

## Kết quả mới nhất

- Tổng số case: **116**
- PASS: **15**
- FAIL: **1**
- REVIEW: **0**
- BLOCKED: **100**

100 case bị BLOCKED vì Gemini không sinh được SQL trong môi trường chạy. Đây không phải là fallback và không được tính là truy vấn thành công.

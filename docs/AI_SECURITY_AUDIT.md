# AI Security Audit — AURALIÈ

## Phạm vi đã kiểm tra

- Gemini chỉ được gọi từ Backend; frontend không chứa API key.
- Gemini chỉ sinh SQL SELECT trong schema rút gọn. Backend kiểm tra lại table, column, câu lệnh và tham số trước khi thực thi.
- Tool customer kiểm tra 'req.user.id'; không tin 'customer_id' trong message.
- Query dùng parameter binding ở repository; các danh sách động của Recommendation Service được lọc/chuẩn hóa trước khi dựng SQL.
- 'helmet', CORS allow-list, global rate limit và error middleware đang hoạt động trong Express.
- Session/history/feedback kiểm tra owner; guest không đọc session gắn với user.
- Prompt injection refusal được thực thi trước Gemini với các nhóm password, token, API key, secret, SQL/schema, admin và dữ liệu khách khác.

## Kết quả kiểm thử

Bộ 'backend/test/ai_database_grounded.test.js' đã kiểm tra: dữ liệu không tồn tại, giá giả, tên sản phẩm giả, mã coupon giả, availability, policy, guest order, authenticated own-order, IDOR order khác user, prompt injection, query error, Gemini outage, combined filters và local cart boundary. Tất cả case chạy trong môi trường local đều PASS.

## Điểm cần theo dõi trước production

1. Không bật log raw request/message ở production nếu chưa có chính sách lưu trữ PII; bảng chat hiện vẫn lưu nội dung hội thoại để phục vụ history.
2. Cần xác nhận API key Gemini production, quota và model được hỗ trợ; fallback Smart DB phải tiếp tục hoạt động khi Gemini timeout.
3. Cần thêm automated rate-limit test cho 'POST /api/v1/ai/chat' và giới hạn chi phí/token theo user/IP ở môi trường triển khai.
4. Cần quyết định có xây server-side cart hay không trước khi cho AI trả lời “giỏ hàng của tôi”. Hiện hệ thống cố tình từ chối để tránh trả lời sai.
5. Admin endpoint audit đã yêu cầu 'verifyToken + requireAdmin'; không mở endpoint này cho khách hàng.

## Đánh giá

Không phát hiện đường đi trực tiếp từ Gemini tới SQL Server. Các rủi ro còn lại chủ yếu là vận hành: PII retention, quota Gemini và server-side cart chưa có nguồn chuẩn.

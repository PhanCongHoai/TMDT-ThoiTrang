# AI System Architecture — AURALIÈ

## Xử lý tin nhắn

1. `ai.text-to-sql.js` gửi toàn bộ tin nhắn, lịch sử gần đây và trạng thái phiên cho Gemini để sinh JSON gồm intent, confidence, SQL, tham số và missingSlots. Mô hình đọc ngữ nghĩa của toàn câu và các câu nối tiếp.
2. Backend kiểm tra JSON, chỉ chấp nhận câu `SELECT` một bước, bảng trong allow-list, tham số được phép và giới hạn kết quả. SQL không được phép tự do truy cập schema hoặc dữ liệu hệ thống.
3. Các truy vấn đơn hàng bắt buộc có `user_id = @userId` lấy từ JWT. SQL sinh từ người dùng không được cung cấp danh tính tài khoản.
4. `ai.state-manager.js` lưu danh sách ID theo thứ tự hiển thị, ID đã chọn, bộ lọc và số đo. Khi người dùng nói “sản phẩm này”, “cái thứ hai” hoặc “giá thấp hơn mẫu đó”, trạng thái và lịch sử được gửi lại cho Text-to-SQL.
5. Voucher và dữ liệu riêng tư bị chặn trước khi sinh SQL. ChatBox không chuyển sang intent extractor, tool-router, smart_db hoặc bất kỳ luồng truy vấn dự phòng nào.
6. Giá, tồn kho, trạng thái đơn và tên sản phẩm trong câu trả lời được lấy từ kết quả SQL đã kiểm tra. Frontend tiếp tục nhận các trường `reply`, `sessionCode`, `recommendedProducts` và `evidence`.

## Kiểm thử

Chạy `node backend/test/ai_text_to_sql.test.js` để kiểm tra sinh SQL, validator, tham chiếu sản phẩm, riêng tư và voucher. Khi SQL Server và API cổng 5000 hoạt động, chạy `node backend/test/ai_conversation.test.js` để kiểm tra hội thoại nhiều lượt và tải lại lịch sử.
## Các API liên quan

- 'POST /api/v1/ai/chat': chat chính; hỗ trợ guest cho dữ liệu công khai.
- 'GET /api/v1/ai/chat/history': chỉ phiên guest cùng mã hoặc phiên của user hiện tại.
- 'GET /api/v1/ai/chat/sessions': lọc session theo user hoặc danh sách guest code.
- 'POST /api/v1/ai/chat/feedback': ghi phản hồi đúng message/session owner.
- 'DELETE /api/v1/ai/chat/history': đóng/xóa session theo owner.
- 'GET /api/v1/admin/reports/ai-feedback': feedback/guardrail cho Admin.
- 'GET /api/v1/admin/reports/ai-audit': thống kê provider, intent, tool status, guardrail và evidence repair cho Admin.

## Giới hạn

- ChatBox không truy cập giỏ hàng trong trình duyệt hay bảng thanh toán.
- Chính sách chỉ được trả qua Text-to-SQL nếu nội dung chính sách đã nằm trong bảng SQL được allow-list. ChatBox không gọi tool chính sách riêng.
- Không cấp hoặc xác nhận mã giảm giá qua chat.
- Khi Gemini Text-to-SQL không khả dụng, ChatBox trả thông báo lỗi và không dùng fallback khác để trả dữ liệu.

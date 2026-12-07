# Security audit hệ thống voucher

## 1. Kiểm tra đã thực hiện

| Hạng mục | Kết quả | Bằng chứng/kết luận |
|---|---|---|
| Authentication Admin | PASS | Admin routes được bảo vệ bởi `verifyToken` và `requireAdmin`; V-01 customer gọi Admin API bị từ chối |
| Authorization/IDOR | PASS | Wallet query theo `user_id`; V-08 customer không validate được voucher của người khác |
| Price manipulation | PASS | Validate/checkout resolve lại item, giá và category từ DB; V-07 gửi giá/subtotal giả vẫn tính theo server |
| Quantity manipulation | PASS | Số lượng và item được validate ở order flow; voucher không tự tin dữ liệu client |
| SQL injection | PASS theo review | Query dùng parameterized inputs; không chạy payload phá hoại trên dữ liệu thật |
| XSS trong nội dung admin | PASS theo review | Email HTML escape tên khách; UI dùng helper render/escape hiện có |
| CSRF | REVIEW REQUIRED | API dùng JWT; cần xác nhận production không dùng cookie auth và CORS chỉ cho origin tin cậy |
| Replay request | PASS | Unique idempotency key và V-05 retry không phát trùng |
| Concurrent issuance | PASS | Transaction lock/limit; V-09 hai request đồng thời không vượt limit |
| Duplicate checkout | COVERED BY DESIGN | Voucher consume có điều kiện trạng thái; cần E2E payment callback thật trước release |
| Mass assignment | PASS theo review | Service chỉ lấy các trường nghiệp vụ cho phép, không cập nhật trực tiếp object request vào DB |

## 2. Biện pháp bảo vệ chính

- JWT admin/customer và kiểm tra ownership ở repository.
- Parameterized SQL qua lớp DB hiện có.
- FK, CHECK, UNIQUE constraint ở SQL Server.
- `UPDLOCK/HOLDLOCK` cho quota và reserve.
- Idempotency key unique cho batch.
- Giá voucher/product do backend quyết định.
- Audit actor, action, trạng thái trước/sau và lý do.

## 3. Giới hạn kiểm thử

Không thực hiện SQL injection/XSS phá hoại, không đọc dữ liệu khách hàng ngoài tài khoản test, không gọi API ghi dữ liệu production. Kiểm tra CSRF cần phụ thuộc mô hình triển khai token/cookie thực tế. Cần bổ sung dynamic scan có giới hạn trong staging trước go-live.

## 4. Khuyến nghị trước production

1. Bắt buộc HTTPS, cấu hình CORS allow-list và secret JWT riêng theo môi trường.
2. Thêm rate limit riêng cho issue/validate/checkout.
3. Bổ sung retry queue có backoff cho email và cảnh báo delivery failed.
4. Kiểm tra quyền admin theo permission cụ thể nếu hệ thống có nhiều cấp admin.
5. Log/monitor các lỗi `409`, request key lặp và tỉ lệ phát thất bại.


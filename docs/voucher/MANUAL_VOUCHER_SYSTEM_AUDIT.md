# Audit hệ thống phát hành voucher điện tử AURALIÈ

## 1. Phạm vi

Audit được thực hiện trên mã nguồn và cơ sở dữ liệu SQL Server cục bộ của dự án AURALIÈ. Phạm vi gồm:

- Admin tạo mẫu voucher, xem trước tập khách hàng, phát thủ công và phát theo chiến dịch.
- Ví voucher riêng của khách hàng, thông báo trong hệ thống và trạng thái email.
- Thu hồi voucher chưa sử dụng.
- Kiểm tra voucher ở checkout và tích hợp với luồng giữ tồn kho/SePay hiện tại.
- Phân quyền, chống phát trùng, chống vượt giới hạn phát và ghi audit.

Không thao tác trên production, không xóa dữ liệu nghiệp vụ hiện có và không gửi email thật trong bài kiểm thử.

## 2. Hiện trạng trước khi triển khai

Hệ thống đã có bảng `coupons` và API mã giảm giá công khai. Luồng đó phục vụ mã nhập tại checkout, nhưng chưa có:

- Mẫu voucher riêng cho từng khách hàng.
- Ví voucher, lịch sử phát và trạng thái sử dụng/thu hồi.
- Chiến dịch lọc khách hàng theo hạng thành viên, doanh thu, số đơn và thời gian mua.
- Idempotency cho thao tác phát voucher.
- Notification/email delivery/audit riêng cho voucher.

## 3. Kết quả khảo sát và quyết định thiết kế

Giữ nguyên hợp đồng của `coupons` và bổ sung mô-đun voucher wallet độc lập. Giá trị giảm giá luôn được lấy từ template và dữ liệu sản phẩm ở backend; frontend chỉ gửi lựa chọn sản phẩm/số lượng để backend kiểm tra lại.

Các điểm khóa trong thiết kế:

1. Admin API nằm dưới `/api/v1/admin/vouchers` và yêu cầu JWT admin.
2. Customer API nằm dưới `/api/v1/vouchers` và chỉ đọc voucher của user đang đăng nhập.
3. `Idempotency-Key` kết hợp unique key trong database để retry không phát trùng.
4. Transaction và khóa `UPDLOCK/HOLDLOCK` bảo vệ giới hạn phát hành.
5. Voucher được `RESERVED` khi tạo checkout và chỉ `USED` khi đơn hàng được tạo thành công; release khi checkout hết hạn/thất bại.
6. Email không làm rollback việc phát voucher; kết quả được lưu thành `SENT`, `FAILED` hoặc `NOT_CONFIGURED`.

## 4. Hạng mục đã triển khai

- Migration SQL Server idempotent: `database/migrations/20261205_voucher_wallet.sql`.
- Rollback có kiểm soát: `database/migrations/20261205_voucher_wallet_rollback.sql` (không chạy tự động).
- Repository/service/controller/routes voucher backend.
- Admin UI: tổng quan, chiến dịch, phát thủ công, lịch sử và khách hàng nhận voucher.
- Customer UI: `frontend/voucher-wallet.html` và liên kết từ profile.
- Checkout: chọn voucher trong Ví, kiểm tra lại server, hỗ trợ giảm tiền/free shipping.
- Notification, trạng thái email và audit log.
- Acceptance test live với SQL Server: `backend/test/voucher_issuance.test.js`.

## 5. Rủi ro còn lại

- Cần cấu hình SMTP thật và chạy một smoke test có kiểm soát trước khi bật email production.
- Cần kiểm thử UI bằng trình duyệt thật trong môi trường có tài khoản admin/customer và cấu hình GHN/SePay đầy đủ.
- Cần chạy migration và acceptance test trong pipeline triển khai trước mỗi release.


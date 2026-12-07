# Thiết kế cơ sở dữ liệu voucher

Database: SQL Server `AURALIE_FashionDB`. Migration: `database/migrations/20261205_voucher_wallet.sql`.

## 1. Bảng và mục đích

| Bảng | Mục đích | Khóa/liên kết chính |
|---|---|---|
| `voucher_templates` | Định nghĩa loại, giá trị, điều kiện và giới hạn voucher | `created_by -> users`, `category_id -> categories` |
| `voucher_campaigns` | Cấu hình chiến dịch và bộ lọc khách hàng | `template_id -> voucher_templates`, `created_by -> users` |
| `voucher_issuance_batches` | Một lần phát voucher, manual hoặc campaign | `template_id`, `campaign_id`, `created_by`; unique `batch_code`, `idempotency_key` |
| `customer_vouchers` | Voucher thực tế nằm trong ví của một customer | `user_id`, `template_id`, `campaign_id`, `batch_id`, `used_order_id`, `issued_by`, `revoked_by` |
| `voucher_issuance_recipients` | Danh sách người nhận và kết quả từng người trong batch | unique `(batch_id, user_id)` |
| `voucher_notifications` | Thông báo voucher trong hệ thống | `user_id`, `customer_voucher_id` |
| `voucher_email_deliveries` | Theo dõi gửi email | unique `customer_voucher_id` |
| `voucher_audit_logs` | Lịch sử phát, reserve, consume, release, revoke | `customer_voucher_id`, `batch_id`, `campaign_id`, `actor_id` |

## 2. Trạng thái quan trọng

`customer_vouchers.status`: `AVAILABLE -> RESERVED -> USED`, hoặc `AVAILABLE -> REVOKED`; voucher quá hạn được báo `EXPIRED` khi kiểm tra. Batch: `PENDING -> PROCESSING -> COMPLETED/PARTIAL/FAILED`.

## 3. Cột tích hợp checkout

- `orders.customer_voucher_id` là FK nullable tới `customer_vouchers`.
- `sepay_checkout_sessions.customer_voucher_id` là FK nullable để giữ lựa chọn voucher qua bước thanh toán SePay.
- Public coupon vẫn dùng `orders.coupon_id`/cơ chế cũ.

## 4. Ràng buộc và index

Database có CHECK constraint cho loại, trạng thái, giá trị không âm, ngày hết hạn sau ngày bắt đầu và giới hạn dương. Các index chính:

- Template theo status/active/expiry.
- Campaign theo status/claim window.
- Batch theo campaign/thời gian.
- Wallet theo user/status/expiry.
- Recipient theo batch/status.
- Notification theo user/read/time.
- Audit theo voucher/time.

## 5. Toàn vẹn và transaction

Repository dùng transaction khi tạo batch, phát voucher, reserve/consume/release. Giới hạn phát được khóa bằng `UPDLOCK, HOLDLOCK`; unique constraint/idempotency xử lý retry và request đồng thời. Test không để lại dữ liệu tạm sau cleanup.

## 6. Rollback

Rollback nằm trong `20261205_voucher_wallet_rollback.sql` và phải được phê duyệt trước khi chạy. Không chạy rollback ở production nếu chưa backup và đánh giá các order/session đã tham chiếu voucher.


# Thiết kế API voucher

Base URL: `/api/v1`. Response dùng wrapper `ApiResponse` hiện có.

## 1. Customer API

| Method | Endpoint | Mục đích | Auth |
|---|---|---|---|
| GET | `/vouchers/wallet` | Danh sách voucher của user hiện tại; hỗ trợ `status`, `page`, `limit` | JWT |
| POST | `/vouchers/wallet/:id/validate` | Kiểm tra điều kiện và tính giảm giá từ sản phẩm thật | JWT, owner |
| GET | `/vouchers/notifications` | Danh sách thông báo voucher của user | JWT |
| PATCH | `/vouchers/notifications/:id/read` | Đánh dấu thông báo đã đọc | JWT, owner |

Payload validate gồm `items` với `variantId/productId/size/color/quantity` và `subtotal` tham khảo. Backend resolve lại đơn giá/danh mục; `subtotal` của client không được dùng làm nguồn tin cậy.

## 2. Admin API

Tất cả endpoint yêu cầu JWT admin.

| Method | Endpoint | Mục đích |
|---|---|---|
| GET | `/admin/vouchers/stats` | Thống kê template/batch/wallet |
| GET | `/admin/vouchers/templates` | Danh sách template |
| POST | `/admin/vouchers/templates` | Tạo template |
| PATCH | `/admin/vouchers/templates/:id/status` | Khóa/mở/đổi trạng thái template |
| GET | `/admin/vouchers/customers` | Lọc khách hàng |
| POST | `/admin/vouchers/preview` | Preview danh sách đủ điều kiện |
| POST | `/admin/vouchers/issue` | Phát voucher thủ công |
| GET | `/admin/vouchers/campaigns` | Danh sách chiến dịch |
| POST | `/admin/vouchers/campaigns` | Tạo chiến dịch |
| GET | `/admin/vouchers/campaigns/:id` | Chi tiết chiến dịch |
| PATCH | `/admin/vouchers/campaigns/:id/status` | Điều khiển trạng thái chiến dịch |
| POST | `/admin/vouchers/campaigns/:id/execute` | Thực thi chiến dịch |
| GET | `/admin/vouchers/batches/:id` | Chi tiết batch |
| GET | `/admin/vouchers/history` | Lịch sử phát |
| GET | `/admin/vouchers/customer-vouchers/:id` | Thu hồi voucher chưa dùng |

## 3. Idempotency và mã lỗi

`POST /admin/vouchers/issue` nhận `Idempotency-Key` header hoặc body. Key bắt buộc, tối đa 100 ký tự và được unique trong `voucher_issuance_batches`. Retry cùng key trả lại batch ban đầu.

Các lỗi nghiệp vụ chính: `400` dữ liệu/điều kiện không hợp lệ, `401` thiếu token, `403` không đủ quyền hoặc không phải owner, `404` không tồn tại, `409` template hết hạn/không thể phát hoặc voucher đang ở trạng thái xung đột.


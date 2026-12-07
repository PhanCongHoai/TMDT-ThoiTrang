# Test cases voucher

| ID | Kịch bản | Tiền điều kiện | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| V-01 | Customer gọi Admin API | JWT customer | `403`, không tạo dữ liệu | PASS |
| V-02 | Admin tạo template có quota | JWT admin, category hợp lệ | `201`, template ACTIVE và quota đúng | PASS |
| V-03 | Preview customer đủ điều kiện | Template + customer test | Có eligible/skipped và đúng counters | PASS |
| V-04 | Phát thủ công một customer | Preview có eligible | Batch COMPLETED, voucher/recipient/notification/audit được tạo | PASS |
| V-04B | Phát thủ công bulk cho 10 customer | Có ít nhất 10 customer active | Batch COMPLETED và đúng 10 voucher, không phát trùng | PASS |
| V-05 | Retry cùng idempotency key | Batch V-04 đã hoàn tất | Trả batch cũ, không có voucher thứ hai | PASS |
| V-06 | Xem Ví và notification | Customer đã nhận voucher | Voucher xuất hiện, notification chưa đọc được trả về | PASS |
| V-07 | Validate bằng giá client sai | Voucher + sản phẩm thật | Discount/subtotal lấy từ DB, không lấy giá giả | PASS |
| V-08 | Customer truy cập voucher người khác | JWT customer B, id voucher A | `404/403`, không lộ dữ liệu | PASS |
| V-09 | Hai request đồng thời với quota 1 | Template limit 1 | Chỉ một voucher được phát | PASS |
| V-10 | Tạo và execute campaign | Rule nhóm khách hàng | Campaign/batch counters và voucher đúng | PASS |
| V-11 | Thu hồi voucher chưa dùng | Voucher AVAILABLE | REVOKED, lưu lý do/actor/audit, có notification | PASS |
| V-12 | Stats/history | Đã có batch test | Trả counters và lịch sử đúng | PASS |
| V-13 | Template bị khóa/hết hạn | Template LOCKED/expired | Không preview/issue | NOT TESTED |
| V-14 | Quantity âm/0/quá lớn | Request validate/checkout | Bị từ chối, không ghi dữ liệu | NOT TESTED |
| V-15 | Token hết hạn/không hợp lệ | JWT sai | `401`, không truy cập wallet/admin | NOT TESTED |
| V-16 | SQLi/XSS payload | Staging isolated | Không thực thi/lộ dữ liệu | NOT TESTED |
| V-17 | Checkout reserve rồi release | Checkout session hết hạn | Voucher trở lại AVAILABLE | NOT TESTED |
| V-18 | Payment callback lặp | SePay staging callback lặp | Chỉ một order/consume | BLOCKED: cần SePay staging |
| V-19 | Email gửi thành công/thất bại | SMTP sandbox | Trạng thái SENT/FAILED đúng | BLOCKED: chưa cấu hình SMTP |
| V-20 | Responsive admin/wallet | Browser desktop/tablet/mobile | Không vỡ layout, thao tác được | BLOCKED: phiên chạy hiện tại không có browser automation |

Evidence API của V-01..V-12 nằm trong output lệnh `npm run test:voucher` và test source `backend/test/voucher_issuance.test.js`.


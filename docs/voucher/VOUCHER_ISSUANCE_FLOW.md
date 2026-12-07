# Luồng phát hành và sử dụng voucher

## 1. Phát thủ công

```text
Admin đăng nhập
  -> chọn template + customer/filter
  -> POST /admin/vouchers/preview
  -> xem eligible/skipped/reason
  -> xác nhận + Idempotency-Key
  -> tạo issuance batch
  -> khóa template/limit trong transaction
  -> tạo customer_vouchers + notification + email delivery + audit
  -> cập nhật recipient/batch/template counters
  -> trả COMPLETED/PARTIAL/FAILED
```

## 2. Phát theo chiến dịch

```text
Tạo campaign DRAFT
  -> lưu target_rules_json/filter_logic
  -> execute campaign
  -> chọn tập customer theo dữ liệu users/orders
  -> tạo batch source CAMPAIGN
  -> xử lý phát giống manual
  -> cập nhật campaign counters/status
```

## 3. Customer dùng voucher

```text
Customer mở Ví
  -> chọn voucher AVAILABLE
  -> checkout gửi customerVoucherId
  -> backend kiểm tra owner/status/date/template/tier
  -> resolve product variant + giá + category từ DB
  -> tính discount/free shipping
  -> reserve voucher cùng transaction checkout
  -> lưu voucher id vào order hoặc SePay session
  -> order thành công: consume voucher
  -> checkout thất bại/hết hạn: release reservation
```

Một đơn chỉ dùng một trong hai: public coupon hoặc wallet voucher.

## 4. Thu hồi

Admin chọn voucher `AVAILABLE`, nhập lý do. Hệ thống khóa bản ghi, chuyển `REVOKED`, lưu actor/thời gian/lý do, ghi audit và tạo notification cho customer. Voucher đã `USED` không thể thu hồi bằng endpoint này.

## 5. Email

Sau khi phát thành công, hệ thống tạo delivery record. Nếu SMTP chưa cấu hình, trạng thái là `NOT_CONFIGURED`; nếu SMTP cấu hình nhưng gửi lỗi, trạng thái là `FAILED` và voucher vẫn còn trong Ví. Khi bật SMTP production, cần kiểm thử recipient sandbox trước.


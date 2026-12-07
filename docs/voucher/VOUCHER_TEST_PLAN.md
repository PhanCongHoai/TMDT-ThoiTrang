# Kế hoạch kiểm thử voucher

## 1. Mục tiêu

Xác nhận hệ thống phát voucher đúng nghiệp vụ, không phát trùng/vượt quota, bảo vệ dữ liệu customer và tích hợp đúng với checkout hiện tại.

## 2. Môi trường

- Backend Node.js/Express tại local.
- SQL Server database `AURALIE_FashionDB` local.
- Frontend Vite tại local.
- Email disabled trong acceptance test (`VOUCHER_EMAIL_DISABLED=true`), không gửi email thật.
- SePay/GHN không được gọi thật trong acceptance test.

## 3. Nhóm kiểm thử

1. Schema/migration: tạo bảng, FK, CHECK, index, rerun idempotent.
2. API auth: customer/admin, owner, HTTP status và payload.
3. Template: loại voucher, giới hạn, ngày hiệu lực, status.
4. Preview/issuance: một khách, nhiều khách, filter, batch counters.
5. Idempotency/concurrency: retry cùng key, request đồng thời, quota 1.
6. Wallet/notification: hiển thị, đọc, validate owner.
7. Checkout: giá server, discount, free shipping, reserve/consume/release.
8. Revoke/history/stats: trạng thái và audit.
9. Security review: IDOR, injection, XSS, price/quantity/user manipulation.
10. Frontend smoke: admin pages, wallet, checkout selector, responsive layout.

## 4. Tiêu chí bắt đầu/kết thúc

Bắt đầu khi migration đã chạy và có ít nhất một admin/customer test account. Kết thúc khi acceptance API pass, không còn lỗi Critical/High mở, cleanup xác nhận dữ liệu test bằng 0 và các giới hạn môi trường được ghi rõ.

## 5. Quy tắc dữ liệu

Chỉ dùng dữ liệu local/test. Test script tự tạo template/campaign/batch/customer voucher tạm, sau đó xóa theo đúng thứ tự FK và kiểm tra lại các bảng voucher đều không còn dòng test.


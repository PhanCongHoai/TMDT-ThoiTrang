# Kết quả kiểm thử voucher

## 1. Lệnh và thời điểm

- Lệnh: `npm run test:voucher` (tương đương `node test/voucher_issuance.test.js`).
- Môi trường: local backend + SQL Server `AURALIE_FashionDB`.
- Email: `VOUCHER_EMAIL_DISABLED=true` trong test.
- Dữ liệu test: tạo tạm và cleanup sau test; không dùng production.

## 2. Tổng hợp acceptance API/database

| Chỉ số | Kết quả |
|---|---:|
| Tổng test acceptance | 13 |
| PASS | 13 |
| FAIL | 0 |
| BLOCKED | 0 |
| NOT TESTED trong acceptance script | 0 |
| Tỷ lệ pass | 100% |

Các test đã chạy: auth Admin, tạo template, preview, phát một khách, phát bulk 10 khách, retry idempotency, wallet/notification, server-side price validation, IDOR owner, concurrent quota, campaign, revoke, stats/history.

## 2.1. Frontend/server smoke

- `GET /admin.html?view=voucher-overview`: HTTP 200.
- `GET /voucher-wallet.html`: HTTP 200.
- `admin-vouchers.js`, `voucher-wallet.js`, `voucher-wallet.css`: HTTP 200.
- API Admin không token: HTTP 401.
- API Wallet không token: HTTP 401.
- `npm run build`: PASS. Vite có cảnh báo đã biết về các classic script không có `type="module"`; dự án chủ động copy/giữ thứ tự các script này bằng plugin build hiện có.

## 3. Test mở rộng chưa chạy

- Browser automation/responsive UI: BLOCKED do môi trường phiên chạy không cung cấp Playwright/browser tool.
- SMTP delivery thật: BLOCKED do chưa cấu hình SMTP sandbox; local vẫn ghi `NOT_CONFIGURED`.
- SePay callback lặp và GHN shipping integration: BLOCKED do không có staging credential/callback thật.
- Dynamic SQLi/XSS payload scan: NOT TESTED phá hoại; đã review parameterization/escape bằng code.

## 4. Lỗi phát hiện và xử lý trong quá trình triển khai

- Phát hiện retry cùng idempotency key ban đầu có thể bị xử lý lại; đã bổ sung tra batch theo key trước preview và kiểm thử lại V-05 PASS.
- Phát hiện cleanup test phải xóa audit theo cả batch và voucher do audit revoke không có `batch_id`; đã sửa test cleanup, không phải lỗi runtime.

## 5. Kết luận

Phần backend/API/database cốt lõi đạt acceptance test local. Chưa kết luận sẵn sàng production cho email, payment callback thật và UI responsive cho đến khi có staging/browser test tương ứng.


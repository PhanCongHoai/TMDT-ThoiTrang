# Báo cáo triển khai hệ thống voucher điện tử

## 1. Tóm tắt

Đã bổ sung hệ thống Admin phát voucher riêng cho từng khách hàng và chiến dịch, có Ví voucher ở customer, notification, email status, lịch sử/audit, thu hồi và tích hợp checkout. Hợp đồng mã giảm giá công khai hiện tại được giữ nguyên.

Các chức năng Marketing được gom vào một mục sidebar **Quản Lý Voucher**; bên trong dùng tab con để chuyển giữa tổng quan, chiến dịch, phát thủ công, lịch sử và khách hàng nhận voucher.

## 2. File chính

### Database

- `database/migrations/20261205_voucher_wallet.sql`
- `database/migrations/20261205_voucher_wallet_rollback.sql`

### Backend

- `backend/src/modules/vouchers/vouchers.repository.js`
- `backend/src/modules/vouchers/vouchers.service.js`
- `backend/src/modules/vouchers/vouchers.controller.js`
- `backend/src/modules/vouchers/vouchers.routes.js`
- `backend/src/modules/vouchers/vouchers.admin.routes.js`
- `backend/src/modules/orders/orders.service.js`
- `backend/src/modules/orders/orders.repository.js`
- `backend/src/modules/orders/sepay-checkout.repository.js`

### Frontend

- `frontend/admin.html`
- `frontend/js/admin-vouchers.js`
- `frontend/voucher-wallet.html`
- `frontend/js/voucher-wallet.js`
- `frontend/css/voucher-wallet.css`
- `frontend/checkout.html`, `frontend/js/commerce.js`, `frontend/js/app.js`

### Kiểm thử

- `backend/test/voucher_issuance.test.js`
- `backend/package.json` script `test:voucher`

## 3. Cách chạy local

1. Kiểm tra `.env` local có SQL Server đúng database.
2. Chạy migration: `cd backend; npm run migrate`.
3. Chạy backend: `npm start`.
4. Chạy frontend: `cd frontend; npm run dev`.
5. Admin mở `admin.html?view=voucher-overview`.
6. Customer mở `voucher-wallet.html` hoặc vào profile.
7. Chạy acceptance: `cd backend; npm run test:voucher`.

Migration idempotent nên có thể chạy lại. Không chạy rollback trong quy trình deploy bình thường.

## 4. Quy trình release khuyến nghị

1. Backup database và chạy migration trên staging.
2. Chạy `npm run test:voucher` với email disabled.
3. Kiểm thử UI bằng browser trên desktop/tablet/mobile.
4. Kiểm thử checkout reserve/consume/release và callback SePay trên staging.
5. Cấu hình SMTP sandbox, xác nhận SENT/FAILED/NOT_CONFIGURED.
6. Chạy migration production trong maintenance window, theo dõi quota, audit và lỗi checkout.
7. Chỉ bật chiến dịch thật sau khi xác nhận admin permission và email recipient.

## 5. Trạng thái bàn giao

Backend/API/database local: hoàn tất acceptance, 13/13 PASS, bao gồm phát bulk cho 10 khách hàng. UI browser, SMTP thật và callback payment staging cần được thực hiện ở môi trường có các dịch vụ tương ứng trước khi go-live.


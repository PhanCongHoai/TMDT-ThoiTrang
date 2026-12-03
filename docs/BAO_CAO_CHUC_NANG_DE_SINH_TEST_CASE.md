# BÁO CÁO CHỨC NĂNG AURALIÈ HAUTE COUTURE

## Mục đích tài liệu

Tài liệu này là đầu vào để ChatGPT sinh bộ test case cho hệ thống AURALIÈ. Khi sinh test case, cần ưu tiên mã nguồn route/controller/service hiện tại trong repository; không dùng các tài liệu API cũ nếu có khác biệt.

Thông tin chạy kiểm thử:

- Backend: Node.js/Express, mặc định `http://localhost:5000`.
- API nghiệp vụ: `http://localhost:5000/api/v1`.
- Tracking: `http://localhost:5000/api/tracking`.
- Analytics/AI quản trị: `http://localhost:5000/api/admin` hoặc `/api/v1/admin`.
- Database: Microsoft SQL Server, cơ sở dữ liệu AURALIÈ_FashionDB.
- Frontend: các trang HTML trong thư mục `frontend/`, chạy Vite tại cổng 3000.
- Response JSON thông thường:

```json
{
  "status": "success|error",
  "message": "...",
  "data": {},
  "pagination": {}
}
```

Một số endpoint có response riêng: danh sách review trả `summary`, `reviews`, `pagination`; endpoint export trả CSV; SSE trả `text/event-stream`.

## Vai trò và dữ liệu kiểm thử

Chuẩn bị tối thiểu các actor sau:

| Actor | Mô tả |
|---|---|
| Guest | Chưa đăng nhập, không có JWT |
| Customer A | Tài khoản hoạt động, có JWT hợp lệ |
| Customer B | Tài khoản khác Customer A, dùng cho kiểm thử IDOR |
| Admin | Tài khoản có role `ADMIN` |
| Disabled customer | Tài khoản `is_active = 0`, dùng kiểm thử khóa tài khoản |
| Product in-stock | Sản phẩm có variant đang hoạt động và tồn kho dương |
| Product out-of-stock | Sản phẩm không còn tồn hoặc variant không khả dụng |
| Completed order | Đơn `COMPLETED`, có thể dùng kiểm thử review/refund/membership |
| Pending QR order | Đơn `SEPAY_QR`, đang giữ tồn kho 15 phút |
| Coupon active/expired | Coupon đang hoạt động và coupon hết hạn/không đủ điều kiện |

Quy ước kiểm tra chung:

- Không tin giá, giảm giá, tồn kho, product name hoặc variant price do client gửi; backend phải tính/đối chiếu từ DB.
- Kiểm tra HTTP status, `status`, `message`, cấu trúc `data`, dữ liệu DB sau thao tác và side effect trên tồn kho/lịch sử.
- Kiểm tra không làm lộ `password_hash`, token của người khác, dữ liệu order/user của người khác.
- Các endpoint có phân trang mặc định thường dùng `page=1`, `limit=10`; kiểm tra `total`, `totalPages`, `hasNext`, `hasPrev` nếu có.

## 1. Chức năng giao diện người dùng

### 1.1 Storefront và khám phá sản phẩm

- Trang chủ: banner, bộ sưu tập, sản phẩm nổi bật/bán chạy, bài viết, chatbot, newsletter, contact.
- Trang collections: danh sách sản phẩm, tìm kiếm, lọc danh mục, tag, size/size group, màu, chất liệu, form dáng, khoảng giá và sắp xếp tăng/giảm giá.
- Trang chi tiết sản phẩm: gallery ảnh, giá, mô tả, chất liệu, form, variant size/màu, tồn kho, chọn variant, thêm vào giỏ, wishlist, review và sản phẩm tương tự.
- Hiển thị sản phẩm không hoạt động/danh mục không hoạt động phải bị loại khỏi storefront.
- Kiểm tra responsive/mobile, ảnh lỗi, danh sách rỗng, không có kết quả và phân trang.

### 1.2 Giỏ hàng và checkout

- Giỏ hàng lưu ở `localStorage`, thêm/xóa/tăng/giảm số lượng, cập nhật khi đổi variant.
- Không cho số lượng nhỏ hơn 1 hoặc vượt tồn kho.
- Áp dụng coupon, hiển thị subtotal, discount, shipping fee và total.
- Checkout yêu cầu đăng nhập trước khi tạo order.
- Nhập họ tên, số điện thoại Việt Nam, địa chỉ, sản phẩm/variant và phương thức thanh toán.
- COD tạo order; SePay QR tạo phiên thanh toán, sinh mã order/QR, thông tin ngân hàng, nội dung chuyển khoản và thời điểm hết hạn giữ hàng.
- Sau checkout điều hướng đến profile/order hoặc màn hình chờ thanh toán; polling trạng thái thanh toán.
- Xử lý refresh/retry bằng `Idempotency-Key`, không tạo trùng order.

### 1.3 Tài khoản khách hàng

- Đăng ký, đăng nhập, đăng xuất, giữ JWT trong session storage.
- Quên mật khẩu, reset mật khẩu bằng token.
- Google login khi cấu hình Google OAuth; hiển thị trạng thái chưa cấu hình.
- Xem/cập nhật hồ sơ, số điện thoại, địa chỉ, hạng thành viên, điểm VIP, tổng chi tiêu.
- Đổi mật khẩu; token cũ phải mất hiệu lực sau khi đổi mật khẩu.
- Xem danh sách đơn hàng, chi tiết đơn, hủy đơn hợp lệ, xem lịch sử chat AI.

### 1.4 Wishlist, review và nội dung

- Thêm/xóa/xem wishlist; thêm trùng không tạo bản ghi trùng.
- Review chỉ được tạo bởi khách đã mua sản phẩm trong order `COMPLETED`.
- Lọc review theo rating/hasImage, phân trang, like review.
- Hiển thị blog list/detail theo id hoặc slug, lọc category, search và phân trang.
- Contact/đặt lịch tư vấn VIP và newsletter subscription; email trùng phải xử lý idempotent.

### 1.5 AI Stylist Concierge

- Chat câu hỏi chung.
- Tư vấn phối đồ theo danh mục/từ khóa.
- Truy vấn sản phẩm bán chạy.
- Tư vấn size từ chiều cao/cân nặng.
- Truy vấn coupon.
- Tra cứu order khi người dùng đã đăng nhập; guest không được lộ order cá nhân.
- Gửi ảnh trang phục để AI phân tích/gợi ý sản phẩm tương tự.
- Tạo session, đọc history, đóng hoặc xóa vĩnh viễn session.

## 2. Ma trận trạng thái nghiệp vụ

### 2.1 Order status

| Trạng thái hiện tại | Trạng thái được phép |
|---|---|
| `PENDING` | `CONFIRMED`, `CANCELLED` |
| `CONFIRMED` | `PROCESSING`, `SHIPPED`, `CANCELLED` |
| `PROCESSING` | `SHIPPED`, `CANCELLED` |
| `SHIPPED` | `COMPLETED`, `CANCELLED` |
| `COMPLETED` | Không chuyển tiếp |
| `CANCELLED` | Không chuyển tiếp |

Quy tắc bổ sung:

- Cùng trạng thái được coi là hợp lệ/no-op.
- Order online `VISA`/`SEPAY_QR` chưa `PAID` không được chuyển sang `SHIPPED` hoặc `COMPLETED`.
- Hủy order phải hoàn tồn kho; không được hủy order `COMPLETED`.
- Pending SePay giữ tồn kho trong 15 phút; job/background cleanup phải hoàn tồn khi hết hạn.

### 2.2 Payment status và method

- Payment status: `UNPAID`, `PARTIALLY_PAID`, `PAID`, `REFUNDED`.
- Payment method: `COD`, `VISA`, `SEPAY_QR`.
- Webhook SePay phải xác thực API key, nhận diện order code, xử lý thiếu/đủ/thừa tiền, giao dịch lặp và giao dịch không khớp.
- Webhook phải idempotent theo transaction/reference; gọi lại cùng giao dịch không tạo payment/order side effect lần hai.

## 3. Danh mục API thực tế

Quyền: `Public` = không cần token; `Optional` = có thể kèm token; `Customer` = bắt buộc Bearer JWT; `Admin` = Bearer JWT role ADMIN; `API key` = xác thực header webhook.

### 3.1 System và authentication

| Method | Endpoint | Quyền | Input/chức năng cần kiểm thử |
|---|---|---|---|
| GET | `/api/health` | Public | Kiểm tra DB connection, tên database, tổng sản phẩm, timestamp. Health được bỏ qua global rate limit. |
| POST | `/api/v1/auth/register` | Public, limit 20/15 phút | Body `fullName,email,password,phone?`. Email chuẩn hóa lowercase; password 6–128; fullName tối đa 100; email trùng trả 409; tạo CUSTOMER và JWT. |
| POST | `/api/v1/auth/login` | Public, limit | Body `email,password`. Đúng/sai password, email không tồn tại, account bị khóa, email hoa/thường, JWT và thông tin user. |
| GET | `/api/v1/auth/me` | Customer | Trả user hiện tại, membership, điểm, tổng chi tiêu; thiếu/sai/hết hạn JWT trả 401; token có password fingerprint cũ bị từ chối. |
| PUT | `/api/v1/auth/change-password` | Customer | Body `currentPassword,newPassword`; sai mật khẩu cũ 401; password mới 6–128; password cũ không đăng nhập lại được; token cũ bị vô hiệu. |
| GET | `/api/v1/auth/google/config` | Public | Trả trạng thái Google OAuth đã cấu hình/chưa cấu hình. |
| POST | `/api/v1/auth/google` | Public, limit | Body `credential`; thiếu credential, OAuth chưa cấu hình, token sai chữ ký/sai audience/unverified, login user cũ, tạo user mới. |
| POST | `/api/v1/auth/forgot-password` | Public, password-reset limit | Body email; không lộ email có tồn tại hay không; tạo token reset với thời hạn/one-time. |
| POST | `/api/v1/auth/reset-password` | Public, password-reset limit | Body `token,email,newPassword` theo implementation; token hết hạn/sai/đã dùng, password mới 6–128, reset thành công và token cũ bị vô hiệu. |

### 3.2 Catalog sản phẩm và danh mục

| Method | Endpoint | Quyền | Input/chức năng cần kiểm thử |
|---|---|---|---|
| GET | `/api/v1/products` | Public | Query `category,search,tag,page,limit,size,sizeGroup,color,material,fit,minPrice,maxPrice,sort`. Kiểm tra filter kết hợp, min > max, sizeGroup chỉ `shoe/apparel/other`, giá âm/không số, phân trang và chỉ sản phẩm active/còn khả dụng. |
| GET | `/api/v1/products/filters` | Public | Query `category`; trả `maxPrice`, `sizeGroups`, `sizes`, `colors`, `materials`, `fits`; category không tồn tại và cache. |
| GET | `/api/v1/products/:id` | Public | ID phải là số nguyên dương; detail gồm ảnh/gallery, category, variants, giá/tồn kho; ID không hợp lệ 400, không tồn tại 404. |
| POST | `/api/v1/products` | Admin | Body product: `name,categoryId,basePrice|price,costPrice?,tag?,description?,material?,fit?,lining?,hardware?,origin?,variants?,color?,size?,stockQuantity?,imageData?,imageUrl?,images?`. Category phải tồn tại; giá > 0; cost >= 0; tối đa 5 ảnh; validate base64 image; variant stock >= 0, variant price > 0. |
| DELETE | `/api/v1/products/:id` | Admin | ID hợp lệ; soft delete (`is_active=0`), không xóa lịch sử order; product không tồn tại và không có quyền. |
| GET | `/api/v1/categories` | Public | Chỉ danh mục active và có sản phẩm active; trả product count/total. |
| GET | `/api/v1/categories/admin` | Admin | Danh sách tất cả category, kể cả inactive, phân trang. |
| GET | `/api/v1/categories/:id` | Public | ID số; trả detail/product count; ID sai 400, không tồn tại 404. |
| POST | `/api/v1/categories` | Admin | Body `name,slug?,description?,isActive?`; name 1–100; slug tự sinh/chuẩn hóa; slug trùng 409. |
| PUT | `/api/v1/categories/:id` | Admin | Cập nhật name/slug/description/isActive; giữ giá trị cũ khi field không gửi; slug trùng 409; ID/not found. |
| PATCH | `/api/v1/categories/:id/status` | Admin | Body `isActive` boolean; không gửi thì toggle; kiểm tra public list sau khi ẩn/hiện. |
| DELETE | `/api/v1/categories/:id` | Admin | Route tồn tại nhưng service chủ động từ chối 403 để bảo toàn lịch sử; không được hard delete. |

### 3.3 Order, checkout và SePay

| Method | Endpoint | Quyền | Input/chức năng cần kiểm thử |
|---|---|---|---|
| POST | `/api/v1/orders` | Customer | Body `fullName,phone,address,cartItems|items,paymentMethod?,couponCode?,trackingSessionId?,trackingAnonymousId?`; phone chuẩn Việt Nam, address tối thiểu 5, item quantity nguyên dương tối đa 100, phải có variant/product id. Tính giá từ DB, lock tồn kho transaction, coupon, shipping, tạo order/checkout session. Header `Idempotency-Key` nếu dùng phải là UUID. |
| GET | `/api/v1/orders/my-orders` | Customer | Query page/limit; chỉ order của JWT user; phân trang, không lộ order người khác. |
| GET | `/api/v1/orders/transactions` | Admin | Lịch sử payment transactions, phân trang; customer/guest bị từ chối. |
| GET | `/api/v1/orders/:id` | Optional | User owner/admin xem detail; guest phải cung cấp `phone` phù hợp nếu service yêu cầu; user khác bị 403/không lộ dữ liệu; kiểm tra IDOR. |
| GET | `/api/v1/orders/:orderCode/payment-status` | Optional | Polling trạng thái payment theo code; order không tồn tại 404; owner/session isolation; SePay sync có thể được kích hoạt. |
| GET | `/api/v1/orders/track/:code` | Optional | Guest tra cứu bằng code + phone; owner/admin không cần phone tùy service; mã sai/phone sai không được lộ thông tin. |
| POST | `/api/v1/orders/:id/cancel` | Customer | Body `reason?`; chỉ owner hoặc admin, chỉ trạng thái cho phép; hoàn tồn kho đúng một lần; không hủy COMPLETED/CANCELLED. |
| GET | `/api/v1/sepay/config` | Public | Trả bankCode, bankShortName, bankName, accountNumber/VA, accountName, isVirtualAccount; không trả secret/API token. |
| POST | `/api/v1/sepay/webhook` | API key | Header API key theo env; body transaction gồm reference/id, amount, content/code, transfer type; đúng/thiếu/thừa tiền, code không khớp, duplicate, sai key, giao dịch late. |
| GET | `/api/v1/orders` | Admin | Query `page,limit,search,status,paymentStatus,paymentMethod,startDate,endDate`; trả list, pagination, statusCounts. |
| PUT | `/api/v1/orders/:id/status` | Admin | Body `status`; kiểm tra state machine, payment prerequisite, invalid status, order không tồn tại và side effect inventory/payment. |
| POST | `/api/v1/orders/cleanup-expired` | Admin | Quét pending reservation hết hạn, chuyển/cancel phù hợp và hoàn tồn kho; chạy lặp không hoàn kho hai lần. |

### 3.4 Reviews, coupons, users và wishlist

| Method | Endpoint | Quyền | Input/chức năng cần kiểm thử |
|---|---|---|---|
| GET | `/api/v1/products/:id/reviews` | Public | Query `page,limit,rating,hasImage`; response có summary/reviews/pagination; lọc rating/image, product không có review. |
| GET | `/api/v1/products/:id/reviews/eligibility` | Customer | Trả `eligible/reason`; chỉ mua và order COMPLETED mới eligible; user khác không được dùng order của owner. |
| POST | `/api/v1/reviews` | Customer | Body `productId,rating,comment,variantInfo?`; comment bắt buộc; phải đã mua; kiểm tra rating hợp lệ theo DB/repository, duplicate nếu có rule. |
| POST | `/api/v1/reviews/:id/like` | Public | Tăng helpful/like cho review tồn tại; review không tồn tại 404; gọi lặp kiểm tra behavior mong đợi. |
| GET | `/api/v1/admin/reviews` | Admin | Danh sách review phân trang, bao gồm trạng thái moderation. |
| PUT | `/api/v1/reviews/:id/approve` | Admin | Approve review, xuất hiện public sau approve, ID không tồn tại. |
| DELETE | `/api/v1/reviews/:id` | Admin | Xóa review; customer/guest bị từ chối. |
| POST | `/api/v1/coupons/apply` | Public | Body `code,orderAmount`; code trim/uppercase; active/expiry, min order, discount PERCENT có max cap, fixed discount, finalAmount không âm. |
| GET | `/api/v1/users/profile` | Customer | Có thể query `userId` hoặc `email` trong implementation; kiểm tra customer chỉ được xem chính mình, admin xem target hợp lệ, không lộ password. |
| PUT | `/api/v1/users/profile` | Customer | Body `fullName,phone,address`; fullName bắt buộc tối đa 120, phone 8–20 ký tự hợp lệ, address tối đa 255. Không cho đổi role/email tùy ý. |
| GET | `/api/v1/users/shipping-info` | Customer | Trả thông tin giao hàng user hiện tại; chưa có dữ liệu 404 phù hợp. |
| GET | `/api/v1/users` | Admin | Query `page,limit,all,search,tier,role,status`; phân trang/export all, lọc tier/role/status, không lộ password hash. |
| PUT | `/api/v1/users/:id` | Admin | Body chỉ cho `vipTier,roleName,reason`; tier STANDARD/SILVER/GOLD/PLATINUM/VIP; role ADMIN/CUSTOMER; không cho admin tự hạ quyền chính mình. |
| PATCH | `/api/v1/users/:id/status` | Admin | Body `isActive:boolean,reason?`; khóa bắt buộc reason tối thiểu 3, không tự khóa admin, gửi email nếu SMTP có cấu hình, login/token của user bị khóa phải bị chặn. |
| DELETE | `/api/v1/users/:id` | Admin | Route không hard-delete; implementation trả 405/không cho xóa tài khoản để giữ lịch sử. |
| GET | `/api/v1/wishlist` | Customer | Query category/sort/page/limit; chỉ wishlist của user; phân trang. |
| POST | `/api/v1/wishlist` | Customer | Body `productId`; product phải active/tồn tại; thêm mới 201; thêm trùng không tạo duplicate. |
| DELETE | `/api/v1/wishlist/:productId` | Customer | Xóa item thuộc user; xóa item không thuộc user không ảnh hưởng user khác. |

### 3.5 Blog và inquiry

| Method | Endpoint | Quyền | Input/chức năng cần kiểm thử |
|---|---|---|---|
| GET | `/api/v1/blogs` | Public | Query `category,search,page,limit`; list, filter, search, pagination, empty result. |
| GET | `/api/v1/blogs/:idOrSlug` | Public | Tìm theo id hoặc slug; thiếu định danh 400, không tồn tại 404. |
| POST | `/api/v1/contact` | Public | Body `fullName,email,phone?,service?,message?`; fullName/email bắt buộc, email phải có `@`, trim/lowercase email, lưu inquiry 201. |
| GET | `/api/v1/admin/inquiries` | Admin | Danh sách inquiry phân trang. |
| POST | `/api/v1/newsletter/subscribe` | Public | Body `email,name?`; email hợp lệ, lowercase, email trùng trả success idempotent, email mới 201. |
| GET | `/api/v1/admin/newsletter-subscribers` | Admin | Danh sách subscriber phân trang. |

### 3.6 Admin catalog, inventory và báo cáo

Tất cả endpoint trong bảng này yêu cầu Admin.

| Method | Endpoint | Input/chức năng cần kiểm thử |
|---|---|---|
| GET | `/api/v1/admin/products/:id/variants` | Lấy variant/tồn kho của product; product/id sai. |
| POST | `/api/v1/admin/inventory/adjust` | Điều chỉnh tồn kho; kiểm tra quantity âm/dương, variant tồn tại, movement ledger, không cho tồn âm, actor audit. |
| GET | `/api/v1/admin/products` | Query category/search/tag/page/limit; list cả out-of-stock cho admin. |
| PATCH | `/api/v1/admin/products/:id/category` | Body `categoryId`; id/category phải integer dương; product/category không tồn tại 404; cập nhật category. |
| GET | `/api/v1/admin/products/inventory` | Query page/limit/search hoặc `productIds=id1,id2`; trả tồn kho theo product. |
| GET | `/api/v1/admin/stats` | KPI dashboard, cache, tổng order/revenue/customer/review/inventory phù hợp DB. |
| GET | `/api/v1/admin/revenue` | Báo cáo revenue theo query period/date/product; kiểm tra tổng và filter. |
| GET | `/api/v1/admin/reports/cash-flow` | Query period/from/to/method/type/page/limit; validate ngày và period; dòng tiền. |
| GET | `/api/v1/admin/reports/payment-reconciliation` | Query status/from/to/page/limit; matched/unmatched/late/overpayment. |
| POST | `/api/v1/admin/reports/payment-reconciliation/unmatched/:id/resolve` | Body `matchedStatus?,matchedOrderCode?`; resolve unmatched, actor audit, reject id sai. |
| GET | `/api/v1/admin/reports/refunds` | Query period/from/to/status/productId/page/limit; danh sách refund và tổng hợp. |
| POST | `/api/v1/admin/reports/refunds` | Body `orderId,orderItemId?,paymentTransactionId?,amount,reason,status?`; không refund quá tổng đã thanh toán/đã refund; cập nhật payment status khi đủ. |
| PATCH | `/api/v1/admin/reports/refunds/:id` | Body `status`; chuyển trạng thái refund hợp lệ, cập nhật order payment status, không cập nhật record không tồn tại. |
| GET | `/api/v1/admin/reports/revenue/export` | Query report filters, `format=json` trả JSON; mặc định CSV với Content-Type/Disposition đúng. |
| GET | `/api/v1/admin/reports/orders` | Query period/from/to/status/paymentMethod/paymentStatus; báo cáo order theo kỳ. |
| GET | `/api/v1/admin/reports/inventory-movements` | Query from/to/productId/variantId/movementType/page/limit; ledger nhập/xuất/hoàn/hao hụt. |
| GET | `/api/v1/admin/reports/reviews` | Query period/from/to/productId/rating; thống kê review. |
| GET | `/api/v1/admin/reports/memberships` | Query period/from/to/tier; thống kê membership. |
| GET | `/api/v1/admin/inventory/batches` | Danh sách lô nhập, phân trang. |
| POST | `/api/v1/admin/inventory/batch-import` | Body `batchCode,supplier?,quantity,totalCost?,notes?`; batchCode/quantity bắt buộc, tạo batch 201, kiểm tra quantity hợp lệ. |

### 3.7 Tracking, recommendations và analytics/AI admin

Tracking là public nhưng có `optionalAuth` và tracking limiter.

| Method | Endpoint | Quyền | Input/chức năng cần kiểm thử |
|---|---|---|---|
| POST | `/api/tracking/consent` | Optional | Body `anonymous_id,consent_type,consent_status,policy_version?`; type ESSENTIAL/ANALYTICS/MARKETING, status GRANTED/DENIED, từ chối analytics phải chặn event không thiết yếu. |
| POST | `/api/tracking/session/start` | Optional | Body `session_id,anonymous_id,landing_page?,referrer?,device_type?,browser?,operating_system?,traffic_source?,utm_source?,utm_medium?,utm_campaign?`; upsert session, resolve Direct/Search/Social/Referral/Campaign, link anonymous khi login. |
| POST | `/api/tracking/session/heartbeat` | Optional | Body `session_id,ended?`; update last activity/kết thúc session. |
| POST | `/api/tracking/events` | Optional | Một event hoặc object; event cần `event_id,event_name,anonymous_id,session_id`; kiểm tra allowlist, consent, timestamp sai, sanitize sensitive keys/string dài, user_id lấy từ JWT không tin client. |
| POST | `/api/tracking/events/batch` | Optional | Body `{events:[...]}` hoặc array; batch tối đa theo constant, đếm accepted/inserted/duplicates/rejected, idempotent event_id. |
| POST | `/api/tracking/cart-sync` | Optional | Body `anonymous_id,session_id?,cart_items?`; upsert abandoned cart, giới hạn 30 item, thiếu anonymous_id trả synced false. |
| GET | `/api/v1/recommendations` | Optional | Query userId/sessionId/anonymousId/productId/limit, header `x-session-id/x-anonymous-id`; trả items, mode, contextCount; không lộ dữ liệu user khác. |
| GET | `/api/v1/recommendations/similar/:productId` | Optional | Sản phẩm tương tự, limit mặc định 4, product id sai/không có. |
| GET | `/api/admin/analytics/overview` | Admin | Query range/days/from/to; behavior overview. |
| GET | `/api/admin/analytics/conversion-funnel` | Admin | Funnel visits → views → add cart → checkout → purchase và drop-off. |
| GET | `/api/admin/analytics/timeline` | Admin | Series theo range/time granularity. |
| GET | `/api/admin/analytics/audience` | Admin | Device, traffic source, browser, OS, top pages; page/limit. |
| GET | `/api/admin/analytics/search` | Admin | Search keywords, zero-result, zeroPage/page/limit. |
| GET | `/api/admin/analytics/top-products` | Admin | Top interaction products, pagination. |
| GET | `/api/admin/analytics/abandoned-carts` | Admin | Query page/limit/status/search; items, summary, pagination; trạng thái recovered/pending. |
| GET | `/api/admin/analytics/export` | Admin | Query range/date; trả CSV đúng header. |
| GET | `/api/admin/analytics/realtime` | Admin | Query page/limit/eventName/search; snapshot active sessions/feed. |
| GET | `/api/admin/analytics/realtime/stream` | Admin | SSE: kết nối nhận event `connected`, behavior event và ping; đóng connection phải cleanup listener. |
| POST | `/api/admin/analytics/aggregate` | Admin | Body `{date?}`; chạy daily aggregation. |
| GET | `/api/admin/analytics/product/:id` | Admin | Product analytics/forecast detail; ID không hợp lệ 400, không tồn tại phù hợp. |
| GET | `/api/admin/analytics/customer/:id` | Admin | Customer journey, filter event/session/product/date/page/limit; khách không tồn tại 404. |
| GET | `/api/admin/ai/forecast` | Admin | Query days/page/limit; cached demand forecast và pagination. |
| GET | `/api/admin/ai/top-predicted-products` | Admin | Query days/page/limit; top dự báo. |
| GET | `/api/admin/ai/product/:id/forecast` | Admin | Forecast chi tiết sản phẩm. |
| GET | `/api/admin/ai/low-stock-risk` | Admin | Danh sách forecast có nguy cơ thiếu hàng, pagination. |
| GET | `/api/admin/ai/model-performance` | Admin | Version/model metrics/alerts. |
| POST | `/api/admin/ai/model/rollback` | Admin | Body `modelVersion` bắt buộc; rollback version hợp lệ/không tồn tại. |
| POST | `/api/admin/ai/run-aggregation` | Admin | Chạy aggregation manual. |
| POST | `/api/admin/ai/trigger-predict` | Admin | Gọi Python AI prediction; thành công hoặc 503 khi service không khả dụng. |
| POST | `/api/admin/ai/trigger-train` | Admin | Gọi train; thành công hoặc 503. |
| POST | `/api/admin/ai/trigger-evaluate` | Admin | Gọi evaluate; thành công hoặc 503. |
| POST | `/api/v1/ai/chat` | Optional | Body `sessionCode?,message?,imageData?,channel?`; message hoặc ảnh bắt buộc, tối đa message 1500; intent general/outfit/bestseller/size/coupon/order/photo; lưu user+bot message. |
| GET | `/api/v1/ai/chat/sessions` | Optional | Query codes/page/limit; guest chỉ đọc session codes phù hợp, user đọc session của mình, pagination. |
| GET | `/api/v1/ai/chat/history` | Optional | Query sessionCode/includeClosed=1; thiếu cả sessionCode và user 400; kiểm tra ownership/closed. |
| DELETE | `/api/v1/ai/chat/history` | Optional | Query/body sessionCode, permanent=1/true; đóng session hoặc xóa vĩnh viễn; guest không được xóa session authenticated. |
| POST | `/api/v1/ai/search-image` | Optional | Body `imageData,message?`; thiếu ảnh 400; validate image, trả analysis/aiProvider/attachmentUrl/recommendations. |

## 4. Bộ kiểm thử bắt buộc ChatGPT cần sinh

### 4.1 Happy path

Sinh test case cho từng endpoint thành công với dữ liệu hợp lệ, kiểm tra status, response schema và DB side effect.

### 4.2 Validation và boundary

Với mọi input, test: thiếu field, null, rỗng, sai kiểu, chuỗi chỉ có khoảng trắng, độ dài min/max/max+1, số 0/âm/số thập phân/NaN, enum sai, array rỗng, array quá giới hạn, Unicode/tiếng Việt, ký tự đặc biệt và payload lớn.

### 4.3 Authentication/RBAC/IDOR

Mỗi endpoint Customer/Admin cần test Guest, token thiếu Bearer, token malformed, token expired, token ký sai secret, Customer gọi Admin, Admin gọi dữ liệu user khác, Customer A truy cập order/wishlist/chat/session của Customer B.

### 4.4 Database và tính toàn vẹn

- Giá order phải lấy từ DB, không lấy giá client.
- Coupon phải tính từ DB và không vượt max discount.
- Tồn kho không âm; hủy/expire hoàn đúng số lượng; retry không hoàn hai lần.
- Unique/idempotency cho email, wishlist, webhook, checkout request và tracking event.
- Transaction lỗi giữa chừng phải rollback toàn bộ.
- Soft-delete vẫn bảo toàn order/review/history liên quan.

### 4.5 Concurrency và race condition

- Nhiều request đồng thời mua variant chỉ còn 1–2 sản phẩm: chỉ đúng số request được thành công.
- Nhiều request cùng coupon có giới hạn usage: `used_count` không vượt giới hạn.
- Cùng `Idempotency-Key`: chỉ tạo một order/checkout session.
- Gửi cùng SePay webhook nhiều lần: chỉ một payment effect.
- Hai admin cập nhật cùng order/status hoặc inventory: state cuối hợp lệ, không lost update.

### 4.6 Security và robustness

Test SQL injection trong query, XSS trong name/comment/blog/contact, path traversal ở image, upload ảnh sai MIME/ảnh quá lớn, CORS origin lạ, security headers Helmet, rate limit 429, 404 route, global error handler, không trả stack trace/secret/password hash.

### 4.7 Background/external service

Kiểm tra expired-order job mỗi 60 giây, ML lifecycle job, SMTP lỗi nhưng update account vẫn hoàn tất, Google OAuth chưa cấu hình, Gemini/Python service timeout/503, SePay API timeout, SSE client disconnect và cache invalidation sau thay đổi dữ liệu.

## 5. Các điểm cần ghi rõ khi sinh test case

Đây là các khác biệt quan trọng giữa tài liệu cũ và code hiện tại:

1. Tạo order thực tế yêu cầu Bearer JWT (`verifyToken`), không phải guest checkout.
2. Tạo review thực tế yêu cầu Bearer JWT và kiểm tra đã mua/completed, không phải public.
3. `POST /api/v1/sepay/simulate-payment` không có route trong code hiện tại; nếu test tài liệu cũ thì expected là 404.
4. Admin analytics có cả prefix `/api/admin/...` và `/api/v1/admin/...` do app mount hai lần; phải test prefix frontend đang sử dụng.
5. `DELETE /api/v1/categories/:id` route có tồn tại nhưng service từ chối 403 để bảo toàn lịch sử.
6. `DELETE /api/v1/users/:id` route có tồn tại nhưng controller trả 405, không hard-delete.
7. Tài liệu cũ có thể ghi số endpoint thấp hơn; báo cáo này bao gồm cả tracking, analytics, recommendations, AI history và admin reports.

## 6. Định dạng đầu ra yêu cầu ChatGPT Plus

Hãy sinh test case dạng bảng với các cột:

`Test Case ID | Module | Endpoint/UI | Mục tiêu | Preconditions | Test data/request | Steps | Expected HTTP/UI result | Expected DB/side effect | Priority | Type`

Quy ước:

- ID theo module: `AUTH-001`, `PROD-001`, `ORDER-001`, `PAY-001`, `ADMIN-001`, `TRACK-001`, `AI-001`...
- Type gồm `Positive`, `Negative`, `Boundary`, `Security`, `Concurrency`, `Integration`, `UI`, `Performance`.
- Không bỏ qua endpoint vì không có tài liệu payload đầy đủ; nếu chưa đủ thông tin thì đánh dấu `Assumption/Need verification` thay vì tự bịa.
- Ưu tiên P0/P1 cho auth, order, payment, inventory, RBAC, IDOR, idempotency; P2 cho catalog/content; P3 cho giao diện phụ.
- Mỗi test phải có expected status cụ thể hoặc điều kiện rõ ràng, không ghi chung chung “hệ thống hoạt động bình thường”.
- Sau khi sinh xong, trả về cả danh sách test case và danh sách dữ liệu seed/fixture cần chuẩn bị.

## Prompt sẵn để gửi ChatGPT Plus

```text
Bạn là QA Lead. Hãy đọc báo cáo chức năng AURALIÈ dưới đây và sinh bộ test case đầy đủ cho backend REST API, frontend UI và các luồng tích hợp.

Yêu cầu:
1. Bao phủ tất cả endpoint/UI được liệt kê, không chỉ happy path.
2. Với mỗi endpoint, tạo positive, validation, boundary, authentication, RBAC, IDOR, database integrity, concurrency và external-service failure khi phù hợp.
3. Dùng đúng quyền Guest/Customer/Admin/API key và đúng các trạng thái Order/Payment.
4. Ghi rõ HTTP method, URL, query/body/header, precondition, steps, expected status/response, expected DB side effect, priority và type.
5. Ưu tiên các rủi ro: tạo trùng order, webhook trùng, tồn kho âm, coupon vượt usage, client giả mạo giá, truy cập order người khác, khóa tài khoản, refund vượt tiền đã trả.
6. Nếu báo cáo có điểm đánh dấu “khác tài liệu cũ”, lấy mã nguồn hiện tại làm chuẩn.
7. Tách thành các nhóm: AUTH, CATALOG, CATEGORY, CART/CHECKOUT, ORDER, PAYMENT/SEPAY, REVIEW, COUPON, USER, WISHLIST, BLOG/INQUIRY, ADMIN/INVENTORY/REPORT, TRACKING, RECOMMENDATION, ANALYTICS/AI, UI.
8. Trả bảng test case có ID liên tục và cuối cùng trả danh sách fixture/seed cần chuẩn bị.

[DÁN TOÀN BỘ NỘI DUNG BÁO CÁO NÀY Ở ĐÂY]
```

## 7. Cách gửi ngược test case để thực thi

Khi có bộ test case, gửi lại theo từng nhóm hoặc file Markdown/Excel. Ưu tiên gửi trước các nhóm `AUTH`, `ORDER`, `PAYMENT/SEPAY`, `INVENTORY`, `RBAC/IDOR` để kiểm thử rủi ro cao trước; sau đó gửi catalog, review, analytics và UI.

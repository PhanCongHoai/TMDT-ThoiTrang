# AI Database Access Policy — AURALIÈ

> Sinh từ schema SQL Server thực tế **AURALIE_FashionDB** vào 2026-12-04T18:03:20.876Z. Không đọc dữ liệu nghiệp vụ; chỉ đọc metadata schema và row count. Tổng số bảng: **42**.

## Nguyên tắc thực thi

- Gemini không có tài khoản SQL Server, không nhận connection string và không được tạo SQL.
- Mọi truy vấn AI đi qua `AiQueryService` và các repository method được allow-list.
- Công cụ dữ liệu khách hàng bắt buộc lấy `userId` từ JWT Backend; không nhận `customer_id` từ nội dung chat.
- Dữ liệu truy vấn chỉ dùng `SELECT`; INSERT/UPDATE/DELETE trong chat chỉ là lưu phiên/tin nhắn, không phải công cụ dữ liệu cho Gemini.
- `SUCCESS_EMPTY` là kết quả hợp lệ không có dữ liệu; `QUERY_ERROR` không được biến thành câu trả lời đoán.

## Công cụ được phép

| Tool | Quyền | Mục đích |
|---|---|---|
| `searchProducts` | A | Tìm sản phẩm theo danh mục/từ khóa/khoảng giá, còn hoạt động và còn hàng |
| `getProductDetails` | A | Chi tiết sản phẩm, biến thể, thuộc tính và trạng thái hiện tại |
| `checkProductAvailability` | A | Kiểm tra biến thể, size, màu và tồn kho hiện tại |
| `getActivePromotions` | A | Chỉ mã còn hiệu lực, còn lượt sử dụng |
| `getStorePolicies` | A | Chính sách Backend được phê duyệt |
| `getMyOrders` / `getMyOrderDetails` | B | Chỉ đơn thuộc `req.user.id` |
| `getMyProfileSummary` | B | Chỉ hạng VIP/điểm cần thiết; không đưa tổng chi tiêu vào prompt |
| `getMyWishlist` | B | Chỉ wishlist của tài khoản hiện tại |
| `getMyCart` | B | Từ chối nếu không có nguồn giỏ hàng máy chủ chuẩn; không giả làm giỏ DB |
| `getPersonalizedRecommendations` | B/D | Gọi Recommendation Service với `req.user.id`; không đọc bảng hành vi trực tiếp từ Gemini |

## Phân loại schema và quyền từng cột

### dbo.abandoned_carts

- Row count tại thời điểm khảo sát: **3**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY user_id → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_email | nvarchar(150) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| cart_data_json | nvarchar(MAX) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| abandoned_at | datetime2 | YES | (getdate()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| reminder_sent_count | int | YES | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| last_notified_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| coupon_code_offered | nvarchar(50) | YES | (N'AURALIE2026') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| status | nvarchar(30) | YES | (N'PENDING') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| anonymous_id | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| session_id | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.account_status_history

- Row count tại thời điểm khảo sát: **2**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY user_id → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| action | nvarchar(20) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| reason | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| email_sent | bit | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| acted_by | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| acted_by_name | nvarchar(120) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| acted_at | datetime2 | NO | (sysdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.ai_chat_messages

- Row count tại thời điểm khảo sát: **69**
- Phân loại: **Nhóm B — chỉ dữ liệu của khách đã xác thực**
- Khóa: FOREIGN KEY session_id → ai_chat_sessions.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| session_id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| sender_type | nvarchar(20) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| message_text | nvarchar(MAX) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| attachment_type | nvarchar(30) | YES | (N'NONE') | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| attachment_url | nvarchar(MAX) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| intent_detected | nvarchar(50) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| created_at | datetime2 | YES | (getdate()) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| metadata_json | nvarchar(MAX) | YES |  | C/DENY: không đưa cho AI khách hàng |
| feedback_status | nvarchar(20) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| feedback_note | nvarchar(500) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| feedback_at | datetime2 | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |

### dbo.ai_chat_sessions

- Row count tại thời điểm khảo sát: **18**
- Phân loại: **Nhóm B — chỉ dữ liệu của khách đã xác thực**
- Khóa: FOREIGN KEY user_id → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| session_code | nvarchar(64) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| user_id | int | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| channel | nvarchar(30) | YES | (N'WEB_WIDGET') | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| status | nvarchar(30) | YES | (N'ACTIVE') | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| created_at | datetime2 | YES | (getdate()) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| updated_at | datetime2 | YES | (getdate()) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |

### dbo.ai_image_embeddings

- Row count tại thời điểm khảo sát: **2**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY product_id → products.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| product_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| image_url | nvarchar(MAX) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| feature_vector_json | nvarchar(MAX) | NO |  | C/DENY: không đưa cho AI khách hàng |
| detected_category | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| confidence_score | decimal | YES | ((98.50)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| indexed_at | datetime2 | YES | (getdate()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.blogs

- Row count tại thời điểm khảo sát: **6**
- Phân loại: **Nhóm A — công khai, chỉ đọc có chọn lọc**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | A: dữ liệu công khai, chỉ đọc |
| title | nvarchar(255) | NO |  | A: dữ liệu công khai, chỉ đọc |
| slug | nvarchar(255) | NO |  | A: dữ liệu công khai, chỉ đọc |
| category | nvarchar(100) | NO |  | A: dữ liệu công khai, chỉ đọc |
| summary | nvarchar(MAX) | YES |  | A: dữ liệu công khai, chỉ đọc |
| content | nvarchar(MAX) | NO |  | A: dữ liệu công khai, chỉ đọc |
| cover_image | nvarchar(MAX) | YES |  | A: dữ liệu công khai, chỉ đọc |
| author_name | nvarchar(100) | YES | (N'AURALIÈ Editorial Team') | A: dữ liệu công khai, chỉ đọc |
| published_at | datetime2 | YES | (getdate()) | A: dữ liệu công khai, chỉ đọc |

### dbo.categories

- Row count tại thời điểm khảo sát: **6**
- Phân loại: **Nhóm A — công khai, chỉ đọc có chọn lọc**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | A: dữ liệu công khai, chỉ đọc |
| name | nvarchar(100) | NO |  | A: dữ liệu công khai, chỉ đọc |
| slug | nvarchar(100) | NO |  | A: dữ liệu công khai, chỉ đọc |
| description | nvarchar(MAX) | YES |  | A: dữ liệu công khai, chỉ đọc |
| is_active | bit | NO | ((1)) | A: dữ liệu công khai, chỉ đọc |

### dbo.contact_inquiries

- Row count tại thời điểm khảo sát: **0**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| full_name | nvarchar(100) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| email | nvarchar(150) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| phone | nvarchar(20) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| service | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| message | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| status | nvarchar(30) | YES | ('PENDING') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | YES | (sysdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.coupons

- Row count tại thời điểm khảo sát: **5**
- Phân loại: **Nhóm A — chỉ khuyến mãi đang hoạt động; không lộ trường vận hành**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | C/DENY: trường vận hành khuyến mãi không công khai |
| code | nvarchar(50) | NO |  | A: chỉ mã đang hoạt động sau khi lọc thời hạn/lượt dùng |
| discount_type | nvarchar(20) | NO | (N'PERCENT') | A: chỉ mã đang hoạt động sau khi lọc thời hạn/lượt dùng |
| discount_value | decimal | NO |  | A: chỉ mã đang hoạt động sau khi lọc thời hạn/lượt dùng |
| min_order_amount | decimal | YES | ((0)) | A: chỉ mã đang hoạt động sau khi lọc thời hạn/lượt dùng |
| max_discount_amount | decimal | YES |  | A: chỉ mã đang hoạt động sau khi lọc thời hạn/lượt dùng |
| usage_limit | int | YES | ((100)) | C/DENY: trường vận hành khuyến mãi không công khai |
| used_count | int | YES | ((0)) | C/DENY: trường vận hành khuyến mãi không công khai |
| expiry_date | datetime2 | YES |  | A: chỉ mã đang hoạt động sau khi lọc thời hạn/lượt dùng |
| is_active | bit | YES | ((1)) | C/DENY: trường vận hành khuyến mãi không công khai |

### dbo.inventory_imports

- Row count tại thời điểm khảo sát: **3**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| batch_code | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| supplier_name | nvarchar(150) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_quantity | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_cost | decimal | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| imported_by | nvarchar(100) | YES | (N'Admin System') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| notes | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | YES | (getdate()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.inventory_movements

- Row count tại thời điểm khảo sát: **66**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY variant_id → product_variants.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| variant_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| product_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| movement_type | nvarchar(30) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| quantity_delta | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| stock_before | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| stock_after | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| source_type | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| source_ref | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| note | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| actor_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| unit_loss | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.membership_history

- Row count tại thời điểm khảo sát: **2**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY user_id → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| from_tier | nvarchar(30) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| to_tier | nvarchar(30) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| reason | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| updated_by | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| updated_by_name | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| changed_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.MLModelVersions

- Row count tại thời điểm khảo sát: **1**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| model_version | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| model_type | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| horizon_days | int | NO | ((7)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| training_date | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| dataset_start_date | date | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| dataset_end_date | date | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| hyperparameters_json | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| train_metrics_json | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| val_metrics_json | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| test_metrics_json | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| feature_schema_json | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| artifact_path | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| status | nvarchar(30) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| is_production | bit | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| notes | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| updated_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.MLMonitoringAlerts

- Row count tại thời điểm khảo sát: **0**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | bigint | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| alert_type | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| severity | nvarchar(20) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| product_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| model_version | nvarchar(50) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| metric_value | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| threshold_value | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| message | nvarchar(MAX) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| is_resolved | bit | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| resolved_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.MLTrainingLogs

- Row count tại thời điểm khảo sát: **3**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | bigint | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| run_id | nvarchar(80) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| trigger_type | nvarchar(40) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| model_version | nvarchar(50) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| status | nvarchar(30) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| dataset_rows | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| mae | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| rmse | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| wape | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| forecast_bias | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| baseline_mae | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| promoted | bit | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| message | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| started_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| finished_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.newsletter_subscribers

- Row count tại thời điểm khảo sát: **0**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| email | nvarchar(150) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| name | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| is_active | bit | YES | ((1)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| subscribed_at | datetime2 | YES | (sysdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.order_items

- Row count tại thời điểm khảo sát: **128**
- Phân loại: **Nhóm B — chỉ dữ liệu của khách đã xác thực**
- Khóa: FOREIGN KEY order_id → orders.id; FOREIGN KEY variant_id → product_variants.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| order_id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| variant_id | int | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| quantity | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| price | decimal | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| product_name | nvarchar(200) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| sku | nvarchar(50) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| size | nvarchar(20) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| color | nvarchar(100) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| unit_cost | decimal | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| product_image_url | nvarchar(MAX) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |

### dbo.order_status_history

- Row count tại thời điểm khảo sát: **65**
- Phân loại: **Chưa mở cho AI khách hàng — cần phê duyệt riêng**
- Khóa: FOREIGN KEY changed_by → users.id; FOREIGN KEY order_id → orders.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| order_id | int | NO |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| from_status | nvarchar(30) | YES |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| to_status | nvarchar(30) | NO |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| changed_by | int | YES |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| note | nvarchar(500) | YES |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| changed_at | datetime2 | NO | (sysutcdatetime()) | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |

### dbo.orders

- Row count tại thời điểm khảo sát: **141**
- Phân loại: **Nhóm B — chỉ dữ liệu của khách đã xác thực**
- Khóa: FOREIGN KEY user_id → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| user_id | int | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| order_code | nvarchar(50) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| total_amount | decimal | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| discount_amount | decimal | YES | ((0)) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| shipping_fee | decimal | YES | ((0)) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| shipping_address | nvarchar(MAX) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| phone_number | nvarchar(20) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| payment_method | nvarchar(30) | YES | (N'COD') | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| payment_status | nvarchar(30) | YES | (N'UNPAID') | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| tracking_code | nvarchar(50) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| status | nvarchar(30) | YES | (N'PENDING') | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| created_at | datetime2 | YES | (getdate()) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| completed_at | datetime2 | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| paid_at | datetime2 | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| checkout_request_key | uniqueidentifier | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| checkout_request_hash | char(64) | YES |  | C/DENY: không đưa cho AI khách hàng |
| refund_eligible | bit | NO | ((1)) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| refund_exclusion_reason | nvarchar(500) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |

### dbo.payment_transactions

- Row count tại thời điểm khảo sát: **38**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY order_id → orders.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| transaction_code | nvarchar(64) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| order_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| payment_method | nvarchar(30) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| amount | decimal | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| gateway_response_code | nvarchar(20) | YES | (N'00') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| status | nvarchar(30) | YES | (N'SUCCESS') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| paid_at | datetime2 | YES | (getdate()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.product_images

- Row count tại thời điểm khảo sát: **52**
- Phân loại: **Nhóm A — công khai, chỉ đọc có chọn lọc**
- Khóa: FOREIGN KEY product_id → products.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | A: dữ liệu công khai, chỉ đọc |
| product_id | int | NO |  | A: dữ liệu công khai, chỉ đọc |
| image_url | nvarchar(MAX) | NO |  | A: dữ liệu công khai, chỉ đọc |
| is_thumbnail | bit | YES | ((0)) | A: dữ liệu công khai, chỉ đọc |

### dbo.product_interactions

- Row count tại thời điểm khảo sát: **37**
- Phân loại: **Chưa mở cho AI khách hàng — cần phê duyệt riêng**
- Khóa: FOREIGN KEY product_id → products.id; FOREIGN KEY user_id → users.id; PRIMARY KEY interaction_id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| interaction_id | bigint | NO |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| user_id | int | YES |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| anonymous_id | nvarchar(100) | NO |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| session_id | nvarchar(100) | NO |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| product_id | int | NO |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| variant_id | int | YES |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| interaction_type | nvarchar(50) | NO |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| interaction_value | nvarchar(255) | YES |  | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |
| created_at | datetime2 | NO | (sysutcdatetime()) | C/D: mặc định từ chối, chỉ mở qua API được phê duyệt |

### dbo.product_reviews

- Row count tại thời điểm khảo sát: **6**
- Phân loại: **Nhóm A/B — chỉ review đã được phép hiển thị; không lộ dữ liệu cá nhân không cần thiết**
- Khóa: FOREIGN KEY user_id → users.id; FOREIGN KEY product_id → products.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | A: dữ liệu công khai, chỉ đọc |
| product_id | int | NO |  | A: dữ liệu công khai, chỉ đọc |
| user_name | nvarchar(100) | NO |  | A: dữ liệu công khai, chỉ đọc |
| user_email | nvarchar(150) | YES |  | A: dữ liệu công khai, chỉ đọc |
| rating | int | YES |  | A: dữ liệu công khai, chỉ đọc |
| comment | nvarchar(MAX) | NO |  | A: dữ liệu công khai, chỉ đọc |
| variant_info | nvarchar(100) | YES |  | A: dữ liệu công khai, chỉ đọc |
| image_url | nvarchar(MAX) | YES |  | A: dữ liệu công khai, chỉ đọc |
| admin_reply | nvarchar(MAX) | YES |  | A: dữ liệu công khai, chỉ đọc |
| is_verified_buyer | bit | YES | ((1)) | A: dữ liệu công khai, chỉ đọc |
| helpful_count | int | YES | ((0)) | A: dữ liệu công khai, chỉ đọc |
| created_at | datetime2 | YES | (getdate()) | A: dữ liệu công khai, chỉ đọc |
| user_id | int | YES |  | A: dữ liệu công khai, chỉ đọc |

### dbo.product_variants

- Row count tại thời điểm khảo sát: **371**
- Phân loại: **Nhóm A — công khai, chỉ đọc có chọn lọc**
- Khóa: FOREIGN KEY product_id → products.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | A: chỉ trường cần thiết cho sản phẩm/biến thể |
| product_id | int | NO |  | A: chỉ trường cần thiết cho sản phẩm/biến thể |
| size | nvarchar(20) | NO |  | A: dữ liệu công khai, chỉ đọc |
| color | nvarchar(100) | NO |  | A: dữ liệu công khai, chỉ đọc |
| stock_quantity | int | YES | ((0)) | A: chỉ trường cần thiết cho sản phẩm/biến thể |
| variant_price | decimal | YES |  | A: dữ liệu công khai, chỉ đọc |
| sku | nvarchar(50) | YES |  | A: chỉ trường cần thiết cho sản phẩm/biến thể |
| cost_price | decimal | YES |  | C/DENY: không đưa cho AI khách hàng |

### dbo.ProductDailyMetrics

- Row count tại thời điểm khảo sát: **367**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY product_id → products.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | bigint | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| product_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| metric_date | date | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_views | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| unique_viewers | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_searches_clicked | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_cart_adds | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_wishlist_adds | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_orders | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_units_sold | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_revenue | decimal | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| conversion_rate | decimal | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| current_price | decimal | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| stock_quantity | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| is_out_of_stock | bit | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| trend_anomaly_flag | nvarchar(30) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| updated_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.ProductForecasts

- Row count tại thời điểm khảo sát: **120**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY product_id → products.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | bigint | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| product_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| forecast_base_date | date | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| horizon_days | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| target_date_end | date | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| predicted_quantity | decimal | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| confidence_low | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| confidence_high | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| trend_direction | nvarchar(20) | NO | ('STABLE') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| growth_rate_percent | decimal | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| recommended_restock_qty | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| low_stock_risk | bit | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| model_version | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| actual_quantity | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| abs_error | decimal | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| evaluated_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| updated_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.ProductInventorySnapshots

- Row count tại thời điểm khảo sát: **367**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY product_id → products.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | bigint | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| product_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| snapshot_date | date | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| stock_quantity | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| is_out_of_stock | bit | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.products

- Row count tại thời điểm khảo sát: **52**
- Phân loại: **Nhóm A — công khai, chỉ đọc có chọn lọc**
- Khóa: FOREIGN KEY category_id → categories.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | A: dữ liệu công khai, chỉ đọc |
| name | nvarchar(200) | NO |  | A: dữ liệu công khai, chỉ đọc |
| slug | nvarchar(200) | NO |  | A: dữ liệu công khai, chỉ đọc |
| description | nvarchar(MAX) | YES |  | A: dữ liệu công khai, chỉ đọc |
| base_price | decimal | NO |  | A: dữ liệu công khai, chỉ đọc |
| category_id | int | YES |  | A: dữ liệu công khai, chỉ đọc |
| tag | nvarchar(50) | YES | (N'NEW ARRIVAL') | A: dữ liệu công khai, chỉ đọc |
| material | nvarchar(150) | YES | (N'100% Cashmere Lụa Ý') | A: dữ liệu công khai, chỉ đọc |
| fit | nvarchar(100) | YES | (N'European Tailored Fit') | A: dữ liệu công khai, chỉ đọc |
| lining | nvarchar(150) | YES | (N'Lụa Cupro Thượng Hạng') | A: dữ liệu công khai, chỉ đọc |
| hardware | nvarchar(150) | YES | (N'Khuy Sừng / Khóa Mạ Vàng 18K') | A: dữ liệu công khai, chỉ đọc |
| origin | nvarchar(150) | YES | (N'Atelier AURALIÈ') | A: dữ liệu công khai, chỉ đọc |
| is_active | bit | YES | ((1)) | A: dữ liệu công khai, chỉ đọc |
| created_at | datetime2 | YES | (getdate()) | A: dữ liệu công khai, chỉ đọc |
| cost_price | decimal | YES |  | C/DENY: không đưa cho AI khách hàng |

### dbo.refund_records

- Row count tại thời điểm khảo sát: **5**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY order_id → orders.id; FOREIGN KEY order_item_id → order_items.id; FOREIGN KEY payment_transaction_id → payment_transactions.id; FOREIGN KEY processed_by → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| refund_code | nvarchar(64) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| order_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| order_item_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| payment_transaction_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| amount | decimal | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| reason | nvarchar(500) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| status | nvarchar(30) | NO | (N'CONFIRMED') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| processed_by | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| processed_by_name | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| refunded_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| request_type | nvarchar(40) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| requested_by | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| requested_by_name | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| requested_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| approved_by | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| approved_by_name | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| approved_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| rejection_reason | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| payout_method | nvarchar(40) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| bank_name | nvarchar(120) | YES |  | C/DENY: không đưa cho AI khách hàng |
| bank_account_name | nvarchar(160) | YES |  | C/DENY: không đưa cho AI khách hàng |
| bank_account_number | nvarchar(80) | YES |  | C/DENY: không đưa cho AI khách hàng |
| customer_note | nvarchar(1000) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| transfer_reference | nvarchar(120) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| transferred_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.review_likes

- Row count tại thời điểm khảo sát: **0**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY review_id → product_reviews.id; FOREIGN KEY user_id → users.id; PRIMARY KEY review_id; PRIMARY KEY user_id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| review_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.roles

- Row count tại thời điểm khảo sát: **2**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| role_name | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.sepay_checkout_sessions

- Row count tại thời điểm khảo sát: **5**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY order_id → orders.id; FOREIGN KEY user_id → users.id; PRIMARY KEY code

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| code | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| request_key | uniqueidentifier | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| request_hash | char(64) | YES |  | C/DENY: không đưa cho AI khách hàng |
| order_data | nvarchar(MAX) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| items | nvarchar(MAX) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| coupon_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_amount | decimal | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| received_amount | decimal | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| expires_at | datetime2 | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| expired | bit | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| order_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.sepay_checkout_transfers

- Row count tại thời điểm khảo sát: **7**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY checkout_code → sepay_checkout_sessions.code; PRIMARY KEY transaction_code

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| transaction_code | nvarchar(64) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| checkout_code | nvarchar(50) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| amount | decimal | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| paid_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| late | bit | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.sepay_unmatched_transactions

- Row count tại thời điểm khảo sát: **0**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY matched_by → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| transaction_code | nvarchar(64) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| gateway | nvarchar(64) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| transfer_type | nvarchar(20) | NO | (N'in') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| amount | decimal | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| content | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| matched_status | nvarchar(30) | NO | (N'UNMATCHED') | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| matched_order_code | nvarchar(50) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| matched_by | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| matched_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| raw_payload | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| received_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.sysdiagrams

- Row count tại thời điểm khảo sát: **0**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY diagram_id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| name | nvarchar(128) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| principal_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| diagram_id | int | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| version | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| definition | varbinary(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.tracking_consents

- Row count tại thời điểm khảo sát: **3**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY user_id → users.id; PRIMARY KEY consent_id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| consent_id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| user_id | int | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| anonymous_id | nvarchar(100) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| consent_type | nvarchar(50) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| consent_status | nvarchar(20) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| consent_timestamp | datetime2 | NO | (sysutcdatetime()) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| policy_version | nvarchar(20) | NO | ('1.0') | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |

### dbo.user_behavior_daily

- Row count tại thời điểm khảo sát: **44**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | bigint | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| behavior_date | date | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| actor_key | nvarchar(120) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| anonymous_id | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_product_views | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_searches | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_cart_adds | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_wishlist_adds | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_purchases | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_orders | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| total_spent | decimal | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| updated_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.user_events

- Row count tại thời điểm khảo sát: **453**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY category_id → categories.id; FOREIGN KEY product_id → products.id; FOREIGN KEY session_id → user_sessions.session_id; FOREIGN KEY user_id → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | bigint | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| event_id | nvarchar(100) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| event_name | nvarchar(80) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| anonymous_id | nvarchar(100) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| session_id | nvarchar(100) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| product_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| category_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| event_timestamp | datetime2 | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| page_url | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| referrer_url | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| device_type | nvarchar(30) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| browser | nvarchar(50) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| operating_system | nvarchar(50) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| event_properties | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.user_search_history

- Row count tại thời điểm khảo sát: **2**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY clicked_product_id → products.id; FOREIGN KEY user_id → users.id; PRIMARY KEY search_id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| search_id | bigint | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| anonymous_id | nvarchar(100) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| session_id | nvarchar(100) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| keyword | nvarchar(255) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| result_count | int | NO | ((0)) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| clicked_product_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| filters_json | nvarchar(MAX) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| created_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.user_sessions

- Row count tại thời điểm khảo sát: **91**
- Phân loại: **Nhóm C/D — AI tư vấn khách hàng không truy cập**
- Khóa: FOREIGN KEY user_id → users.id; PRIMARY KEY session_id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| session_id | nvarchar(100) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| user_id | int | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| anonymous_id | nvarchar(100) | NO |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| started_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| last_activity_at | datetime2 | NO | (sysutcdatetime()) | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| ended_at | datetime2 | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| landing_page | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| referrer | nvarchar(500) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| device_type | nvarchar(30) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| browser | nvarchar(50) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| operating_system | nvarchar(50) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| traffic_source | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| utm_source | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| utm_medium | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |
| utm_campaign | nvarchar(100) | YES |  | D/C: chỉ AI Service nội bộ hoặc Admin có quyền; AI khách hàng không truy cập |

### dbo.users

- Row count tại thời điểm khảo sát: **42**
- Phân loại: **Nhóm B — chỉ dữ liệu của khách đã xác thực**
- Khóa: FOREIGN KEY role_id → roles.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| full_name | nvarchar(100) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| email | nvarchar(150) | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| password_hash | nvarchar(255) | NO |  | C/DENY: không đưa cho AI khách hàng |
| phone | nvarchar(20) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| address | nvarchar(MAX) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| role_id | int | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| vip_tier | nvarchar(30) | YES | (N'SILVER VIP') | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| vip_points | int | YES | ((0)) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| total_spent | decimal | YES | ((0)) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| created_at | datetime2 | YES | (getdate()) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| vip_tier_floor | nvarchar(30) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| is_active | bit | NO | ((1)) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| locked_reason | nvarchar(500) | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| locked_at | datetime2 | YES |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |

### dbo.wishlists

- Row count tại thời điểm khảo sát: **10**
- Phân loại: **Nhóm B — chỉ dữ liệu của khách đã xác thực**
- Khóa: FOREIGN KEY product_id → products.id; FOREIGN KEY user_id → users.id; PRIMARY KEY id

| Cột thực tế | Kiểu | Nullable | Default | Quyền AI |
|---|---|---|---|---|
| id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| user_id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| product_id | int | NO |  | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |
| created_at | datetime2 | YES | (getdate()) | B: chỉ khi xác thực; giới hạn đúng bản ghi của tài khoản hiện tại |

## Kết luận

- Các bảng sản phẩm và danh mục có thể mở qua tool public đã định nghĩa.
- Các bảng khách hàng/đơn hàng chỉ mở theo owner từ JWT.
- Bảng payment, SePay, role, inventory vận hành, behavior/ML và secret luôn bị từ chối ở AI khách hàng.
- Schema là nguồn kiểm chứng; tài liệu này không cấp thêm quyền truy cập.

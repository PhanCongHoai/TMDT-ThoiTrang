-- ===================================================================
-- Äá»’ ÃN Tá»T NGHIá»†P: AURALIÃˆ HAUTE COUTURE - E-COMMERCE PLATFORM
-- T-SQL SCRIPT CHO MICROSOFT SQL SERVER 2016 / 2019 / 2022
-- Bao gá»“m: Táº¡o Database, 18 Báº£ng, RÃ ng buá»™c KhÃ³a Ngoáº¡i vÃ  Dá»¯ liá»‡u máº«u
-- ===================================================================

-- 1. Táº O CÆ  Sá»ž Dá»® LIá»†U
IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'AURALIE_FashionDB_LegacySample')
BEGIN
    CREATE DATABASE [AURALIE_FashionDB_LegacySample] COLLATE Vietnamese_CI_AS;
    PRINT N'>>> ÄÃ£ táº¡o thÃ nh cÃ´ng cÆ¡ sá»Ÿ dá»¯ liá»‡u [AURALIE_FashionDB_LegacySample]!';
END
ELSE
BEGIN
    PRINT N'>>> CÆ¡ sá»Ÿ dá»¯ liá»‡u [AURALIE_FashionDB_LegacySample] Ä‘Ã£ tá»“n táº¡i, tiáº¿n hÃ nh sá»­ dá»¥ng database.';
END
GO

USE [AURALIE_FashionDB_LegacySample];
GO

-- ===================================================================
-- 2. Dá»ŒN Dáº¸P Báº¢NG CÅ¨ (Náº¾U CÃ“) Äá»‚ TÃI Táº O Má»šI CHUáº¨N XÃC
-- ===================================================================
IF OBJECT_ID(N'membership_history', N'U') IS NOT NULL DROP TABLE membership_history;
IF OBJECT_ID(N'inventory_unit_events', N'U') IS NOT NULL DROP TABLE inventory_unit_events;
IF OBJECT_ID(N'inventory_unit_allocations', N'U') IS NOT NULL DROP TABLE inventory_unit_allocations;
IF OBJECT_ID(N'inventory_units', N'U') IS NOT NULL DROP TABLE inventory_units;
IF OBJECT_ID(N'inventory_movements', N'U') IS NOT NULL DROP TABLE inventory_movements;
IF OBJECT_ID(N'refund_records', N'U') IS NOT NULL DROP TABLE refund_records;
IF OBJECT_ID(N'sepay_unmatched_transactions', N'U') IS NOT NULL DROP TABLE sepay_unmatched_transactions;
IF OBJECT_ID(N'order_status_history', N'U') IS NOT NULL DROP TABLE order_status_history;
IF OBJECT_ID(N'sepay_checkout_transfers', N'U') IS NOT NULL DROP TABLE sepay_checkout_transfers;
IF OBJECT_ID(N'sepay_checkout_sessions', N'U') IS NOT NULL DROP TABLE sepay_checkout_sessions;
IF OBJECT_ID(N'payment_transactions', N'U') IS NOT NULL DROP TABLE payment_transactions;
IF OBJECT_ID(N'review_likes', N'U') IS NOT NULL DROP TABLE review_likes;
IF OBJECT_ID(N'inventory_imports', N'U') IS NOT NULL DROP TABLE inventory_imports;
IF OBJECT_ID(N'abandoned_carts', N'U') IS NOT NULL DROP TABLE abandoned_carts;
IF OBJECT_ID(N'ai_image_embeddings', N'U') IS NOT NULL DROP TABLE ai_image_embeddings;
IF OBJECT_ID(N'ai_chat_messages', N'U') IS NOT NULL DROP TABLE ai_chat_messages;
IF OBJECT_ID(N'ai_chat_sessions', N'U') IS NOT NULL DROP TABLE ai_chat_sessions;
IF OBJECT_ID(N'blogs', N'U') IS NOT NULL DROP TABLE blogs;
IF OBJECT_ID(N'wishlists', N'U') IS NOT NULL DROP TABLE wishlists;
IF OBJECT_ID(N'product_reviews', N'U') IS NOT NULL DROP TABLE product_reviews;
IF OBJECT_ID(N'coupons', N'U') IS NOT NULL DROP TABLE coupons;
IF OBJECT_ID(N'order_items', N'U') IS NOT NULL DROP TABLE order_items;
IF OBJECT_ID(N'orders', N'U') IS NOT NULL DROP TABLE orders;
IF OBJECT_ID(N'product_images', N'U') IS NOT NULL DROP TABLE product_images;
IF OBJECT_ID(N'product_variants', N'U') IS NOT NULL DROP TABLE product_variants;
IF OBJECT_ID(N'products', N'U') IS NOT NULL DROP TABLE products;
IF OBJECT_ID(N'categories', N'U') IS NOT NULL DROP TABLE categories;
IF OBJECT_ID(N'users', N'U') IS NOT NULL DROP TABLE users;
IF OBJECT_ID(N'roles', N'U') IS NOT NULL DROP TABLE roles;
GO

PRINT N'>>> Báº¯t Ä‘áº§u táº¡o 18 báº£ng theo kiáº¿n trÃºc CSDL AURALIÃˆ...';
GO

-- 1. Báº£ng PhÃ¢n Quyá»n (Roles)
CREATE TABLE roles (
    id INT IDENTITY(1,1) PRIMARY KEY,
    role_name NVARCHAR(50) NOT NULL UNIQUE
);

-- 2. Báº£ng NgÆ°á»i DÃ¹ng & Há»™i ViÃªn VIP (Users)
CREATE TABLE users (
    id INT IDENTITY(1,1) PRIMARY KEY,
    full_name NVARCHAR(100) NOT NULL,
    email NVARCHAR(150) NOT NULL UNIQUE,
    password_hash NVARCHAR(255) NOT NULL,
    phone NVARCHAR(20),
    address NVARCHAR(MAX),
    role_id INT NULL,
    vip_tier NVARCHAR(30) DEFAULT N'SILVER VIP', -- SILVER VIP, GOLD VIP, PLATINUM VIP
    vip_points INT DEFAULT 0,
    total_spent DECIMAL(18, 2) DEFAULT 0,
    is_active BIT NOT NULL DEFAULT 1,
    locked_reason NVARCHAR(500) NULL,
    locked_at DATETIME2 NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT FK_Users_Roles FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL
);

-- 3. Báº£ng Danh Má»¥c Sáº£n Pháº©m (Categories)
CREATE TABLE categories (
    id INT IDENTITY(1,1) PRIMARY KEY,
    name NVARCHAR(100) NOT NULL,
    slug NVARCHAR(100) NOT NULL UNIQUE,
    description NVARCHAR(MAX),
    is_active BIT NOT NULL DEFAULT 1
);

-- 4. Báº£ng Sáº£n Pháº©m Haute Couture (Products)
CREATE TABLE products (
    id INT IDENTITY(1,1) PRIMARY KEY,
    name NVARCHAR(200) NOT NULL,
    slug NVARCHAR(200) NOT NULL UNIQUE,
    description NVARCHAR(MAX),
    cost_price DECIMAL(18, 2) NULL,
    category_id INT NULL,
    tag NVARCHAR(50) DEFAULT N'NEW ARRIVAL', -- NEW ARRIVAL, BESTSELLER, LIMITED, EXCLUSIVE
    material NVARCHAR(150) DEFAULT N'100% Cashmere Lá»¥a Ã',
    fit NVARCHAR(100) DEFAULT N'European Tailored Fit',
    lining NVARCHAR(150) DEFAULT N'Lá»¥a Cupro ThÆ°á»£ng Háº¡ng',
    hardware NVARCHAR(150) DEFAULT N'Khuy Sá»«ng / KhÃ³a Máº¡ VÃ ng 18K',
    origin NVARCHAR(150) DEFAULT N'Atelier AURALIÃˆ',
    is_active BIT DEFAULT 1,
    created_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT FK_Products_Categories FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

-- 5. Báº£ng Biáº¿n Thá»ƒ Sáº£n Pháº©m (Product Variants: Size, Color, Stock, SKU)
CREATE TABLE product_variants (
    id INT IDENTITY(1,1) PRIMARY KEY,
    product_id INT NOT NULL,
    size NVARCHAR(20) NOT NULL,
    color NVARCHAR(100) NOT NULL,
    stock_quantity INT DEFAULT 0,
    variant_price DECIMAL(18, 2) NULL,
    cost_price DECIMAL(18, 2) NULL,
    sku NVARCHAR(50) UNIQUE,
    CONSTRAINT FK_Variants_Products FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 6. Báº£ng HÃ¬nh áº¢nh Sáº£n Pháº©m (Product Images Gallery)
CREATE TABLE product_images (
    id INT IDENTITY(1,1) PRIMARY KEY,
    product_id INT NOT NULL,
    image_url NVARCHAR(MAX) NOT NULL,
    is_thumbnail BIT DEFAULT 0,
    CONSTRAINT FK_Images_Products FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 7. Báº£ng ÄÆ¡n HÃ ng (Orders)
CREATE TABLE orders (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NULL,
    order_code NVARCHAR(50) NOT NULL UNIQUE,
    total_amount DECIMAL(18, 2) NOT NULL,
    discount_amount DECIMAL(18, 2) DEFAULT 0,
    shipping_fee DECIMAL(18, 2) DEFAULT 0,
    shipping_address NVARCHAR(MAX) NOT NULL,
    phone_number NVARCHAR(20) NOT NULL,
    payment_method NVARCHAR(30) DEFAULT N'COD', -- COD, SEPAY_QR
    payment_status NVARCHAR(30) DEFAULT N'UNPAID', -- UNPAID, PAID, REFUNDED
    tracking_code NVARCHAR(50),
    status NVARCHAR(30) DEFAULT N'PENDING', -- PENDING, PROCESSING, SHIPPED, COMPLETED, CANCELLED
    paid_at DATETIME2 NULL,
    completed_at DATETIME2 NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT FK_Orders_Users FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 8. Báº£ng Chi Tiáº¿t ÄÆ¡n HÃ ng (Order Items)
CREATE TABLE order_items (
    id INT IDENTITY(1,1) PRIMARY KEY,
    order_id INT NOT NULL,
    variant_id INT NULL,
    quantity INT NOT NULL,
    price DECIMAL(18, 2) NOT NULL,
    unit_cost DECIMAL(18, 2) NULL,
    CONSTRAINT FK_OrderItems_Orders FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    CONSTRAINT FK_OrderItems_Variants FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE SET NULL
);

-- 9. Báº£ng MÃ£ Giáº£m GiÃ¡ Äáº·c Quyá»n (Coupons / Vouchers)
CREATE TABLE coupons (
    id INT IDENTITY(1,1) PRIMARY KEY,
    code NVARCHAR(50) NOT NULL UNIQUE,
    discount_type NVARCHAR(20) NOT NULL DEFAULT N'PERCENT', -- PERCENT, FIXED
    discount_value DECIMAL(18, 2) NOT NULL,
    min_order_amount DECIMAL(18, 2) DEFAULT 0,
    max_discount_amount DECIMAL(18, 2),
    usage_limit INT DEFAULT 100,
    used_count INT DEFAULT 0,
    expiry_date DATETIME2,
    is_active BIT DEFAULT 1
);

-- 10. Báº£ng ÄÃ¡nh GiÃ¡ & Pháº£n Há»“i KhÃ¡ch HÃ ng (Product Reviews)
CREATE TABLE product_reviews (
    id INT IDENTITY(1,1) PRIMARY KEY,
    product_id INT NOT NULL,
    user_id INT NULL,
    user_name NVARCHAR(100) NOT NULL,
    user_email NVARCHAR(150),
    rating INT CHECK (rating >= 1 AND rating <= 5),
    comment NVARCHAR(MAX) NOT NULL,
    variant_info NVARCHAR(100),
    image_url NVARCHAR(MAX),
    admin_reply NVARCHAR(MAX),
    is_verified_buyer BIT DEFAULT 1,
    helpful_count INT DEFAULT 0,
    created_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT FK_Reviews_Products FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    CONSTRAINT FK_ProductReviews_Users FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 10b. Má»—i tÃ i khoáº£n chá»‰ Ä‘Æ°á»£c Ä‘Ã¡nh dáº¥u má»™t Ä‘Ã¡nh giÃ¡ lÃ  há»¯u Ã­ch má»™t láº§n
CREATE TABLE review_likes (
    review_id INT NOT NULL,
    user_id INT NOT NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_ReviewLikes PRIMARY KEY (review_id, user_id),
    CONSTRAINT FK_ReviewLikes_Reviews FOREIGN KEY (review_id) REFERENCES product_reviews(id) ON DELETE CASCADE,
    CONSTRAINT FK_ReviewLikes_Users FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 11. Báº£ng Danh SÃ¡ch YÃªu ThÃ­ch (Wishlists)
CREATE TABLE wishlists (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL,
    product_id INT NOT NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT UQ_Wishlists UNIQUE(user_id, product_id),
    CONSTRAINT FK_Wishlists_Users FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT FK_Wishlists_Products FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 12. Báº£ng Táº¡p ChÃ­ Thá»i Trang (Blogs / Articles)
CREATE TABLE blogs (
    id INT IDENTITY(1,1) PRIMARY KEY,
    title NVARCHAR(255) NOT NULL,
    slug NVARCHAR(255) NOT NULL UNIQUE,
    category NVARCHAR(100) NOT NULL, -- XU HÆ¯á»šNG, HAUTE COUTURE, PHá»I Äá»’
    summary NVARCHAR(MAX),
    content NVARCHAR(MAX) NOT NULL,
    cover_image NVARCHAR(MAX),
    author_name NVARCHAR(100) DEFAULT N'AURALIÃˆ Editorial Team',
    published_at DATETIME2 DEFAULT GETDATE()
);

-- 13. Báº£ng PhiÃªn TrÃ² Chuyá»‡n Trá»£ LÃ½ AI (AI Chat Sessions)
CREATE TABLE ai_chat_sessions (
    id INT IDENTITY(1,1) PRIMARY KEY,
    session_code NVARCHAR(64) NOT NULL UNIQUE,
    user_id INT NULL,
    channel NVARCHAR(30) DEFAULT N'WEB_WIDGET', -- WEB_WIDGET, MOBILE_APP, ZALO_OA
    status NVARCHAR(30) DEFAULT N'ACTIVE', -- ACTIVE, CLOSED, ESCALATED_TO_HUMAN
    created_at DATETIME2 DEFAULT GETDATE(),
    updated_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT FK_ChatSessions_Users FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 14. Báº£ng Nháº­t KÃ½ Tin Nháº¯n Trá»£ LÃ½ AI (AI Chat Messages)
CREATE TABLE ai_chat_messages (
    id INT IDENTITY(1,1) PRIMARY KEY,
    session_id INT NOT NULL,
    sender_type NVARCHAR(20) NOT NULL, -- USER, AI_BOT, HUMAN_AGENT
    message_text NVARCHAR(MAX),
    attachment_type NVARCHAR(30) DEFAULT N'NONE', -- NONE, PHOTO_STYLING, VOICE_AUDIO
    attachment_url NVARCHAR(MAX),
    intent_detected NVARCHAR(50), -- RECOMMEND_OUTFIT, SIZE_GUIDE, COUPON_REQUEST, ORDER_TRACKING
    metadata_json NVARCHAR(MAX),
    feedback_status NVARCHAR(20) NULL, -- HELPFUL, NOT_HELPFUL
    feedback_note NVARCHAR(500) NULL,
    feedback_at DATETIME2 NULL,
    created_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT FK_ChatMessages_Sessions FOREIGN KEY (session_id) REFERENCES ai_chat_sessions(id) ON DELETE CASCADE
);

-- 15. Báº£ng Vector Äáº·c TrÆ°ng AI TÃ¬m Kiáº¿m HÃ¬nh áº¢nh (AI Computer Vision Embeddings)
CREATE TABLE ai_image_embeddings (
    id INT IDENTITY(1,1) PRIMARY KEY,
    product_id INT NOT NULL,
    image_url NVARCHAR(MAX) NOT NULL,
    feature_vector_json NVARCHAR(MAX) NOT NULL, -- Chuá»—i JSON lÆ°u 512 chiá»u feature vector
    detected_category NVARCHAR(100),
    confidence_score DECIMAL(5, 2) DEFAULT 98.50,
    indexed_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT FK_ImageEmbeddings_Products FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 16. Báº£ng Phá»¥c Há»“i Giá» HÃ ng Bá» QuÃªn & Tiáº¿p Thá»‹ Láº¡i (Abandoned Carts Recovery)
CREATE TABLE abandoned_carts (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NULL,
    user_email NVARCHAR(150) NOT NULL,
    cart_data_json NVARCHAR(MAX) NOT NULL, -- Dá»¯ liá»‡u JSON cÃ¡c sáº£n pháº©m trong giá»
    abandoned_at DATETIME2 DEFAULT GETDATE(),
    reminder_sent_count INT DEFAULT 0,
    last_notified_at DATETIME2,
    coupon_code_offered NVARCHAR(50) DEFAULT N'AURALIE2026',
    status NVARCHAR(30) DEFAULT N'PENDING', -- PENDING, NOTIFIED, RECOVERED, EXPIRED
    CONSTRAINT FK_AbandonedCarts_Users FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 17. Báº£ng Quáº£n LÃ½ Nháº­p Kho HÃ ng Loáº¡t (Inventory Batch Import Logs)
CREATE TABLE inventory_imports (
    id INT IDENTITY(1,1) PRIMARY KEY,
    batch_code NVARCHAR(50) NOT NULL UNIQUE,
    supplier_name NVARCHAR(150) NOT NULL,
    total_quantity INT NOT NULL,
    total_cost DECIMAL(18, 2) NOT NULL,
    imported_by NVARCHAR(100) DEFAULT N'Admin System',
    notes NVARCHAR(MAX),
    created_at DATETIME2 DEFAULT GETDATE()
);

-- 18. Báº£ng Lá»‹ch Sá»­ Giao Dá»‹ch Thanh ToÃ¡n (Payment Transactions - SePay QR, COD)
CREATE TABLE payment_transactions (
    id INT IDENTITY(1,1) PRIMARY KEY,
    transaction_code NVARCHAR(64) NOT NULL UNIQUE,
    order_id INT NOT NULL,
    payment_method NVARCHAR(30) NOT NULL, -- SEPAY_QR, COD
    amount DECIMAL(18, 2) NOT NULL,
    gateway_response_code NVARCHAR(20) DEFAULT N'00',
    status NVARCHAR(30) DEFAULT N'SUCCESS', -- SUCCESS, FAILED, PENDING, REFUNDED
    paid_at DATETIME2 DEFAULT GETDATE(),
    CONSTRAINT FK_PaymentTransactions_Orders FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

-- 19. Báº£ng Lá»‹ch Sá»­ Tráº¡ng ThÃ¡i ÄÆ¡n HÃ ng
CREATE TABLE order_status_history (
    id INT IDENTITY(1,1) PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    from_status NVARCHAR(30) NULL,
    to_status NVARCHAR(30) NOT NULL,
    changed_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    note NVARCHAR(500) NULL,
    changed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

-- 20. Báº£ng Giao Dá»‹ch SePay ChÆ°a Khá»›p
CREATE TABLE sepay_unmatched_transactions (
    id INT IDENTITY(1,1) PRIMARY KEY,
    transaction_code NVARCHAR(64) NOT NULL UNIQUE,
    gateway NVARCHAR(64) NULL,
    transfer_type NVARCHAR(20) NOT NULL DEFAULT N'in',
    amount DECIMAL(18, 2) NOT NULL,
    content NVARCHAR(MAX) NULL,
    matched_status NVARCHAR(30) NOT NULL DEFAULT N'UNMATCHED',
    matched_order_code NVARCHAR(50) NULL,
    matched_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    matched_at DATETIME2 NULL,
    raw_payload NVARCHAR(MAX) NULL,
    received_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

-- 21. Báº£ng Nháº­t KÃ½ HoÃ n Tiá»n
CREATE TABLE refund_records (
    id INT IDENTITY(1,1) PRIMARY KEY,
    refund_code NVARCHAR(64) NOT NULL UNIQUE,
    order_id INT NOT NULL REFERENCES orders(id),
    order_item_id INT NULL REFERENCES order_items(id),
    payment_transaction_id INT NULL REFERENCES payment_transactions(id),
    amount DECIMAL(18, 2) NOT NULL,
    reason NVARCHAR(500) NOT NULL,
    status NVARCHAR(30) NOT NULL DEFAULT N'CONFIRMED',
    processed_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    processed_by_name NVARCHAR(100) NULL,
    refunded_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

-- 22. Báº£ng Sá»• Biáº¿n Äá»™ng Tá»“n Kho
CREATE TABLE inventory_movements (
    id INT IDENTITY(1,1) PRIMARY KEY,
    variant_id INT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    product_id INT NOT NULL,
    movement_type NVARCHAR(30) NOT NULL,
    quantity_delta INT NOT NULL,
    stock_before INT NULL,
    stock_after INT NULL,
    source_type NVARCHAR(50) NOT NULL,
    source_ref NVARCHAR(100) NULL,
    note NVARCHAR(500) NULL,
    actor_id INT NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

-- 23. Báº£ng Lá»‹ch Sá»­ Thay Äá»•i Háº¡ng ThÃ nh ViÃªn
CREATE TABLE membership_history (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    from_tier NVARCHAR(30) NULL,
    to_tier NVARCHAR(30) NOT NULL,
    reason NVARCHAR(500) NULL,
    updated_by INT NULL,
    updated_by_name NVARCHAR(100) NULL,
    changed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

PRINT N'>>> ÄÃ£ khá»Ÿi táº¡o hoÃ n táº¥t 18 báº£ng CSDL!';
GO

-- ===================================================================
-- 3. Náº P Dá»® LIá»†U MáºªU (SEED DATA CHUáº¨N Äá»’ ÃN Tá»T NGHIá»†P)
-- ===================================================================
PRINT N'>>> Báº¯t Ä‘áº§u náº¡p dá»¯ liá»‡u máº«u vÃ o SQL Server...';
GO

-- 1. Roles
SET IDENTITY_INSERT roles ON;
INSERT INTO roles (id, role_name) VALUES 
(1, N'ADMIN'),
(2, N'CUSTOMER');
SET IDENTITY_INSERT roles OFF;
GO

-- 2. Users (VIP Loyalty & Admin)
SET IDENTITY_INSERT users ON;
INSERT INTO users (id, full_name, email, password_hash, phone, address, role_id, vip_tier, vip_points, total_spent) VALUES
(1, N'Quáº£n Trá»‹ ViÃªn Executive', N'admin@auralie.fashion', N'$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', N'0909000111', N'Atelier AURALIÃˆ, 15 Äá»“ng Khá»Ÿi, Q.1, TP.HCM', 1, N'PLATINUM VIP', 9999, 500000000.00),
(2, N'Nguyá»…n Thanh VÃ¢n', N'thanhvan.nguyen@gmail.com', N'$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', N'0908888999', N'CÄƒn há»™ 45.02, ThÃ¡p Landmark 81, Q.BÃ¬nh Tháº¡nh, TP.HCM', 2, N'PLATINUM VIP', 2450, 125000000.00),
(3, N'Pháº¡m HoÃ ng My', N'hoangmy.pham@hotmail.com', N'$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', N'0912345678', N'Villa Golden River Aqua 1, Q.1, TP.HCM', 2, N'GOLD VIP', 1350, 68500000.00),
(4, N'Tráº§n ÄÃ¬nh Trá»ng', N'trong.tran@outlook.com', N'$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', N'0933112233', N'Khu ÄÃ´ Thá»‹ Sala, TP.Thá»§ Äá»©c, TP.HCM', 2, N'SILVER VIP', 450, 24000000.00),
(5, N'LÃª Báº£o Long', N'long.le@gmail.com', N'$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', N'0977665544', N'Khu Biá»‡t Thá»± Tháº£o Äiá»n, Q.2, TP.HCM', 2, N'SILVER VIP', 250, 12500000.00);
SET IDENTITY_INSERT users OFF;
GO

-- 3. Categories (5 Danh má»¥c thá»i trang xa xá»‰)
SET IDENTITY_INSERT categories ON;
INSERT INTO categories (id, name, slug, description) VALUES
(1, N'Ão Vest & Blazer', N'vest-blazer', N'Bá»™ sÆ°u táº­p Ã¡o vest vÃ  blazer tailored may Ä‘o chuáº©n ChÃ¢u Ã‚u cho phong cÃ¡ch thÆ°á»£ng lÆ°u'),
(2, N'VÃ¡y & Äáº§m Dáº¡ Há»™i', N'vay-dam', N'Äáº§m lá»¥a tÆ¡ táº±m, Ä‘áº§m dáº¡ há»™i sang trá»ng kiÃªu sa Ä‘Ã­nh Ä‘Ã¡ quÃ½ thá»§ cÃ´ng'),
(3, N'Ão KhoÃ¡c Thu ÄÃ´ng', N'ao-khoac', N'Ão khoÃ¡c dáº¡ mÄƒng-tÃ´, Ã¡o choÃ ng len Cashmere áº¥m Ã¡p vÃ  Ä‘áº³ng cáº¥p'),
(4, N'TÃºi XÃ¡ch Da Cao Cáº¥p', N'tui-xach', N'TÃºi xÃ¡ch da bÃ² thuá»™c Ã, da Ä‘Ã  Ä‘iá»ƒu vÃ  vÃ­ cáº§m tay khÃ¢u tay tinh xáº£o'),
(5, N'GiÃ y & Phá»¥ Kiá»‡n', N'giay-phu-kien', N'Boots da bÃ², Loafers da bÃª cao cáº¥p vÃ  phá»¥ kiá»‡n trang sá»©c máº¡ vÃ ng 18K');
SET IDENTITY_INSERT categories OFF;
GO

-- 4. Products (20 Sáº£n pháº©m cho 5 danh má»¥c)
SET IDENTITY_INSERT products ON;
INSERT INTO products (id, name, slug, description, category_id, tag, material, fit, lining, hardware, origin) VALUES
-- Danh má»¥c 1: Ão Vest & Blazer
(1, N'Bá»™ Vest May Äo Hai HÃ ng Khuy Cá»• Äiá»ƒn', N'double-breasted-tailored-suit', N'Ão Vest may Ä‘o Ä‘á»™c báº£n tá»« len Cashmere nháº­p kháº©u Ã. Thiáº¿t káº¿ Double-Breasted quyá»n lá»±c chuáº©n phom ChÃ¢u Ã‚u.', 1, N'NEW ARRIVAL', N'100% Cashmere Lá»¥a Ã', N'European Tailored Fit', N'Lá»¥a Cupro ThÆ°á»£ng Háº¡ng', N'Khuy Sá»«ng / KhÃ³a Máº¡ VÃ ng 18K', N'Atelier AURALIÃˆ Äá»“ng Khá»Ÿi'),
(2, N'Bá»™ Blazer Äen Phá»‘i Boots Cá»• Cao', N'black-blazer-high-boots-set', N'Bá»™ Blazer Ä‘en huyá»n bÃ­ phá»‘i cÃ¹ng boots cá»• cao hiá»‡n Ä‘áº¡i. Äiá»ƒm nháº¥n chiáº¿t eo thon gá»n vÃ  Ä‘Æ°á»ng cáº¯t thá»§ cÃ´ng.', 1, N'BESTSELLER', N'Len Cá»«u Merinos & Silk', N'Slim Structured Cut', N'Lá»¥a TÆ¡ Táº±m Báº£o Lá»™c', N'Khuy Kim Loáº¡i Máº¡ VÃ ng', N'Atelier AURALIÃˆ'),
(3, N'Ão Tuxedo Nhung Cashmere HoÃ ng Gia', N'royal-cashmere-velvet-tuxedo', N'Tuxedo nhung cao cáº¥p phá»‘i ve Ã¡o lá»¥a satin bÃ³ng. Trang phá»¥c hoÃ n háº£o cho cÃ¡c Ä‘Ãªm dáº¡ tiá»‡c Black Tie.', 1, N'EXCLUSIVE', N'Nhung Velvet Cashmere', N'Tailored Black Tie Fit', N'Lá»¥a Satin Cao Cáº¥p', N'Khuy Bá»c Lá»¥a Thá»§ CÃ´ng', N'Atelier AURALIÃˆ'),
(4, N'Ão Blazer Len Cá»«u Ã May Äo Thá»§ CÃ´ng', N'italian-wool-tailored-blazer', N'Blazer may thá»§ cÃ´ng tá»« len cá»«u Ã cao cáº¥p. Phom dÃ¡ng quyá»n lá»±c dÃ nh riÃªng cho quÃ½ Ã´ng vÃ  quÃ½ cÃ´ cÃ´ng sá»Ÿ thÆ°á»£ng lÆ°u.', 1, N'NEW ARRIVAL', N'100% Italian Virgin Wool', N'Regular Tailored Fit', N'Lá»¥a Cupro MÃ¡t Má»‹n', N'Khuy Gá»— Mun Kháº¯c Logo', N'Atelier AURALIÃˆ'),

-- Danh má»¥c 2: VÃ¡y & Äáº§m Dáº¡ Há»™i
(5, N'Äáº§m Lá»¥a TÆ¡ Táº±m DÃ¡ng Trench Tá»‘i Giáº£n', N'minimalist-silk-trench-dress', N'Äáº§m dáº¡ há»™i phong cÃ¡ch Trench Dress may tá»« lá»¥a tÆ¡ táº±m nguyÃªn cháº¥t vá»›i gam mÃ u thanh lá»‹ch tÃ´n vinh tháº§n thÃ¡i kiÃªu sa.', 2, N'BESTSELLER', N'100% Lá»¥a TÆ¡ Táº±m Tá»± NhiÃªn', N'Slim Evening Gown Cut', N'Chiffon Silk ThoÃ¡ng MÃ¡t', N'Äai LÆ°ng Máº¡ VÃ ng 18K', N'Atelier AURALIÃˆ Haute Couture'),
(6, N'Äáº§m Dáº¡ Há»™i Nhung Ngá»c Lá»¥c Báº£o Auralia', N'auralia-emerald-velvet-gown', N'Äáº§m dáº¡ há»™i cháº¥t liá»‡u nhung ngá»c lá»¥c báº£o quÃ½ phÃ¡i. ÄÆ°á»ng xáº» tÃ  quyáº¿n rÅ© Ä‘Ã­nh káº¿t Ä‘Ã¡ Swarovsky thá»§ cÃ´ng.', 2, N'LIMITED', N'Nhung Lá»¥a PhÃ¡p ThÆ°á»£ng Háº¡ng', N'Fitted Mermaid Silhouette', N'Lá»¥a Habotai SiÃªu Má»m', N'ÄÃ¡ Swarovsky Ão', N'Atelier AURALIÃˆ'),
(7, N'Äáº§m Dáº¡ Há»™i Lá»¥a Satin Xanh ÄÃªm', N'midnight-satin-evening-gown', N'Äáº§m satin xanh Ä‘Ãªm dáº¡ tiá»‡c Haute Couture vá»›i thiáº¿t káº¿ tÃ  vÃ¡y lá»™ng láº«y vÃ  chi tiáº¿t há»Ÿ lÆ°ng thanh thoÃ¡t.', 2, N'EXCLUSIVE', N'Satin Duchesse Nháº­p Kháº©u', N'Floor-Length Evening Cut', N'Lá»¥a LÃ³t TÆ¡ Táº±m', N'DÃ¢y KhÃ³a Giá»t NÆ°á»›c VÃ ng', N'Atelier AURALIÃˆ'),
(8, N'Äáº§m Cocktail Lá»¥a Voan Dáº­p Ly', N'chiffon-silk-cocktail-dress', N'Äáº§m cocktail lá»¥a Chiffon dáº­p ly má»m máº¡i, uyá»ƒn chuyá»ƒn theo tá»«ng bÆ°á»›c chÃ¢n trong cÃ¡c buá»•i tiá»‡c gala nháº¹ nhÃ ng.', 2, N'NEW ARRIVAL', N'100% Chiffon Silk Lá»¥a', N'A-Line Pleated Silhouette', N'Lá»›p LÃ³t Lá»¥a Dá»‡t Tay', N'KhÃ³a KÃ©o áº¨n Tinh Táº¿', N'Atelier AURALIÃˆ'),

-- Danh má»¥c 3: Ão KhoÃ¡c Thu ÄÃ´ng
(9, N'Ão Len Cashmere DÃ¡ng Rá»™ng Cao Cáº¥p', N'oversized-cashmere-wool-sweater', N'Ão len dÃ¡ng rá»™ng dá»‡t tá»« 100% sá»£i Cashmere nguyÃªn cháº¥t siÃªu nháº¹, giá»¯ áº¥m vÆ°á»£t trá»™i trong mÃ¹a Ä‘Ã´ng láº¡nh giÃ¡.', 3, N'NEW ARRIVAL', N'100% Cashmere Sá»£i ÄÃ´i', N'Relaxed Oversized Fit', N'KhÃ´ng Lá»›p LÃ³t (Dá»‡t Liá»n)', N'NhÃ£n Da BÃ² Dáº­p ChÃ¬m', N'Atelier AURALIÃˆ Winter Craft'),
(10, N'Ão KhoÃ¡c Dáº¡ Ngáº¯n May Äo Xanh ÄÃªm', N'midnight-navy-tailored-jacket', N'Ão khoÃ¡c dáº¡ ngáº¯n tÃ´ng mÃ u Navy hoÃ ng gia chá»‘ng nhÄƒn vÃ  chá»‘ng giÃ³ tuyá»‡t Ä‘á»‘i cho cÃ¡c chuyáº¿n cÃ´ng du quá»‘c táº¿.', 3, N'BESTSELLER', N'Dáº¡ LÃ´ng Cá»«u DÃ y Dáº·n', N'Modern Cropped Tailored', N'Lá»¥a Cupro ThÃªu Chá»¯ KÃ½', N'Khuy Báº¥m Máº¡ VÃ ng', N'Atelier AURALIÃˆ'),
(11, N'Ão MÄƒng TÃ´ Cashmere DÃ¡ng DÃ i Alpine', N'alpine-cashmere-trench-coat', N'Ão khoÃ¡c dáº¡ MÄƒng-tÃ´ dÃ¡ng dÃ i hai hÃ ng khuy kinh Ä‘iá»ƒn, Ä‘ai tháº¯t eo da bÃ² thuá»™c tÃ´n trá»n vÃ³c dÃ¡ng thanh thoÃ¡t.', 3, N'LIMITED', N'100% Cashmere ThÆ°á»£ng Háº£i', N'Long Trench Classic Cut', N'Lá»¥a Satin Hai Máº·t', N'Äai KhÃ³a Da BÃ² & Máº¡ VÃ ng', N'Atelier AURALIÃˆ'),
(12, N'Ão KhoÃ¡c Dáº¡ LÃ´ng Cá»«u Hai Máº·t DÃ¡ng DÃ i', N'double-faced-wool-long-coat', N'Ão khoÃ¡c dáº¡ hai máº·t khÃ¢u tay khÃ´ng Ä‘Æ°á»ng may lá»™, tÃ´n vinh ká»¹ thuáº­t thá»§ cÃ´ng báº­c tháº§y cá»§a thá»£ may ChÃ¢u Ã‚u.', 3, N'EXCLUSIVE', N'Len LÃ´ng Cá»«u Hai Máº·t', N'Straight Flowing Fit', N'KhÃ¢u Tay Liá»n Váº£i', N'Äai Buá»™c Len Äá»“ng Cháº¥t', N'Atelier AURALIÃˆ'),

-- Danh má»¥c 4: TÃºi XÃ¡ch Da Cao Cáº¥p
(13, N'TÃºi XÃ¡ch Da BÃ² Thuá»™c NÃ¢u Di Sáº£n', N'heritage-tan-leather-handbag', N'TÃºi xÃ¡ch da thuá»™c tháº£o má»™c mÃ u nÃ¢u di sáº£n. KhÃ³a xoay kim loáº¡i máº¡ vÃ ng 18K khÃ¢u tay chá»‰ sÃ¡p tiÃªu chuáº©n Atelier Ã.', 4, N'BESTSELLER', N'Da BÃ² Thuá»™c Tháº£o Má»™c Nappa', N'Structured Luxury Handbag', N'Da Cá»«u SiÃªu Má»‹n', N'KhÃ³a Máº¡ VÃ ng 18K Chá»‘ng Tráº§y', N'Cháº¿ TÃ¡c Thá»§ CÃ´ng TiÃªu Chuáº©n Ã'),
(14, N'TÃºi Tote Da ÄÃ  Äiá»ƒu Há»a Tiáº¿t Monogram', N'monogram-ostrich-leather-tote', N'TÃºi Tote da Ä‘Ã  Ä‘iá»ƒu tá»± nhiÃªn kháº¯c há»a tiáº¿t Monogram Ä‘á»™c quyá»n, ngÄƒn chá»©a rá»™ng rÃ£i bá»c da nhung Ãªm Ã¡i.', 4, N'LIMITED', N'Da ÄÃ  Äiá»ƒu Nam Phi', N'Spacious Luxury Tote', N'Váº£i Nhung Äá» RÆ°á»£u Vang', N'Äinh TÃ¡n & KhÃ³a Máº¡ VÃ ng', N'Atelier AURALIÃˆ Leathercraft'),
(15, N'TÃºi Äeo ChÃ©o Náº¯p Gáº­p Mini Auralia', N'auralia-mini-flap-crossbody-bag', N'TÃºi Ä‘eo chÃ©o náº¯p gáº­p cá»¡ nhá» thanh lá»‹ch vá»›i dÃ¢y Ä‘eo kim loáº¡i phá»‘i da má»m, lÃ½ tÆ°á»Ÿng cho dáº¡ tiá»‡c nháº¹ nhÃ ng.', 4, N'NEW ARRIVAL', N'Da BÃª Háº¡t Má»‹n Caviar', N'Compact Flap Crossbody', N'LÃ³t Da BÃ² Nappa', N'KhÃ³a Logo AURALIÃˆ Máº¡ VÃ ng', N'Atelier AURALIÃˆ'),
(16, N'VÃ­ Cáº§m Tay Dá»± Tiá»‡c VÃ¢n Da CÃ¡ Sáº¥u', N'crocodile-embossed-clutch', N'VÃ­ cáº§m tay Clutch dáº­p vÃ¢n cÃ¡ sáº¥u bÃ³ng báº©y, phom dÃ¡ng cá»©ng cÃ¡p giá»¯ trá»n phong thÃ¡i quyá»n lá»±c trÃªn tháº£m Ä‘á».', 4, N'EXCLUSIVE', N'Da BÃ² Ã Dáº­p VÃ¢n CÃ¡ Sáº¥u', N'Rigid Evening Clutch', N'Da Cá»«u Äen Tuyá»n', N'KhÃ³a Báº¥m Nam ChÃ¢m áº¨n Máº¡ VÃ ng', N'Atelier AURALIÃˆ'),

-- Danh má»¥c 5: GiÃ y & Phá»¥ Kiá»‡n
(17, N'GiÃ y Boots Da BÃ² KhÃ³a VÃ ng 18K HoÃ ng Gia', N'royale-gold-buckle-boots', N'Boots da bÃ² cao cá»• mÅ©i nhá»n kiÃªu hÃ£nh vá»›i Ä‘iá»ƒm nháº¥n khÃ³a kim loáº¡i máº¡ vÃ ng 18K vÃ  Ä‘áº¿ cao su chá»‘ng trÆ°á»£t.', 5, N'BESTSELLER', N'Da BÃ² Thuá»™c Má»m Máº¡i', N'High Ankle Slim Fit', N'LÃ³t Äá»‡m Da BÃ² ÃŠm Ãi', N'KhÃ³a Máº¡ VÃ ng 18K', N'Atelier AURALIÃˆ Shoes'),
(18, N'GiÃ y LÆ°á»i Loafer Da BÃª Ã Thá»§ CÃ´ng', N'handcrafted-calfskin-loafers', N'GiÃ y Loafer may thá»§ cÃ´ng tá»« da bÃª nguyÃªn táº¥m mÃ u Ä‘en bÃ³ng, cáº¥u trÃºc Ä‘áº¿ may Goodyear Welted bá»n bá»‰ vÄ©nh cá»­u.', 5, N'NEW ARRIVAL', N'Da BÃª Ã Nháº­p Kháº©u', N'European Classic Loafer', N'LÃ³t Da Thuá»™c Khá»­ MÃ¹i', N'Chi Tiáº¿t Kim Loáº¡i Chá»‘ng Rá»‰', N'Atelier AURALIÃˆ'),
(19, N'Nháº«n CÃ i KhÄƒn Lá»¥a Máº¡ VÃ ng 18K', N'18k-gold-plated-silk-scarf-ring', N'Nháº«n cÃ i khÄƒn lá»¥a máº¡ vÃ ng 18K Ä‘Ã­nh Ä‘Ã¡ quÃ½ tinh táº¿, mÃ³n phá»¥ kiá»‡n hoÃ n háº£o nÃ¢ng táº§m trang phá»¥c dáº¡ há»™i.', 5, N'EXCLUSIVE', N'Äá»“ng Thau Máº¡ VÃ ng 18K', N'Universal Ring Fit', N'Há»™p Gá»— Bá»c Da LÃ³t Nhung', N'ÄÃ¡ CZ NhÃ¢n Táº¡o Cáº¯t GiÃ¡c', N'Atelier AURALIÃˆ Accessories'),
(20, N'GiÃ y Cao GÃ³t MÅ©i Nhá»n Da BÃª Cá»• Äiá»ƒn', N'classic-leather-stiletto-heels', N'GiÃ y cao gÃ³t 9cm da thuá»™c bÃ³ng kiÃªu ká»³, thiáº¿t káº¿ Ä‘áº¿ giÃ y Ä‘á» táº¡o Ä‘iá»ƒm nháº¥n quyáº¿n rÅ© trong tá»«ng bÆ°á»›c sáº£i.', 5, N'BESTSELLER', N'Da BÃ³ng Patent Leather', N'9cm Stiletto Ergonomic Fit', N'Äá»‡m LÃ³t Bá»t KhÃ­ Chá»‘ng Má»i', N'GÃ³t Kim Loáº¡i Gia CÆ°á»ng', N'Atelier AURALIÃˆ'),

-- Danh má»¥c 1 bá»• sung (IDs 21-26)
(21, N'Ão Blazer Lá»¥a Satin Tráº¯ng NgÃ  Ve Nhá»n', N'ivory-satin-peak-lapel-blazer', N'Ão Blazer lá»¥a satin mÃ u ngÃ  vá»›i thiáº¿t káº¿ ve nhá»n Peak-Lapel hoÃ ng gia, mang láº¡i váº» thanh lá»‹ch vÃ  quyá»n quÃ½ tuyá»‡t Ä‘á»‘i.', 1, N'NEW ARRIVAL', N'Lá»¥a Satin Cao Cáº¥p & Cashmere', N'Structured Slim Fit', N'Lá»¥a Cupro MÃ¡t Láº¡nh', N'Khuy Ngá»c Trai Kháº¯c Thá»§ CÃ´ng', N'Atelier AURALIÃˆ Äá»“ng Khá»Ÿi'),
(22, N'Bá»™ Suit Xanh ÄÃªm Káº» Sá»c Máº£nh', N'midnight-navy-pinstripe-suit', N'Bá»™ Suit káº» sá»c Pinstripe xanh navy cá»• Ä‘iá»ƒn, may tá»« sá»£i lÃ´ng cá»«u Merino Super 150s má»m mÆ°á»£t cho quÃ½ Ã´ng thÃ nh Ä‘áº¡t.', 1, N'EXCLUSIVE', N'100% Merino Super 150s Wool', N'Savile Row Tailored Fit', N'Lá»¥a Habotai Chá»‘ng NhÄƒn', N'Khuy Sá»«ng Tá»± NhiÃªn', N'Atelier AURALIÃˆ Äá»“ng Khá»Ÿi'),
(23, N'Ão Tuxedo Dáº¡ Tiá»‡c Nhung Äá» RÆ°á»£u Vang', N'burgundy-velvet-evening-tuxedo', N'Tuxedo nhung Ä‘á» rÆ°á»£u vang Burgundy quÃ½ phÃ¡i, phá»‘i ve sam cá»• Ä‘iá»ƒn bá»c lá»¥a Ä‘en huyá»n thoáº¡i cho Ä‘Ãªm dáº¡ tiá»‡c gala.', 1, N'LIMITED', N'Nhung Lá»¥a Ã & Satin Silk', N'Slim Evening Tuxedo Cut', N'Lá»¥a Satin Äá» RÆ°á»£u', N'Khuy Bá»c Nhung Thá»§ CÃ´ng', N'Atelier AURALIÃˆ'),
(24, N'Ão Blazer Hai HÃ ng Khuy Há»a Tiáº¿t RÄƒng SÃ³i', N'double-breasted-houndstooth-blazer', N'Ão Blazer há»a tiáº¿t nanh sÃ³i Houndstooth Ä‘en tráº¯ng kinh Ä‘iá»ƒn, thiáº¿t káº¿ 6 khuy Ä‘Ã´i tÃ´n dÃ¡ng chuáº©n phom ChÃ¢u Ã‚u.', 1, N'BESTSELLER', N'Len Cashmere & Wool Blend', N'European Double-Breasted', N'Lá»¥a Cupro ThÃªu Há»a Tiáº¿t', N'Khuy Kim Loáº¡i Máº¡ VÃ ng Cá»•', N'Atelier AURALIÃˆ'),
(25, N'Bá»™ Suit Len NguyÃªn Cháº¥t XÃ¡m Than', N'charcoal-grey-virgin-wool-suit', N'Bá»™ Suit mÃ u xÃ¡m than lá»‹ch lÃ£m dá»‡t tá»« 100% Virgin Wool nháº­p kháº©u vÃ¹ng Biella nÆ°á»›c Ã, chá»‘ng nhÄƒn vÃ  thoÃ¡ng khÃ­ tá»‘i Æ°u.', 1, N'NEW ARRIVAL', N'100% Italian Virgin Wool', N'Modern Regular Tailored', N'Lá»¥a Bemberg ThoÃ¡ng KhÃ­', N'Khuy Gá»— Mun ÄÃ¡nh BÃ³ng Tay', N'Atelier AURALIÃˆ'),
(26, N'Ão Tuxedo Lá»¥a Gáº¥m Ngá»c Lá»¥c Báº£o', N'emerald-silk-jacquard-tuxedo', N'Ão Tuxedo gáº¥m lá»¥a Jacquard mÃ u ngá»c lá»¥c báº£o dá»‡t ná»•i hoa vÄƒn hoÃ ng gia, kháº³ng Ä‘á»‹nh Ä‘áº³ng cáº¥p xa xá»‰ táº¡i cÃ¡c sá»± kiá»‡n thÆ°á»£ng lÆ°u.', 1, N'EXCLUSIVE', N'Lá»¥a TÆ¡ Táº±m Jacquard Ã', N'Tailored Black Tie Cut', N'Lá»¥a TÆ¡ Táº±m Tá»± NhiÃªn', N'Khuy Bá»c Gáº¥m Máº¡ VÃ ng 18K', N'Atelier AURALIÃˆ Haute Couture'),

-- Danh má»¥c 2 bá»• sung (IDs 27-32)
(27, N'Äáº§m ÄuÃ´i CÃ¡ Lá»¥a Äá» Son HoÃ ng Gia', N'royal-scarlet-silk-mermaid-gown', N'Äáº§m dáº¡ há»™i Ä‘uÃ´i cÃ¡ mÃ u Ä‘á» Scarlet lá»™ng láº«y báº±ng lá»¥a Satin Duchesse, tÃ  vÃ¡y xÃ²e tá»± nhiÃªn tÃ´n trá»n Ä‘Æ°á»ng cong quyáº¿n rÅ©.', 2, N'LIMITED', N'100% Satin Duchesse Silk', N'Mermaid Silhouette', N'Lá»¥a TÆ¡ Táº±m Habotai', N'KhÃ³a KÃ©o áº¨n YKK Máº¡ VÃ ng', N'Atelier AURALIÃˆ Haute Couture'),
(28, N'Äáº§m Dáº­p Ly ÄÃ­nh Pha LÃª MÃ u Champagne', N'champagne-crystal-plisse-dress', N'Äáº§m dáº¡ tiá»‡c mÃ u Champagne dáº­p ly PlissÃ© Ä‘Ã­nh káº¿t pha lÃª Swarovski thá»§ cÃ´ng quanh cá»• Ã¡o vÃ  eo, tá»a sÃ¡ng kiÃªu sa.', 2, N'BESTSELLER', N'Lá»¥a Chiffon Dáº­p Ly & Pha LÃª Swarovski', N'Flowing Empire Waist', N'Lá»¥a Dá»‡t Tay ThoÃ¡ng MÃ¡t', N'KhÃ³a CÃ i Pha LÃª Swarovski', N'Atelier AURALIÃˆ'),
(29, N'Äáº§m Lá»‡ch Vai Lá»¥a Crepe Äen Huyá»n BÃ­', N'noir-one-shoulder-crepe-gown', N'Äáº§m dáº¡ há»™i lá»‡ch vai mÃ u Ä‘en tuyá»n Noir may tá»« lá»¥a Crepe cao cáº¥p cá»§a PhÃ¡p, Ä‘iá»ƒm nháº¥n xáº» tÃ  cao kiÃªu ká»³ vÃ  bÃ­ áº©n.', 2, N'NEW ARRIVAL', N'Lá»¥a Silk Crepe de Chine PhÃ¡p', N'One-Shoulder High Slit Cut', N'Lá»¥a LÃ³t SiÃªu Má»‹n', N'Khuy Báº¥m Kim Loáº¡i Máº¡ VÃ ng', N'Atelier AURALIÃˆ'),
(30, N'Äáº§m Trá»… Vai Dáº¡ Há»™i Xanh Sapphire', N'sapphire-blue-off-shoulder-gown', N'Äáº§m dáº¡ tiá»‡c trá»… vai xanh ngá»c Sapphire lá»™ng láº«y, cháº¥t liá»‡u lá»¥a Mikado dÃ y dáº·n Ä‘á»©ng phom táº¡o váº» uy quyá»n quÃ½ phÃ¡i.', 2, N'EXCLUSIVE', N'Lá»¥a Mikado TÆ¡ Táº±m ThÆ°á»£ng Háº¡ng', N'Off-Shoulder Ballgown Silhouette', N'Lá»›p LÃ³t Lá»¥a ÄÃ´i', N'KhÃ³a Giá»t NÆ°á»›c VÃ ng 18K', N'Atelier AURALIÃˆ Haute Couture'),
(31, N'Äáº§m Lá»¥a Há»Ÿ LÆ°ng Tráº¯ng Ngá»c Trai', N'pearl-white-backless-silk-dress', N'Äáº§m lá»¥a tráº¯ng ngá»c trai há»Ÿ lÆ°ng chá»¯ V quyáº¿n rÅ©, thiáº¿t káº¿ tá»‘i giáº£n thanh lá»‹ch vÆ°á»£t thá»i gian cho nhá»¯ng buá»•i tiá»‡c tá»‘i sang trá»ng.', 2, N'BESTSELLER', N'100% Mulberry Silk (Lá»¥a DÃ¢u Táº±m)', N'Bias Cut Flowing Fit', N'Lá»¥a TÆ¡ Táº±m Báº£o Lá»™c', N'DÃ¢y XÃ­ch VÃ ng Äeo LÆ°ng 18K', N'Atelier AURALIÃˆ'),
(32, N'Äáº§m Xáº¿p Ly Ãnh Kim VÃ ng Há»“ng', N'rose-gold-metallic-pleated-gown', N'Äáº§m dáº¡ há»™i Ã¡nh kim vÃ ng há»“ng Rose Gold dáº­p ly toÃ n thÃ¢n láº¥p lÃ¡nh dÆ°á»›i Ã¡nh Ä‘Ã¨n vÅ© há»™i, tÃ´n vinh tháº§n thÃ¡i ná»¯ vÆ°Æ¡ng.', 2, N'LIMITED', N'Lá»¥a Metallic Pleated Cao Cáº¥p', N'A-Line Floor-Length Fit', N'Lá»¥a Satin Má»m Máº¡i', N'Tháº¯t LÆ°ng Kim Loáº¡i Máº¡ VÃ ng Há»“ng', N'Atelier AURALIÃˆ Haute Couture'),

-- Danh má»¥c 3 bá»• sung (IDs 33-38)
(33, N'Ão KhoÃ¡c Dáº¡ Äai Eo MÃ u NÃ¢u Camel', N'camel-belted-wool-wrap-coat', N'Ão khoÃ¡c dáº¡ tháº¯t Ä‘ai mÃ u nÃ¢u Camel kinh Ä‘iá»ƒn, dá»‡t tá»« len lÃ´ng cá»«u nguyÃªn cháº¥t giá»¯ áº¥m hoÃ n háº£o vá»›i phom dÃ¡ng má»m máº¡i quÃ½ phÃ¡i.', 3, N'BESTSELLER', N'100% Pure Virgin Wool', N'Wrap Coat with Tie Belt', N'Lá»¥a Cupro Cao Cáº¥p', N'Khuy áº¨n & Äai Len CÃ¹ng MÃ u', N'Atelier AURALIÃˆ Winter Craft'),
(34, N'Ão ChoÃ ng Len Cashmere Cá»• Lá» MÃ u Yáº¿n Máº¡ch', N'oatmeal-cashmere-turtleneck-poncho', N'Ão choÃ ng Poncho cá»• lá» mÃ u yáº¿n máº¡ch Oatmeal Ä‘an tá»« 100% Cashmere MÃ´ng Cá»• siÃªu nháº¹, táº¡o nÃ©t phÃ³ng khoÃ¡ng Ä‘áº§y thÆ°á»£ng lÆ°u.', 3, N'NEW ARRIVAL', N'100% Mongolian Cashmere', N'Relaxed Flowing Poncho Fit', N'KhÃ´ng Lá»›p LÃ³t (Dá»‡t Liá»n Khá»‘i)', N'Viá»n Da BÃ² KhÃ¢u Tay', N'Atelier AURALIÃˆ'),
(35, N'Ão KhoÃ¡c Da LÃ³t LÃ´ng Cá»«u Äen Biker', N'black-shearling-leather-biker-jacket', N'Ão khoÃ¡c da cá»«u lÃ³t lÃ´ng Shearling cao cáº¥p mÃ u Ä‘en bÃ³ng, thiáº¿t káº¿ Biker cÃ¡ tÃ­nh giá»¯ áº¥m tuyá»‡t Ä‘á»‘i trong mÃ¹a bÄƒng giÃ¡.', 3, N'EXCLUSIVE', N'Da Cá»«u Nappa & LÃ´ng Cá»«u Tá»± NhiÃªn', N'Structured Biker Fit', N'LÃ´ng Cá»«u Shearling 100%', N'KhÃ³a KÃ©o Kim Loáº¡i RÄƒng Äá»“ng Máº¡ Báº¡c', N'Atelier AURALIÃˆ Leathercraft'),
(36, N'Ão MÄƒng TÃ´ Dáº¡ Há»a Tiáº¿t RÄƒng SÃ³i', N'houndstooth-wool-trench-coat', N'Ão mÄƒng tÃ´ dáº¡ há»a tiáº¿t nanh sÃ³i Houndstooth dÃ¡ng dÃ i hai hÃ ng khuy, ve Ã¡o báº£n to sang trá»ng chuáº©n phong cÃ¡ch quÃ½ tá»™c Anh Quá»‘c.', 3, N'NEW ARRIVAL', N'Len LÃ´ng Cá»«u DÃ y Dáº·n Scotland', N'Long Double-Breasted Trench', N'Lá»¥a Satin Chá»‘ng Tháº¥m Nháº¹', N'Khuy Sá»«ng Äen Kháº¯c ChÃ¬m Logo', N'Atelier AURALIÃˆ'),
(37, N'Ão KhoÃ¡c Phao LÃ´ng VÅ© Cháº§n BÃ´ng ÄÆ¡n Sáº¯c', N'monochrome-quilted-down-parka', N'Ão phao lÃ´ng vÅ© ngá»—ng tráº¯ng dÃ¡ng dÃ i phong cÃ¡ch Monochrome siÃªu nháº¹, chá»‘ng giÃ³ vÃ  chá»‘ng nÆ°á»›c tá»‘i Æ°u cho cÃ¡c chuyáº¿n du lá»‹ch tuyáº¿t.', 3, N'BESTSELLER', N'Váº£i Ká»¹ Thuáº­t Chá»‘ng Tháº¥m & 90% LÃ´ng VÅ© Ngá»—ng', N'Slim Longline Puffer Fit', N'Lá»›p Chá»‘ng TÄ©nh Äiá»‡n Cao Cáº¥p', N'KhÃ³a KÃ©o Chá»‘ng NÆ°á»›c YKK Aquaguard', N'Atelier AURALIÃˆ Performance'),
(38, N'Ão KhoÃ¡c Dáº¡ Ngáº¯n Hai HÃ ng Khuy Tráº¯ng NgÃ ', N'ivory-double-breasted-peacoat', N'Ão khoÃ¡c Peacoat dáº¡ ngáº¯n mÃ u ngÃ  Ivory hai hÃ ng khuy máº¡ vÃ ng, mang láº¡i váº» tráº» trung, nÄƒng Ä‘á»™ng nhÆ°ng khÃ´ng kÃ©m pháº§n Ä‘áº³ng cáº¥p.', 3, N'LIMITED', N'Len LÃ´ng Cá»«u Merinos & Silk', N'Tailored Short Peacoat', N'Lá»¥a Cupro ThÃªu Logo', N'Khuy Kim Loáº¡i Máº¡ VÃ ng 18K', N'Atelier AURALIÃˆ'),

-- Danh má»¥c 4 bá»• sung (IDs 39-44)
(39, N'TÃºi XÃ¡ch Kelly VÃ¢n CÃ¡ Sáº¥u Äá» RÆ°á»£u Vang', N'burgundy-croc-effect-kelly-bag', N'TÃºi xÃ¡ch phom dÃ¡ng Kelly mÃ u Ä‘á» rÆ°á»£u vang dáº­p vÃ¢n cÃ¡ sáº¥u bÃ³ng má», quai xÃ¡ch tay cá»©ng cÃ¡p cÃ¹ng khÃ³a xoay kim loáº¡i máº¡ vÃ ng 18K.', 4, N'LIMITED', N'Da BÃ² Ã Dáº­p VÃ¢n CÃ¡ Sáº¥u Nappa', N'Structured Kelly Silhouette', N'Da DÃª Má»m Máº¡i', N'KhÃ³a Máº¡ VÃ ng 18K Chá»‘ng Tráº§y', N'Cháº¿ TÃ¡c Thá»§ CÃ´ng TiÃªu Chuáº©n Ã'),
(40, N'TÃºi Náº¯p Gáº­p Da Cá»«u Cháº§n BÃ´ng Äen Tuyá»n', N'noir-quilted-lambskin-flap-bag', N'TÃºi Ä‘eo chÃ©o náº¯p gáº­p cháº§n bÃ´ng quáº£ trÃ¡m da cá»«u non Lambskin siÃªu má»m, dÃ¢y xÃ­ch luá»“n da kim loáº¡i vÃ ng sang trá»ng vÆ°á»£t thá»i gian.', 4, N'BESTSELLER', N'100% Da Cá»«u Non Lambskin', N'Medium Flap Crossbody', N'Da Äá» Burgundy Sang Trá»ng', N'KhÃ³a Logo AURALIÃˆ Xoay VÃ ng', N'Atelier AURALIÃˆ Leathercraft'),
(41, N'TÃºi Tote Da BÃª Háº¡t Má»‹n MÃ u XÃ¡m NÃ¢u', N'taupe-grained-calfskin-tote', N'TÃºi Tote da bÃª háº¡t mÃ u xÃ¡m Taupe thanh lá»‹ch, ngÄƒn chá»©a rá»™ng Ä‘á»±ng vá»«a laptop 14 inch, hoÃ n háº£o cho quÃ½ cÃ´ cÃ´ng sá»Ÿ báº­n rá»™n.', 4, N'NEW ARRIVAL', N'Da BÃª Háº¡t Grained Calfskin', N'Everyday Spacious Tote', N'Váº£i Microfiber Da Lá»™n ÃŠm Ãi', N'Äinh TÃ¡n ÄÃ¡y TÃºi Báº£o Vá»‡ Da', N'Atelier AURALIÃˆ'),
(42, N'VÃ­ Dá»± Tiá»‡c Nhung Ngá»c Lá»¥c Báº£o ÄÃ­nh ÄÃ¡', N'emerald-velvet-evening-minaudiere', N'VÃ­ dáº¡ tiá»‡c MinaudiÃ¨re hÃ¬nh há»™p bá»c nhung ngá»c lá»¥c báº£o viá»n kim loáº¡i máº¡ vÃ ng Ä‘Ã­nh Ä‘Ã¡, phá»¥ kiá»‡n tháº£m Ä‘á» hoÃ n má»¹ cho quÃ½ bÃ .', 4, N'EXCLUSIVE', N'Nhung Lá»¥a PhÃ¡p & Khung Äá»“ng Thau', N'Rigid Box Evening Clutch', N'Da Nappa Máº¡ Ãnh Kim', N'KhÃ³a Báº¥m ÄÃ­nh ÄÃ¡ QuÃ½ Tá»± NhiÃªn', N'Atelier AURALIÃˆ'),
(43, N'TÃºi Äeo Vai DÃ¡ng YÃªn Ngá»±a Da NÃ¢u Caramel', N'caramel-saddle-leather-shoulder-bag', N'TÃºi Ä‘eo vai phom yÃªn ngá»±a Saddle mÃ u nÃ¢u Caramel cá»• Ä‘iá»ƒn, Ä‘Æ°á»ng chá»‰ viá»n khÃ¢u tay thá»§ cÃ´ng báº±ng sÃ¡p ong bá»n bá»‰ trá»n Ä‘á»i.', 4, N'NEW ARRIVAL', N'Da BÃ² Thuá»™c Tháº£o Má»™c Box Calf', N'Curved Saddle Shoulder Bag', N'LÃ³t Da Cá»«u Tá»± NhiÃªn', N'KhÃ³a MÃ³ng Ngá»±a Máº¡ VÃ ng Cá»•', N'Atelier AURALIÃˆ'),
(44, N'TÃºi Káº¹p NÃ¡ch VÃ¢n Tháº±n Láº±n Tráº¯ng NgÃ ', N'ivory-lizard-embossed-baguette', N'TÃºi káº¹p nÃ¡ch Baguette da dáº­p vÃ¢n ká»³ Ä‘Ã  mÃ u tráº¯ng ngÃ  Ivory tinh táº¿, phong cÃ¡ch Y2K thá»i thÆ°á»£ng káº¿t há»£p nÃ©t cá»• Ä‘iá»ƒn Haute Couture.', 4, N'BESTSELLER', N'Da BÃ² Ã Dáº­p VÃ¢n Tháº±n Láº±n (Lizard)', N'Slim Shoulder Baguette', N'Da Lá»™n Má»m Máº¡i', N'KhÃ³a Báº¥m Nam ChÃ¢m áº¨n Máº¡ VÃ ng', N'Atelier AURALIÃˆ'),

-- Danh má»¥c 5 bá»• sung (IDs 45-50)
(45, N'GiÃ y Cao GÃ³t Lá»¥a Satin ÄÃ­nh Pha LÃª', N'crystal-embellished-satin-pumps', N'GiÃ y cao gÃ³t 8cm lá»¥a satin Ä‘Ã­nh cÃ i bÃ´ng hoa pha lÃª láº¥p lÃ¡nh á»Ÿ mÅ©i giÃ y, kiá»‡t tÃ¡c giÃ y cÆ°á»›i vÃ  dáº¡ tiá»‡c hoÃ ng gia.', 5, N'LIMITED', N'Lá»¥a Satin LÃ¡ng Má»‹n & Pha LÃª', N'8cm Pointed-Toe Ergonomic Fit', N'Da DÃª LÃ³t Äá»‡m Chá»‘ng Äau ChÃ¢n', N'CÃ i Hoa Pha LÃª Swarovski Máº¡ Báº¡c', N'Atelier AURALIÃˆ Shoes'),
(46, N'GiÃ y Chelsea Boots Da BÃª NÃ¢u Cognac', N'cognac-chelsea-boots-calfskin', N'GiÃ y bá»‘t Chelsea da bÃª mÃ u nÃ¢u Cognac may thá»§ cÃ´ng, thun co giÃ£n hai bÃªn tiá»‡n lá»£i cÃ¹ng Ä‘áº¿ cao su Ä‘Ãºc nguyÃªn khá»‘i chá»‘ng trÆ°á»£t.', 5, N'BESTSELLER', N'Da BÃª Ã NguyÃªn Táº¥m Aniline', N'Ankle Chelsea Classic Fit', N'Da Thuá»™c ThoÃ¡ng KhÃ­ Khá»­ MÃ¹i', N'Chun Co GiÃ£n Cao Cáº¥p Chá»‘ng DÃ£o', N'Atelier AURALIÃˆ'),
(47, N'KhÄƒn ChoÃ ng Lá»¥a TÆ¡ Táº±m Monogram VÃ ng 24K', N'24k-gold-monogram-silk-scarf', N'KhÄƒn choÃ ng lá»¥a tÆ¡ táº±m dá»‡t tay 90x90cm in há»a tiáº¿t Monogram dÃ¡t Ã¡nh kim vÃ ng 24K, viá»n khÄƒn cuá»™n mÃ©p thá»§ cÃ´ng tinh táº¿.', 5, N'NEW ARRIVAL', N'100% Lá»¥a TÆ¡ Táº±m Tá»± NhiÃªn Twill', N'KÃ­ch ThÆ°á»›c VuÃ´ng 90cm x 90cm', N'Viá»n Cuá»™n Tay Hand-Rolled', N'Há»™p QuÃ  Gá»— SÆ¡n MÃ i ThÆ°á»£ng Háº¡ng', N'Atelier AURALIÃˆ Accessories'),
(48, N'GiÃ y Boots Da Lá»™n Cá»• Cao Äen Tuyá»n', N'black-suede-knee-high-boots', N'GiÃ y bá»‘t da lá»™n cá»• cao dÆ°á»›i Ä‘áº§u gá»‘i mÃ u Ä‘en tuyá»n, gÃ³t trá»¥ 7cm vá»¯ng chÃ£i tÃ´n Ä‘Ã´i chÃ¢n thon dÃ i quyáº¿n rÅ© trong mÃ¹a lá»… há»™i.', 5, N'EXCLUSIVE', N'Da Lá»™n Suede Ã Cao Cáº¥p', N'Knee-High Slim Leg Fit', N'Da BÃ² Má»m LÃ³t ToÃ n ThÃ¢n Bá»‘t', N'KhÃ³a KÃ©o Dá»c Báº¯p ChÃ¢n Máº¡ VÃ ng', N'Atelier AURALIÃˆ'),
(49, N'Cáº·p Khuy MÄƒng SÃ©t Cháº¿ TÃ¡c Máº¡ VÃ ng 18K', N'bespoke-18k-gold-cufflinks-pair', N'Cáº·p khuy mÄƒng sÃ©t máº¡ vÃ ng 18K kháº£m xÃ  cá»« tá»± nhiÃªn cháº¡m kháº¯c logo AURALIÃˆ Ä‘á»™c báº£n, máº£nh ghÃ©p hoÃ n háº£o cho Ã¡o sÆ¡ mi may Ä‘o.', 5, N'NEW ARRIVAL', N'Äá»“ng Thau Máº¡ VÃ ng 18K & XÃ  Cá»« Biá»ƒn', N'Universal Cufflink Fit', N'Há»™p Nhung Äá» Nháº­p Kháº©u PhÃ¡p', N'Chá»‘t Xoay KhÃ³a Cháº¯c Cháº¯n', N'Atelier AURALIÃˆ Jewelry'),
(50, N'GiÃ y Sandal Quai Máº£nh Da BÃ³ng Äá» ÄÃ´', N'burgundy-patent-strappy-sandals', N'Sandal cao gÃ³t 9cm quai máº£nh da bÃ³ng mÃ u Ä‘á» máº­n Burgundy, tÃ´n vinh Ä‘Ã´i bÃ n chÃ¢n ngá»c ngÃ  trong cÃ¡c Ä‘Ãªm tiá»‡c mÃ¹a hÃ¨ vÃ  thu Ä‘Ã´ng.', 5, N'BESTSELLER', N'Da BÃ² Thuá»™c BÃ³ng Patent', N'9cm Ankle-Strap Evening Sandal', N'LÃ³t Da DÃª ÃŠm Ãi', N'KhÃ³a CÃ i Máº¡ VÃ ng 18K', N'Atelier AURALIÃˆ Shoes');
SET IDENTITY_INSERT products OFF;
GO

-- 5. Product Variants (Biáº¿n thá»ƒ kÃ­ch cá»¡, mÃ u sáº¯c vÃ  tá»“n kho)
SET IDENTITY_INSERT product_variants ON;
INSERT INTO product_variants (id, product_id, size, color, stock_quantity, variant_price, sku) VALUES
(1, 1, N'S', N'Äen Tuyá»n (Jet Black)', 8, 12500000.00, N'AUR-SUIT-S-BK'),
(2, 1, N'M', N'Äen Tuyá»n (Jet Black)', 15, 12500000.00, N'AUR-SUIT-M-BK'),
(3, 1, N'L', N'Äen Tuyá»n (Jet Black)', 10, 12500000.00, N'AUR-SUIT-L-BK'),
(4, 1, N'XL', N'Äen Tuyá»n (Jet Black)', 5, 12500000.00, N'AUR-SUIT-XL-BK'),
(5, 1, N'M', N'VÃ ng HoÃ ng Gia (Royal Gold)', 6, 12500000.00, N'AUR-SUIT-M-GD'),
(6, 1, N'L', N'Äá» ÄÃ´ (Burgundy)', 4, 12500000.00, N'AUR-SUIT-L-BG'),
(7, 5, N'S', N'Tráº¯ng Lá»¥a (Silk White)', 6, 18900000.00, N'AUR-DRESS-S-WH'),
(8, 5, N'M', N'Tráº¯ng Lá»¥a (Silk White)', 8, 18900000.00, N'AUR-DRESS-M-WH'),
(9, 5, N'L', N'Äá» Ruby (Ruby Red)', 5, 18900000.00, N'AUR-DRESS-L-RD'),
(10, 13, N'FreeSize', N'NÃ¢u Di Sáº£n (Heritage Tan)', 12, 24000000.00, N'AUR-BAG-FS-TN'),
(11, 13, N'FreeSize', N'Äen Tuyá»n (Jet Black)', 8, 24000000.00, N'AUR-BAG-FS-BK'),
(12, 17, N'37', N'Äen Tuyá»n (Jet Black)', 6, 15800000.00, N'AUR-BOOTS-37-BK'),
(13, 17, N'38', N'Äen Tuyá»n (Jet Black)', 9, 15800000.00, N'AUR-BOOTS-38-BK'),
(14, 17, N'39', N'Äen Tuyá»n (Jet Black)', 5, 15800000.00, N'AUR-BOOTS-39-BK');
SET IDENTITY_INSERT product_variants OFF;
-- Giá bán được lưu theo từng size/màu; size lớn hơn có mức chênh lệch nhỏ.
UPDATE v
SET variant_price = CAST(variant_price + CASE
  WHEN TRY_CONVERT(INT, v.size) IS NOT NULL THEN (TRY_CONVERT(INT, v.size) - 36) * 20000
  WHEN UPPER(LTRIM(RTRIM(v.size))) IN ('S', 'XS', 'FREESIZE', 'ONE SIZE') THEN 0
  WHEN UPPER(LTRIM(RTRIM(v.size))) IN ('M', 'MEDIUM') THEN 20000
  WHEN UPPER(LTRIM(RTRIM(v.size))) IN ('L', 'LARGE') THEN 40000
  WHEN UPPER(LTRIM(RTRIM(v.size))) IN ('XL', 'XXL', 'XXXL') THEN 60000
  ELSE 0
END AS DECIMAL(18,2))
FROM product_variants v;
GO

-- 6. Product Images Gallery
SET IDENTITY_INSERT product_images ON;
INSERT INTO product_images (id, product_id, image_url, is_thumbnail) VALUES
(1, 1, N'assets/card_1.jpg', 1),
(2, 1, N'assets/card_2.jpg', 0),
(3, 1, N'assets/card_3.jpg', 0),
(4, 5, N'assets/card_2.jpg', 1),
(5, 13, N'assets/card_3.jpg', 1),
(6, 17, N'assets/card_4.jpg', 1);
SET IDENTITY_INSERT product_images OFF;
GO

-- 7. Orders (CÃ¡c Ä‘Æ¡n hÃ ng thá»±c táº¿ cá»§a khÃ¡ch hÃ ng tá»« Admin Dashboard & Profile)
SET IDENTITY_INSERT orders ON;
INSERT INTO orders (id, user_id, order_code, total_amount, discount_amount, shipping_fee, shipping_address, phone_number, payment_method, payment_status, tracking_code, status, created_at) VALUES
(1, 2, N'AUR-2026-992', 18900000.00, 3000000.00, 0, N'CÄƒn há»™ 45.02, ThÃ¡p Landmark 81, Q.BÃ¬nh Tháº¡nh, TP.HCM', N'0908888999', N'SEPAY_QR', N'PAID', N'GHN-VN-99210088', N'SHIPPED', DATEADD(DAY, -2, GETDATE())),
(2, 3, N'AUR-2026-781', 18900000.00, 0, 0, N'Villa Golden River Aqua 1, Q.1, TP.HCM', N'0912345678', N'SEPAY_QR', N'PAID', N'VNPOST-77123991', N'COMPLETED', DATEADD(DAY, -5, GETDATE())),
(3, 4, N'AUR-2026-554', 25000000.00, 1000000.00, 0, N'Khu ÄÃ´ Thá»‹ Sala, TP.Thá»§ Äá»©c, TP.HCM', N'0933112233', N'SEPAY_QR', N'PAID', N'GHN-VN-55409122', N'PROCESSING', DATEADD(DAY, -1, GETDATE())),
(4, 5, N'AUR-2026-102', 12500000.00, 0, 0, N'Khu Biá»‡t Thá»± Tháº£o Äiá»n, Q.2, TP.HCM', N'0977665544', N'COD', N'UNPAID', N'GHN-VN-10287411', N'PENDING', GETDATE());
SET IDENTITY_INSERT orders OFF;
GO

-- 8. Order Items (Chi tiáº¿t sáº£n pháº©m trong Ä‘Æ¡n)
SET IDENTITY_INSERT order_items ON;
INSERT INTO order_items (id, order_id, variant_id, quantity, price) VALUES
(1, 1, 7, 1, 18900000.00), -- Äáº§m Minimalist Silk Trench Dress
(2, 2, 8, 1, 18900000.00), -- Ão khoÃ¡c Alpine Cashmere Trench Coat
(3, 3, 10, 1, 24000000.00), -- TÃºi Heritage Tan Leather Handbag
(4, 4, 2, 1, 12500000.00);  -- Ão Vest Double-Breasted Tailored Suit
SET IDENTITY_INSERT order_items OFF;
GO

-- 9. Coupons (MÃ£ giáº£m giÃ¡ VIP AURALIÃˆ)
SET IDENTITY_INSERT coupons ON;
INSERT INTO coupons (id, code, discount_type, discount_value, min_order_amount, max_discount_amount, usage_limit, used_count, expiry_date, is_active) VALUES
(1, N'AURALIE2026', N'PERCENT', 20, 10000000.00, 3000000.00, 100, 14, DATEADD(MONTH, 6, GETDATE()), 1),
(2, N'WELCOME10', N'PERCENT', 10, 0, 1000000.00, 500, 48, DATEADD(MONTH, 3, GETDATE()), 1),
(3, N'FREESHIPLUX', N'FIXED', 100000.00, 5000000.00, 100000.00, 200, 29, DATEADD(MONTH, 12, GETDATE()), 1),
(4, N'VIPPLATINUM', N'PERCENT', 25, 15000000.00, 5000000.00, 50, 8, DATEADD(MONTH, 12, GETDATE()), 1);
SET IDENTITY_INSERT coupons OFF;
GO

-- 10. Product Reviews (ÄÃ¡nh giÃ¡ thá»±c táº¿ tá»« khÃ¡ch hÃ ng)
SET IDENTITY_INSERT product_reviews ON;
INSERT INTO product_reviews (id, product_id, user_name, user_email, rating, comment, variant_info, image_url, admin_reply, is_verified_buyer, helpful_count, created_at) VALUES
(1, 1, N'Nguyá»…n ThÃ nh Trung', N'trung.nguyen@gmail.com', 5, N'Ão vest may phom ráº¥t chuáº©n, máº·c lÃªn Ä‘á»©ng dÃ¡ng vÃ  cá»±c ká»³ tÃ´n vai. Váº£i len Cashmere má»m má»‹n, máº·c thoÃ¡ng mÃ¡t khÃ´ng lo bá»‹ nÃ³ng. ÄÃ³ng gÃ³i chá»‰n chu cÃ³ cáº£ mÃ³c treo bá»c da xa xá»‰.', N'MÃ u: Äen Tuyá»n | KÃ­ch cá»¡: M', N'assets/card_1.jpg', N'Cáº£m Æ¡n anh Trung Ä‘Ã£ tin chá»n dÃ²ng sáº£n pháº©m may Ä‘o thá»§ cÃ´ng AURALIÃˆ Haute Couture. ChÃºc anh luÃ´n phong Ä‘á»™ vÃ  thÃ nh cÃ´ng!', 1, 18, DATEADD(DAY, -12, GETDATE())),
(2, 1, N'LÃª PhÆ°Æ¡ng Anh', N'phuonganh.le@yahoo.com', 5, N'Mua lÃ m quÃ  táº·ng sinh nháº­t cho sáº¿p. Sáº¿p ráº¥t khen cháº¥t liá»‡u vÃ  Ä‘Æ°á»ng kim mÅ©i chá»‰ tá»‰ má»‰. NhÃ¢n viÃªn CSKH AURALIÃˆ gá»i Ä‘iá»‡n tÆ° váº¥n size cá»±c ká»³ am hiá»ƒu thá»i trang.', N'MÃ u: Äen Tuyá»n | KÃ­ch cá»¡: S', NULL, N'AURALIÃˆ ráº¥t vinh háº¡nh Ä‘Æ°á»£c Ä‘á»“ng hÃ nh cÃ¹ng chá»‹ PhÆ°Æ¡ng Anh trong mÃ³n quÃ  Ä‘áº·c biá»‡t nÃ y!', 1, 12, DATEADD(DAY, -8, GETDATE())),
(3, 5, N'Pháº¡m HoÃ ng My', N'hoangmy.pham@hotmail.com', 5, N'Äáº§m lá»¥a sang trá»ng, xáº» tÃ  quyáº¿n rÅ© thÃ­ch há»£p Ä‘i dáº¡ tiá»‡c thÆ°á»£ng lÆ°u. Cháº¥t lá»¥a tÆ¡ táº±m má»m máº¡i nhÆ° lÃ n mÃ¢y, máº·c ráº¥t Ãªm da.', N'MÃ u: Tráº¯ng Lá»¥a | KÃ­ch cá»¡: S', N'assets/card_2.jpg', NULL, 1, 9, DATEADD(DAY, -5, GETDATE())),
(4, 13, N'Tráº§n ÄÃ¬nh Trá»ng', N'trong.tran@outlook.com', 5, N'TÃºi da thuá»™c thá»§ cÃ´ng mÃ u nÃ¢u ráº¥t sang trá»ng, khÃ³a kim loáº¡i máº¡ vÃ ng bÃ³ng báº©y khÃ´ng má»™t tÃ¬ váº¿t.', N'MÃ u: NÃ¢u Di Sáº£n | KÃ­ch cá»¡: FreeSize', N'assets/card_4.jpg', N'Cáº£m Æ¡n anh Trá»ng Ä‘Ã£ dÃ nh lá»i khen ngá»£i cho tay nghá» cháº¿ tÃ¡c tá»« cÃ¡c nghá»‡ nhÃ¢n Atelier Ã cá»§a AURALIÃˆ!', 1, 7, DATEADD(DAY, -3, GETDATE())),
(5, 17, N'Nguyá»…n Thanh VÃ¢n', N'thanhvan.nguyen@gmail.com', 5, N'Boots da bÃ² phom Ã´m chÃ¢n vá»«a váº·n, bÆ°á»›c Ä‘i ráº¥t Ãªm vÃ  tÃ´n dÃ¡ng. KhÃ³a vÃ ng 18K táº¡o Ä‘iá»ƒm nháº¥n kiÃªu sa tuyá»‡t Ä‘á»‰nh.', N'MÃ u: Äen Tuyá»n | KÃ­ch cá»¡: 38', N'assets/card_5.jpg', N'Cáº£m Æ¡n há»™i viÃªn Platinum Nguyá»…n Thanh VÃ¢n luÃ´n Ä‘á»“ng hÃ nh cÃ¹ng AURALIÃˆ!', 1, 14, DATEADD(DAY, -1, GETDATE()));
SET IDENTITY_INSERT product_reviews OFF;
GO

-- 11. Wishlists (Danh sÃ¡ch yÃªu thÃ­ch)
SET IDENTITY_INSERT wishlists ON;
INSERT INTO wishlists (id, user_id, product_id, created_at) VALUES
(1, 2, 1, GETDATE()),
(2, 2, 5, GETDATE()),
(3, 3, 13, GETDATE()),
(4, 3, 17, GETDATE());
SET IDENTITY_INSERT wishlists OFF;
GO

-- 12. Blogs (Táº¡p chÃ­ thá»i trang AURALIÃˆ Gazette - Äáº§y Ä‘á»§ 6 bÃ i viáº¿t)
SET IDENTITY_INSERT blogs ON;
INSERT INTO blogs (id, title, slug, category, summary, content, cover_image, author_name) VALUES
(1, N'AURALIÃˆ Autumn Runway 2026: TuyÃªn NgÃ´n KhÃ¡i Niá»‡m "Power Dressing" Hiá»‡n Äáº¡i', N'auralie-autumn-runway-2026-power-dressing', N'XU HÆ¯á»šNG', N'Bá»™ sÆ°u táº­p Thu ÄÃ´ng 2026 Ä‘Ã¡nh dáº¥u sá»± lÃªn ngÃ´i cá»§a phom dÃ¡ng cáº¯t may kiáº¿n trÃºc Double-Breasted káº¿t há»£p lá»¥a tÆ¡ táº±m Mulberry thÆ°á»£ng háº¡ng.', N'Ná»™i dung chi tiáº¿t bÃ i viáº¿t phÃ¢n tÃ­ch táº§m nhÃ¬n Ä‘áº±ng sau nhá»¯ng náº¿p gáº¥p kiÃªu hÃ£nh cá»§a giÃ¡m Ä‘á»‘c sÃ¡ng táº¡o Elena VÅ©...', N'assets/card_1.jpg', N'Elena VÅ© (GiÃ¡m Äá»‘c SÃ¡ng Táº¡o)'),
(2, N'HÃ nh TrÃ¬nh Dá»‡t NÃªn Táº¥m Lá»¥a Mulberry 100% Báº£o Váº­t AURALIÃˆ', N'hanh-trinh-det-lua-mulberry-100', N'NGHá»† THUáº¬T Cáº®T MAY', N'KhÃ¡m phÃ¡ xÆ°á»Ÿng dá»‡t thá»§ cÃ´ng lÃ¢u Ä‘á»i táº¡i Ã, nÆ¡i má»—i sá»£i tÆ¡ táº±m Ä‘á»u Ä‘Æ°á»£c tuyá»ƒn chá»n nghiÃªm ngáº·t qua 12 cÃ´ng Ä‘oáº¡n tá»‰ má»‰.', N'Táº¡i xÆ°á»Ÿng may Atelier AURALIÃˆ, má»—i táº¥m lá»¥a tÆ¡ táº±m nguyÃªn báº£n Ä‘Æ°á»£c dá»‡t theo máº­t Ä‘á»™ sá»£i vÃ ng Ä‘á»ƒ Ä‘áº¡t Ä‘Æ°á»£c Ä‘á»™ bÃ³ng má»‹n vÃ  rá»§ tá»± nhiÃªn vÄ©nh cá»­u...', N'assets/card_2.jpg', N'Nghá»‡ NhÃ¢n Dá»‡t Lá»¥a Atelier Ã'),
(3, N'5 Quy Táº¯c VÃ ng Giá»¯ Äáº§m Lá»¥a Haute Couture LuÃ´n NhÆ° Má»›i', N'5-quy-tac-vang-cham-soc-dam-lua', N'BÃ QUYáº¾T PHONG CÃCH', N'HÆ°á»›ng dáº«n giáº·t khÃ´ chuyÃªn sÃ¢u, phÆ°Æ¡ng phÃ¡p báº£o quáº£n trong tá»§ gá»— tuyáº¿t tÃ¹ng vÃ  cÃ¡ch lÃ  hÆ¡i nÆ°á»›c chuáº©n couture.', N'Äá»ƒ giá»¯ cho Ä‘áº§m lá»¥a luÃ´n giá»¯ Ä‘Æ°á»£c phom dÃ¡ng vÃ  sáº¯c thÃ¡i kiÃªu sa, quÃ½ khÃ¡ch cáº§n tuÃ¢n thá»§ viá»‡c giáº·t khÃ´ chuyÃªn dá»¥ng vÃ  trÃ¡nh tiáº¿p xÃºc trá»±c tiáº¿p Ã¡nh náº¯ng gay gáº¯t...', N'assets/card_3.jpg', N'ChuyÃªn Gia Phá»¥c Cháº¿ Y Phá»¥c AURALIÃˆ'),
(4, N'Nghá»‡ Thuáº­t Chá»n Phá»¥ Kiá»‡n Kim Loáº¡i Máº¡ VÃ ng NÃ¢ng Táº§m Suit CÃ´ng Sá»Ÿ', N'nghe-thuat-chon-phu-kien-ma-vang', N'XU HÆ¯á»šNG', N'Äiá»ƒm xuyáº¿t nÃºt gÃ i khÄƒn lá»¥a máº¡ vÃ ng 18K Ä‘á»ƒ táº¡o Ä‘iá»ƒm nháº¥n vá»«a thanh lá»‹ch vá»«a kháº³ng Ä‘á»‹nh gu tháº©m má»¹ tinh táº¿ cá»§a ná»¯ lÃ£nh Ä‘áº¡o.', N'Phá»¥ kiá»‡n kim loáº¡i máº¡ vÃ ng 18K khÃ´ng Ä‘Æ¡n thuáº§n lÃ  trang sá»©c, mÃ  lÃ  Ä‘iá»ƒm cÃ¢n báº±ng hoÃ n má»¹ cho nhá»¯ng bá»™ Ã¢u phá»¥c mang sáº¯c thÃ¡i tráº§m máº·c...', N'assets/card_4.jpg', N'Stylist Cao Cáº¥p AURALIÃˆ'),
(5, N'KhÃ¡m PhÃ¡ Lounge May Äo RiÃªng Cho ThÃ nh ViÃªn Platinum & Diamond', N'lounge-may-do-rieng-platinum-diamond', N'Äáº¶C QUYá»€N VIP', N'KhÃ´ng gian riÃªng tÆ° sang trá»ng vá»›i sá»± há»— trá»£ tá»« Stylist cÃ¡ nhÃ¢n vÃ  rÆ°á»£u Champagne MoÃ«t & Chandon thÆ°á»£ng háº¡ng.', N'Äáº·c quyá»n tráº£i nghiá»‡m khÃ´ng gian Ä‘o may Ä‘á»™c báº£n táº¡i táº§ng 45 Landmark 81 dÃ nh riÃªng cho há»™i viÃªn VIP Ä‘áº³ng cáº¥p nháº¥t...', N'assets/card_5.jpg', N'GiÃ¡m Äá»‘c Dá»‹ch Vá»¥ KhÃ¡ch HÃ ng VIP'),
(6, N'Báº£ng MÃ u Quiet Luxury: Sá»± Káº¿t Há»£p Giá»¯a Tone Cream, Camel & Gold', N'bang-mau-quiet-luxury-cream-camel-gold', N'BÃ QUYáº¾T PHONG CÃCH', N'CÃ¡ch lá»±a chá»n sáº¯c Ä‘á»™ trang phá»¥c phÃ¹ há»£p vá»›i tÃ´ng da ChÃ¢u Ã Ä‘á»ƒ toÃ¡t lÃªn khÃ­ cháº¥t quÃ½ phÃ¡i khÃ´ng phÃ´ trÆ°Æ¡ng.', N'Phong cÃ¡ch Quiet Luxury nÄƒm 2026 kháº³ng Ä‘á»‹nh sá»± tá»‘i thÆ°á»£ng cá»§a nhá»¯ng gam mÃ u trung tÃ­nh sang trá»ng Ä‘Æ°á»£c dá»‡t nÃªn tá»« sá»£i tá»± nhiÃªn nguyÃªn cháº¥t...', N'assets/card_1.jpg', N'NhÃ  Thiáº¿t Káº¿ ChÃ­nh AURALIÃˆ');
SET IDENTITY_INSERT blogs OFF;
GO

-- 13. AI Chat Sessions (PhiÃªn trá»£ lÃ½ AI Stylist)
SET IDENTITY_INSERT ai_chat_sessions ON;
INSERT INTO ai_chat_sessions (id, session_code, user_id, channel, status) VALUES
(1, N'SESS-AI-20261020-001', 2, N'WEB_WIDGET', N'ACTIVE');
SET IDENTITY_INSERT ai_chat_sessions OFF;
GO

-- 14. AI Chat Messages (Lá»‹ch sá»­ trao Ä‘á»•i giá»¯a khÃ¡ch vÃ  trá»£ lÃ½ AI)
SET IDENTITY_INSERT ai_chat_messages ON;
INSERT INTO ai_chat_messages (id, session_id, sender_type, message_text, attachment_type, intent_detected) VALUES
(1, 1, N'USER', N'TÆ° váº¥n giÃºp mÃ¬nh máº«u Ä‘áº§m Ä‘i dá»± gala dáº¡ tiá»‡c tá»‘i sang trá»ng vá»›i?', N'NONE', N'RECOMMEND_OUTFIT'),
(2, 1, N'AI_BOT', N'Dáº¡ AURALIÃˆ xin chÃ o chá»‹ VÃ¢n! Äá»‘i vá»›i dáº¡ tiá»‡c gala trang trá»ng, em trÃ¢n trá»ng gá»£i Ã½ máº«u Minimalist Silk Trench Dress phá»‘i cÃ¹ng tÃºi xÃ¡ch Heritage Tan Leather Handbag. Sá»± káº¿t há»£p nÃ y mang láº¡i diá»‡n máº¡o kiÃªu sa vÃ  quyá»n lá»±c tuyá»‡t Ä‘á»‘i áº¡.', N'NONE', N'RECOMMEND_OUTFIT');
SET IDENTITY_INSERT ai_chat_messages OFF;
GO

-- 15. AI Computer Vision Embeddings (Dá»¯ liá»‡u vector trÃ­ch xuáº¥t tá»« áº£nh)
SET IDENTITY_INSERT ai_image_embeddings ON;
INSERT INTO ai_image_embeddings (id, product_id, image_url, feature_vector_json, detected_category, confidence_score) VALUES
(1, 1, N'assets/card_1.jpg', N'[0.125, 0.942, 0.881, 0.003, 0.514, 0.778, 0.334, 0.651]', N'Ão Vest Double-Breasted Tailored', 98.60),
(2, 13, N'assets/card_4.jpg', N'[0.884, 0.112, 0.449, 0.912, 0.051, 0.228, 0.814, 0.199]', N'TÃºi XÃ¡ch Da Thuá»™c Heritage Tan', 99.10);
SET IDENTITY_INSERT ai_image_embeddings OFF;
GO

-- 16. Abandoned Carts Recovery (Tiáº¿p thá»‹ láº¡i giá» hÃ ng bá» quÃªn)
SET IDENTITY_INSERT abandoned_carts ON;
INSERT INTO abandoned_carts (id, user_id, user_email, cart_data_json, coupon_code_offered, status) VALUES
(1, 2, N'thanhvan.nguyen@gmail.com', N'[{"id": 13, "name": "Heritage Tan Leather Handbag", "price": 24000000, "qty": 1}]', N'AURALIE2026', N'NOTIFIED');
SET IDENTITY_INSERT abandoned_carts OFF;
GO

-- 17. Inventory Batch Import Logs (Lá»‹ch sá»­ nháº­p kho hÃ ng loáº¡t tá»« Admin Dashboard)
SET IDENTITY_INSERT inventory_imports ON;
INSERT INTO inventory_imports (id, batch_code, supplier_name, total_quantity, total_cost, imported_by, notes) VALUES
(1, N'IMP-BATCH-2026-001', N'NhÃ  Cung Cáº¥p Milano Leather S.p.A (Ã)', 50, 450000000.00, N'Admin Executive', N'Nháº­p lÃ´ hÃ ng len Cashmere vÃ  da thuá»™c thá»§ cÃ´ng BST Thu ÄÃ´ng 2026'),
(2, N'IMP-BATCH-2026-002', N'Atelier Da Thuá»™c Florence (Ã)', 100, 680000000.00, N'Admin Executive', N'Nháº­p da bÃª thuá»™c Nappa háº£o háº¡ng khÃ¢u tÃºi xÃ¡ch vÃ  giÃ y boots'),
(3, N'IMP-BATCH-2026-003', N'XÆ°á»Ÿng Lá»¥a TÆ¡ Táº±m Báº£o Lá»™c (Viá»‡t Nam)', 200, 320000000.00, N'Admin Executive', N'Lá»¥a tÆ¡ táº±m Mulberry 100% nguyÃªn báº£n dá»‡t Ä‘áº§m dáº¡ há»™i');
SET IDENTITY_INSERT inventory_imports OFF;
GO

-- 18. Payment Transactions (Giao dá»‹ch SePay QR, COD)
SET IDENTITY_INSERT payment_transactions ON;
INSERT INTO payment_transactions (id, transaction_code, order_id, payment_method, amount, gateway_response_code, status) VALUES
(1, N'SEPAY-TRANS-99882211', 1, N'SEPAY_QR', 18900000.00, N'00', N'SUCCESS'),
(2, N'SEPAY-TRANS-77112233', 2, N'SEPAY_QR', 18900000.00, N'00', N'SUCCESS'),
(3, N'SEPAY-TRANS-55449911', 3, N'SEPAY_QR', 25000000.00, N'00', N'SUCCESS');
SET IDENTITY_INSERT payment_transactions OFF;
GO

PRINT N'===================================================================';
PRINT N'>>> CHÃšC Má»ªNG: ÄÃƒ KHá»žI Táº O CSDL VÃ€ Náº P Dá»® LIá»†U MáºªU SQL SERVER THÃ€NH CÃ”NG 100%!';
PRINT N'===================================================================';
GO

-- Kiá»ƒm tra tá»•ng káº¿t sá»‘ dÃ²ng dá»¯ liá»‡u tá»«ng báº£ng
SELECT N'roles' AS TableName, COUNT(*) AS TotalRows FROM roles UNION ALL
SELECT N'users', COUNT(*) FROM users UNION ALL
SELECT N'categories', COUNT(*) FROM categories UNION ALL
SELECT N'products', COUNT(*) FROM products UNION ALL
SELECT N'product_variants', COUNT(*) FROM product_variants UNION ALL
SELECT N'orders', COUNT(*) FROM orders UNION ALL
SELECT N'order_items', COUNT(*) FROM order_items UNION ALL
SELECT N'coupons', COUNT(*) FROM coupons UNION ALL
SELECT N'product_reviews', COUNT(*) FROM product_reviews UNION ALL
SELECT N'blogs', COUNT(*) FROM blogs UNION ALL
SELECT N'payment_transactions', COUNT(*) FROM payment_transactions;
GO


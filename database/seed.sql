-- ===================================================================
-- AURALIÃˆ Haute Couture - Full Seed Data (Dá»¯ liá»‡u máº«u 100% cho Äá»“ Ã¡n)
-- TÆ°Æ¡ng thÃ­ch PostgreSQL / MySQL / Supabase / Neon
-- ===================================================================

-- 1. ThÃªm Roles (PhÃ¢n quyá»n)
INSERT INTO roles (id, role_name) VALUES 
(1, 'ADMIN'),
(2, 'CUSTOMER')
ON CONFLICT (id) DO NOTHING;

-- 2. ThÃªm Users (Quáº£n trá»‹ viÃªn & KhÃ¡ch hÃ ng VIP thÃ¢n thiáº¿t)
INSERT INTO users (id, full_name, email, password_hash, phone, address, role_id, vip_tier, vip_points, total_spent) VALUES
(1, 'Quáº£n Trá»‹ ViÃªn Executive', 'admin@auralie.fashion', '$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', '0909000111', 'Atelier AURALIÃˆ, 15 Äá»“ng Khá»Ÿi, Q.1, TP.HCM', 1, 'PLATINUM VIP', 9999, 500000000.00),
(2, 'Nguyá»…n Thanh VÃ¢n', 'thanhvan.nguyen@gmail.com', '$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', '0908888999', 'CÄƒn há»™ 45.02, ThÃ¡p Landmark 81, Q.BÃ¬nh Tháº¡nh, TP.HCM', 2, 'PLATINUM VIP', 2450, 125000000.00),
(3, 'Pháº¡m HoÃ ng My', 'hoangmy.pham@hotmail.com', '$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', '0912345678', 'Villa Golden River Aqua 1, Q.1, TP.HCM', 2, 'GOLD VIP', 1350, 68500000.00),
(4, 'Tráº§n ÄÃ¬nh Trá»ng', 'trong.tran@outlook.com', '$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', '0933112233', 'Khu ÄÃ´ Thá»‹ Sala, TP.Thá»§ Äá»©c, TP.HCM', 2, 'SILVER VIP', 450, 24000000.00),
(5, 'LÃª Báº£o Long', 'long.le@gmail.com', '$2b$10$wB9L1yX50vHsqJ9lK8u2eO8XWp.vC7/U.BwQ58G78Z1jZg1cZk1kO', '0977665544', 'Khu Biá»‡t Thá»± Tháº£o Äiá»n, Q.2, TP.HCM', 2, 'SILVER VIP', 250, 12500000.00)
ON CONFLICT (id) DO NOTHING;

-- 3. ThÃªm 5 Danh má»¥c sáº£n pháº©m thá»i trang xa xá»‰
INSERT INTO categories (id, name, slug, description) VALUES
(1, 'Ão Vest & Blazer', 'vest-blazer', 'Bá»™ sÆ°u táº­p Ã¡o vest vÃ  blazer tailored may Ä‘o chuáº©n ChÃ¢u Ã‚u cho phong cÃ¡ch thÆ°á»£ng lÆ°u'),
(2, 'VÃ¡y & Äáº§m Dáº¡ Há»™i', 'vay-dam', 'Äáº§m lá»¥a tÆ¡ táº±m, Ä‘áº§m dáº¡ há»™i sang trá»ng kiÃªu sa Ä‘Ã­nh Ä‘Ã¡ quÃ½ thá»§ cÃ´ng'),
(3, 'Ão KhoÃ¡c Thu ÄÃ´ng', 'ao-khoac', 'Ão khoÃ¡c dáº¡ mÄƒng-tÃ´, Ã¡o choÃ ng len Cashmere áº¥m Ã¡p vÃ  Ä‘áº³ng cáº¥p'),
(4, 'TÃºi XÃ¡ch Da Cao Cáº¥p', 'tui-xach', 'TÃºi xÃ¡ch da bÃ² thuá»™c Ã, da Ä‘Ã  Ä‘iá»ƒu vÃ  vÃ­ cáº§m tay khÃ¢u tay tinh xáº£o'),
(5, 'GiÃ y & Phá»¥ Kiá»‡n', 'giay-phu-kien', 'Boots da bÃ², Loafers da bÃª cao cáº¥p vÃ  phá»¥ kiá»‡n trang sá»©c máº¡ vÃ ng 18K')
ON CONFLICT (id) DO NOTHING;

-- 4. ThÃªm 20 Sáº£n pháº©m Ä‘áº·c trÆ°ng (4 sáº£n pháº©m má»—i danh má»¥c)
INSERT INTO products (id, name, slug, description, category_id, tag) VALUES
-- Danh má»¥c 1: Ão Vest & Blazer
(1, 'Double-Breasted Tailored Suit', 'double-breasted-tailored-suit', 'Ão Vest may Ä‘o Ä‘á»™c báº£n tá»« len Cashmere nháº­p kháº©u Ã. Thiáº¿t káº¿ Double-Breasted mang Ä‘áº¿n diá»‡n máº¡o quyá»n lá»±c chuáº©n phom ChÃ¢u Ã‚u.', 1, 'NEW ARRIVAL'),
(2, 'Black Blazer & High Boots Set', 'black-blazer-high-boots-set', 'Bá»™ Blazer Ä‘en huyá»n bÃ­ phá»‘i cÃ¹ng boots cá»• cao hiá»‡n Ä‘áº¡i. Äiá»ƒm nháº¥n chiáº¿t eo thon gá»n vÃ  Ä‘Æ°á»ng cáº¯t may thá»§ cÃ´ng tinh xáº£o.', 1, 'BESTSELLER'),
(3, 'Royal Cashmere Velvet Tuxedo', 'royal-cashmere-velvet-tuxedo', 'Tuxedo nhung cao cáº¥p phá»‘i ve Ã¡o lá»¥a satin bÃ³ng. Trang phá»¥c hoÃ n háº£o cho cÃ¡c Ä‘Ãªm dáº¡ tiá»‡c Black Tie quÃ½ phÃ¡i.', 1, 'EXCLUSIVE'),
(4, 'Italian Wool Tailored Blazer', 'italian-wool-tailored-blazer', 'Blazer may thá»§ cÃ´ng tá»« len cá»«u Ã cao cáº¥p. Phom dÃ¡ng quyá»n lá»±c dÃ nh riÃªng cho quÃ½ cÃ´ cÃ´ng sá»Ÿ thÆ°á»£ng lÆ°u.', 1, 'NEW ARRIVAL'),

-- Danh má»¥c 2: VÃ¡y & Äáº§m Dáº¡ Há»™i
(5, 'Minimalist Silk Trench Dress', 'minimalist-silk-trench-dress', 'Äáº§m dáº¡ há»™i phong cÃ¡ch Trench Dress may tá»« lá»¥a tÆ¡ táº±m nguyÃªn cháº¥t vá»›i gam mÃ u thanh lá»‹ch tÃ´n vinh tháº§n thÃ¡i kiÃªu sa.', 2, 'BESTSELLER'),
(6, 'Auralia Emerald Velvet Gown', 'auralia-emerald-velvet-gown', 'Äáº§m dáº¡ há»™i cháº¥t liá»‡u nhung Ä‘á» tuyá»n quyáº¿n rÅ©. ÄÆ°á»ng xáº» tÃ  quyáº¿n rÅ© Ä‘Ã­nh káº¿t Ä‘Ã¡ Swarovsky thá»§ cÃ´ng láº¥p lÃ¡nh.', 2, 'LIMITED'),
(7, 'Midnight Satin Evening Gown', 'midnight-satin-evening-gown', 'Äáº§m satin xanh Ä‘Ãªm dáº¡ tiá»‡c Haute Couture vá»›i thiáº¿t káº¿ tÃ  vÃ¡y dÃ i lá»™ng láº«y vÃ  chi tiáº¿t há»Ÿ lÆ°ng thanh thoÃ¡t.', 2, 'EXCLUSIVE'),
(8, 'Chiffon Silk Cocktail Dress', 'chiffon-silk-cocktail-dress', 'Äáº§m cocktail lá»¥a Chiffon dáº­p ly má»m máº¡i, uyá»ƒn chuyá»ƒn theo tá»«ng bÆ°á»›c chÃ¢n trong cÃ¡c buá»•i tiá»‡c gala nháº¹ nhÃ ng.', 2, 'NEW ARRIVAL'),

-- Danh má»¥c 3: Ão KhoÃ¡c Thu ÄÃ´ng
(9, 'Oversized Cashmere Wool Sweater', 'oversized-cashmere-wool-sweater', 'Ão len dÃ¡ng rá»™ng dá»‡t tá»« 100% sá»£i Cashmere nguyÃªn cháº¥t siÃªu nháº¹, giá»¯ áº¥m vÆ°á»£t trá»™i trong mÃ¹a Ä‘Ã´ng láº¡nh giÃ¡.', 3, 'NEW ARRIVAL'),
(10, 'Midnight Navy Tailored Jacket', 'midnight-navy-tailored-jacket', 'Ão khoÃ¡c dáº¡ ngáº¯n tÃ´ng mÃ u Navy hoÃ ng gia chá»‘ng nhÄƒn vÃ  chá»‘ng giÃ³ tuyá»‡t Ä‘á»‘i cho cÃ¡c chuyáº¿n cÃ´ng du quá»‘c táº¿.', 3, 'BESTSELLER'),
(11, 'Alpine Cashmere Trench Coat', 'alpine-cashmere-trench-coat', 'Ão khoÃ¡c dáº¡ MÄƒng-tÃ´ dÃ¡ng dÃ i hai hÃ ng khuy kinh Ä‘iá»ƒn, Ä‘ai tháº¯t eo da bÃ² thuá»™c tÃ´n trá»n vÃ³c dÃ¡ng thanh thoÃ¡t.', 3, 'LIMITED'),
(12, 'Double-Faced Wool Long Coat', 'double-faced-wool-long-coat', 'Ão khoÃ¡c dáº¡ hai máº·t khÃ¢u tay khÃ´ng Ä‘Æ°á»ng may lá»™, tÃ´n vinh ká»¹ thuáº­t thá»§ cÃ´ng báº­c tháº§y cá»§a thá»£ may ChÃ¢u Ã‚u.', 3, 'EXCLUSIVE'),

-- Danh má»¥c 4: TÃºi XÃ¡ch Da Cao Cáº¥p
(13, 'Heritage Tan Leather Handbag', 'heritage-tan-leather-handbag', 'TÃºi xÃ¡ch da thuá»™c tháº£o má»™c mÃ u nÃ¢u di sáº£n. KhÃ³a xoay kim loáº¡i máº¡ vÃ ng 18K khÃ¢u tay chá»‰ sÃ¡p tiÃªu chuáº©n Atelier Ã.', 4, 'BESTSELLER'),
(14, 'Monogram Ostrich Leather Tote', 'monogram-ostrich-leather-tote', 'TÃºi Tote da Ä‘Ã  Ä‘iá»ƒu tá»± nhiÃªn kháº¯c há»a tiáº¿t Monogram Ä‘á»™c quyá»n, ngÄƒn chá»©a rá»™ng rÃ£i bá»c da nhung Ãªm Ã¡i.', 4, 'LIMITED'),
(15, 'Auralia Mini Flap Crossbody Bag', 'auralia-mini-flap-crossbody-bag', 'TÃºi Ä‘eo chÃ©o náº¯p gáº­p cá»¡ nhá» thanh lá»‹ch vá»›i dÃ¢y Ä‘eo kim loáº¡i phá»‘i da má»m, lÃ½ tÆ°á»Ÿng cho dáº¡ tiá»‡c nháº¹ nhÃ ng.', 4, 'NEW ARRIVAL'),
(16, 'Crocodile Embossed Clutch', 'crocodile-embossed-clutch', 'VÃ­ cáº§m tay Clutch dáº­p vÃ¢n cÃ¡ sáº¥u bÃ³ng báº©y, phom dÃ¡ng cá»©ng cÃ¡p giá»¯ trá»n phong thÃ¡i quyá»n lá»±c trÃªn tháº£m Ä‘á».', 4, 'EXCLUSIVE'),

-- Danh má»¥c 5: GiÃ y & Phá»¥ Kiá»‡n
(17, 'Royale Gold Buckle Boots', 'royale-gold-buckle-boots', 'Boots da bÃ² cao cá»• mÅ©i nhá»n kiÃªu hÃ£nh vá»›i Ä‘iá»ƒm nháº¥n khÃ³a kim loáº¡i máº¡ vÃ ng 18K vÃ  Ä‘áº¿ cao su chá»‘ng trÆ°á»£t.', 5, 'BESTSELLER'),
(18, 'Handcrafted Calfskin Loafers', 'handcrafted-calfskin-loafers', 'GiÃ y Loafer may thá»§ cÃ´ng tá»« da bÃª nguyÃªn táº¥m mÃ u Ä‘en bÃ³ng, cáº¥u trÃºc Ä‘áº¿ may Goodyear Welted bá»n bá»‰ vÄ©nh cá»­u.', 5, 'NEW ARRIVAL'),
(19, '18K Gold Plated Silk Scarf Ring', '18k-gold-plated-silk-scarf-ring', 'Nháº«n cÃ i khÄƒn lá»¥a máº¡ vÃ ng 18K Ä‘Ã­nh Ä‘Ã¡ quÃ½ tinh táº¿, mÃ³n phá»¥ kiá»‡n hoÃ n háº£o nÃ¢ng táº§m trang phá»¥c dáº¡ há»™i.', 5, 'EXCLUSIVE'),
(20, 'Classic Leather Stiletto Heels', 'classic-leather-stiletto-heels', 'GiÃ y cao gÃ³t 9cm da thuá»™c bÃ³ng kiÃªu ká»³, thiáº¿t káº¿ Ä‘áº¿ giÃ y Ä‘á» táº¡o Ä‘iá»ƒm nháº¥n quyáº¿n rÅ© trong tá»«ng bÆ°á»›c sáº£i.', 5, 'BESTSELLER'),

-- Danh má»¥c 1 bá»• sung (IDs 21-26)
(21, 'Ivory Satin Peak-Lapel Blazer', 'ivory-satin-peak-lapel-blazer', 'Ão Blazer lá»¥a satin mÃ u ngÃ  vá»›i thiáº¿t káº¿ ve nhá»n Peak-Lapel hoÃ ng gia, mang láº¡i váº» thanh lá»‹ch vÃ  quyá»n quÃ½ tuyá»‡t Ä‘á»‘i.', 1, 'NEW ARRIVAL'),
(22, 'Midnight Navy Pinstripe Suit', 'midnight-navy-pinstripe-suit', 'Bá»™ Suit káº» sá»c Pinstripe xanh navy cá»• Ä‘iá»ƒn, may tá»« sá»£i lÃ´ng cá»«u Merino Super 150s má»m mÆ°á»£t cho quÃ½ Ã´ng thÃ nh Ä‘áº¡t.', 1, 'EXCLUSIVE'),
(23, 'Burgundy Velvet Evening Tuxedo', 'burgundy-velvet-evening-tuxedo', 'Tuxedo nhung Ä‘á» rÆ°á»£u vang Burgundy quÃ½ phÃ¡i, phá»‘i ve sam cá»• Ä‘iá»ƒn bá»c lá»¥a Ä‘en huyá»n thoáº¡i cho Ä‘Ãªm dáº¡ tiá»‡c gala.', 1, 'LIMITED'),
(24, 'Double-Breasted Houndstooth Blazer', 'double-breasted-houndstooth-blazer', 'Ão Blazer há»a tiáº¿t nanh sÃ³i Houndstooth Ä‘en tráº¯ng kinh Ä‘iá»ƒn, thiáº¿t káº¿ 6 khuy Ä‘Ã´i tÃ´n dÃ¡ng chuáº©n phom ChÃ¢u Ã‚u.', 1, 'BESTSELLER'),
(25, 'Charcoal Grey Virgin Wool Suit', 'charcoal-grey-virgin-wool-suit', 'Bá»™ Suit mÃ u xÃ¡m than lá»‹ch lÃ£m dá»‡t tá»« 100% Virgin Wool nháº­p kháº©u vÃ¹ng Biella nÆ°á»›c Ã, chá»‘ng nhÄƒn vÃ  thoÃ¡ng khÃ­ tá»‘i Æ°u.', 1, 'NEW ARRIVAL'),
(26, 'Emerald Silk Jacquard Tuxedo', 'emerald-silk-jacquard-tuxedo', 'Ão Tuxedo gáº¥m lá»¥a Jacquard mÃ u ngá»c lá»¥c báº£o dá»‡t ná»•i hoa vÄƒn hoÃ ng gia, kháº³ng Ä‘á»‹nh Ä‘áº³ng cáº¥p xa xá»‰ táº¡i cÃ¡c sá»± kiá»‡n thÆ°á»£ng lÆ°u.', 1, 'EXCLUSIVE'),

-- Danh má»¥c 2 bá»• sung (IDs 27-32)
(27, 'Royal Scarlet Silk Mermaid Gown', 'royal-scarlet-silk-mermaid-gown', 'Äáº§m dáº¡ há»™i Ä‘uÃ´i cÃ¡ mÃ u Ä‘á» Scarlet lá»™ng láº«y báº±ng lá»¥a Satin Duchesse, tÃ  vÃ¡y xÃ²e tá»± nhiÃªn tÃ´n trá»n Ä‘Æ°á»ng cong quyáº¿n rÅ©.', 2, 'LIMITED'),
(28, 'Champagne Crystal PlissÃ© Dress', 'champagne-crystal-plisse-dress', 'Äáº§m dáº¡ tiá»‡c mÃ u Champagne dáº­p ly PlissÃ© Ä‘Ã­nh káº¿t pha lÃª Swarovski thá»§ cÃ´ng quanh cá»• Ã¡o vÃ  eo, tá»a sÃ¡ng kiÃªu sa.', 2, 'BESTSELLER'),
(29, 'Noir One-Shoulder Crepe Gown', 'noir-one-shoulder-crepe-gown', 'Äáº§m dáº¡ há»™i lá»‡ch vai mÃ u Ä‘en tuyá»n Noir may tá»« lá»¥a Crepe cao cáº¥p cá»§a PhÃ¡p, Ä‘iá»ƒm nháº¥n xáº» tÃ  cao kiÃªu ká»³ vÃ  bÃ­ áº©n.', 2, 'NEW ARRIVAL'),
(30, 'Sapphire Blue Off-Shoulder Gown', 'sapphire-blue-off-shoulder-gown', 'Äáº§m dáº¡ tiá»‡c trá»… vai xanh ngá»c Sapphire lá»™ng láº«y, cháº¥t liá»‡u lá»¥a Mikado dÃ y dáº·n Ä‘á»©ng phom táº¡o váº» uy quyá»n quÃ½ phÃ¡i.', 2, 'EXCLUSIVE'),
(31, 'Pearl White Backless Silk Dress', 'pearl-white-backless-silk-dress', 'Äáº§m lá»¥a tráº¯ng ngá»c trai há»Ÿ lÆ°ng chá»¯ V quyáº¿n rÅ©, thiáº¿t káº¿ tá»‘i giáº£n thanh lá»‹ch vÆ°á»£t thá»i gian cho nhá»¯ng buá»•i tiá»‡c tá»‘i sang trá»ng.', 2, 'BESTSELLER'),
(32, 'Rose Gold Metallic Pleated Gown', 'rose-gold-metallic-pleated-gown', 'Äáº§m dáº¡ há»™i Ã¡nh kim vÃ ng há»“ng Rose Gold dáº­p ly toÃ n thÃ¢n láº¥p lÃ¡nh dÆ°á»›i Ã¡nh Ä‘Ã¨n vÅ© há»™i, tÃ´n vinh tháº§n thÃ¡i ná»¯ vÆ°Æ¡ng.', 2, 'LIMITED'),

-- Danh má»¥c 3 bá»• sung (IDs 33-38)
(33, 'Camel Belted Wool Wrap Coat', 'camel-belted-wool-wrap-coat', 'Ão khoÃ¡c dáº¡ tháº¯t Ä‘ai mÃ u nÃ¢u Camel kinh Ä‘iá»ƒn, dá»‡t tá»« len lÃ´ng cá»«u nguyÃªn cháº¥t giá»¯ áº¥m hoÃ n háº£o vá»›i phom dÃ¡ng má»m máº¡i quÃ½ phÃ¡i.', 3, 'BESTSELLER'),
(34, 'Oatmeal Cashmere Turtleneck Poncho', 'oatmeal-cashmere-turtleneck-poncho', 'Ão choÃ ng Poncho cá»• lá» mÃ u yáº¿n máº¡ch Oatmeal Ä‘an tá»« 100% Cashmere MÃ´ng Cá»• siÃªu nháº¹, táº¡o nÃ©t phÃ³ng khoÃ¡ng Ä‘áº§y thÆ°á»£ng lÆ°u.', 3, 'NEW ARRIVAL'),
(35, 'Black Shearling Leather Biker Jacket', 'black-shearling-leather-biker-jacket', 'Ão khoÃ¡c da cá»«u lÃ³t lÃ´ng Shearling cao cáº¥p mÃ u Ä‘en bÃ³ng, thiáº¿t káº¿ Biker cÃ¡ tÃ­nh giá»¯ áº¥m tuyá»‡t Ä‘á»‘i trong mÃ¹a bÄƒng giÃ¡.', 3, 'EXCLUSIVE'),
(36, 'Houndstooth Wool Trench Coat', 'houndstooth-wool-trench-coat', 'Ão mÄƒng tÃ´ dáº¡ há»a tiáº¿t nanh sÃ³i Houndstooth dÃ¡ng dÃ i hai hÃ ng khuy, ve Ã¡o báº£n to sang trá»ng chuáº©n phong cÃ¡ch quÃ½ tá»™c Anh Quá»‘c.', 3, 'NEW ARRIVAL'),
(37, 'Monochrome Quilted Down Parka', 'monochrome-quilted-down-parka', 'Ão phao lÃ´ng vÅ© ngá»—ng tráº¯ng dÃ¡ng dÃ i phong cÃ¡ch Monochrome siÃªu nháº¹, chá»‘ng giÃ³ vÃ  chá»‘ng nÆ°á»›c tá»‘i Æ°u cho cÃ¡c chuyáº¿n du lá»‹ch tuyáº¿t.', 3, 'BESTSELLER'),
(38, 'Ivory Double-Breasted Peacoat', 'ivory-double-breasted-peacoat', 'Ão khoÃ¡c Peacoat dáº¡ ngáº¯n mÃ u ngÃ  Ivory hai hÃ ng khuy máº¡ vÃ ng, mang láº¡i váº» tráº» trung, nÄƒng Ä‘á»™ng nhÆ°ng khÃ´ng kÃ©m pháº§n Ä‘áº³ng cáº¥p.', 3, 'LIMITED'),

-- Danh má»¥c 4 bá»• sung (IDs 39-44)
(39, 'Burgundy Croc-Effect Kelly Bag', 'burgundy-croc-effect-kelly-bag', 'TÃºi xÃ¡ch phom dÃ¡ng Kelly mÃ u Ä‘á» rÆ°á»£u vang dáº­p vÃ¢n cÃ¡ sáº¥u bÃ³ng má», quai xÃ¡ch tay cá»©ng cÃ¡p cÃ¹ng khÃ³a xoay kim loáº¡i máº¡ vÃ ng 18K.', 4, 'LIMITED'),
(40, 'Noir Quilted Lambskin Flap Bag', 'noir-quilted-lambskin-flap-bag', 'TÃºi Ä‘eo chÃ©o náº¯p gáº­p cháº§n bÃ´ng quáº£ trÃ¡m da cá»«u non Lambskin siÃªu má»m, dÃ¢y xÃ­ch luá»“n da kim loáº¡i vÃ ng sang trá»ng vÆ°á»£t thá»i gian.', 4, 'BESTSELLER'),
(41, 'Taupe Grained Calfskin Tote', 'taupe-grained-calfskin-tote', 'TÃºi Tote da bÃª háº¡t mÃ u xÃ¡m Taupe thanh lá»‹ch, ngÄƒn chá»©a rá»™ng Ä‘á»±ng vá»«a laptop 14 inch, hoÃ n háº£o cho quÃ½ cÃ´ cÃ´ng sá»Ÿ báº­n rá»™n.', 4, 'NEW ARRIVAL'),
(42, 'Emerald Velvet Evening MinaudiÃ¨re', 'emerald-velvet-evening-minaudiere', 'VÃ­ dáº¡ tiá»‡c MinaudiÃ¨re hÃ¬nh há»™p bá»c nhung ngá»c lá»¥c báº£o viá»n kim loáº¡i máº¡ vÃ ng Ä‘Ã­nh Ä‘Ã¡, phá»¥ kiá»‡n tháº£m Ä‘á» hoÃ n má»¹ cho quÃ½ bÃ .', 4, 'EXCLUSIVE'),
(43, 'Caramel Saddle Leather Shoulder Bag', 'caramel-saddle-leather-shoulder-bag', 'TÃºi Ä‘eo vai phom yÃªn ngá»±a Saddle mÃ u nÃ¢u Caramel cá»• Ä‘iá»ƒn, Ä‘Æ°á»ng chá»‰ viá»n khÃ¢u tay thá»§ cÃ´ng báº±ng sÃ¡p ong bá»n bá»‰ trá»n Ä‘á»i.', 4, 'NEW ARRIVAL'),
(44, 'Ivory Lizard-Embossed Baguette', 'ivory-lizard-embossed-baguette', 'TÃºi káº¹p nÃ¡ch Baguette da dáº­p vÃ¢n ká»³ Ä‘Ã  mÃ u tráº¯ng ngÃ  Ivory tinh táº¿, phong cÃ¡ch Y2K thá»i thÆ°á»£ng káº¿t há»£p nÃ©t cá»• Ä‘iá»ƒn Haute Couture.', 4, 'BESTSELLER'),

-- Danh má»¥c 5 bá»• sung (IDs 45-50)
(45, 'Crystal Embellished Satin Pumps', 'crystal-embellished-satin-pumps', 'GiÃ y cao gÃ³t 8cm lá»¥a satin Ä‘Ã­nh cÃ i bÃ´ng hoa pha lÃª láº¥p lÃ¡nh á»Ÿ mÅ©i giÃ y, kiá»‡t tÃ¡c giÃ y cÆ°á»›i vÃ  dáº¡ tiá»‡c hoÃ ng gia.', 5, 'LIMITED'),
(46, 'Cognac Chelsea Boots Calfskin', 'cognac-chelsea-boots-calfskin', 'GiÃ y bá»‘t Chelsea da bÃª mÃ u nÃ¢u Cognac may thá»§ cÃ´ng, thun co giÃ£n hai bÃªn tiá»‡n lá»£i cÃ¹ng Ä‘áº¿ cao su Ä‘Ãºc nguyÃªn khá»‘i chá»‘ng trÆ°á»£t.', 5, 'BESTSELLER'),
(47, '24K Gold Monogram Silk Scarf', '24k-gold-monogram-silk-scarf', 'KhÄƒn choÃ ng lá»¥a tÆ¡ táº±m dá»‡t tay 90x90cm in há»a tiáº¿t Monogram dÃ¡t Ã¡nh kim vÃ ng 24K, viá»n khÄƒn cuá»™n mÃ©p thá»§ cÃ´ng tinh táº¿.', 5, 'NEW ARRIVAL'),
(48, 'Black Suede Knee-High Boots', 'black-suede-knee-high-boots', 'GiÃ y bá»‘t da lá»™n cá»• cao dÆ°á»›i Ä‘áº§u gá»‘i mÃ u Ä‘en tuyá»n, gÃ³t trá»¥ 7cm vá»¯ng chÃ£i tÃ´n Ä‘Ã´i chÃ¢n thon dÃ i quyáº¿n rÅ© trong mÃ¹a lá»… há»™i.', 5, 'EXCLUSIVE'),
(49, 'Bespoke 18K Gold Cufflinks Pair', 'bespoke-18k-gold-cufflinks-pair', 'Cáº·p khuy mÄƒng sÃ©t máº¡ vÃ ng 18K kháº£m xÃ  cá»« tá»± nhiÃªn cháº¡m kháº¯c logo AURALIÃˆ Ä‘á»™c báº£n, máº£nh ghÃ©p hoÃ n háº£o cho Ã¡o sÆ¡ mi may Ä‘o.', 5, 'NEW ARRIVAL'),
(50, 'Burgundy Patent Strappy Sandals', 'burgundy-patent-strappy-sandals', 'Sandal cao gÃ³t 9cm quai máº£nh da bÃ³ng mÃ u Ä‘á» máº­n Burgundy, tÃ´n vinh Ä‘Ã´i bÃ n chÃ¢n ngá»c ngÃ  trong cÃ¡c Ä‘Ãªm tiá»‡c mÃ¹a hÃ¨ vÃ  thu Ä‘Ã´ng.', 5, 'BESTSELLER')
ON CONFLICT (id) DO NOTHING;

-- 5. ThÃªm Biáº¿n thá»ƒ sáº£n pháº©m (Size, Color, Tá»“n kho, SKU)
INSERT INTO product_variants (id, product_id, size, color, stock_quantity, variant_price, sku) VALUES
(1, 1, 'S', 'Äen Tuyá»n (Jet Black)', 8, 12500000.00, 'AUR-SUIT-S-BK'),
(2, 1, 'M', 'Äen Tuyá»n (Jet Black)', 15, 12500000.00, 'AUR-SUIT-M-BK'),
(3, 1, 'L', 'Äen Tuyá»n (Jet Black)', 10, 12500000.00, 'AUR-SUIT-L-BK'),
(4, 1, 'M', 'VÃ ng HoÃ ng Gia (Royal Gold)', 6, 12500000.00, 'AUR-SUIT-M-GD'),
(5, 5, 'S', 'Tráº¯ng Lá»¥a (Silk White)', 6, 18900000.00, 'AUR-DRESS-S-WH'),
(6, 5, 'M', 'Tráº¯ng Lá»¥a (Silk White)', 8, 18900000.00, 'AUR-DRESS-M-WH'),
(7, 5, 'L', 'Äá» Ruby (Ruby Red)', 5, 18900000.00, 'AUR-DRESS-L-RD'),
(8, 11, 'M', 'NÃ¢u Láº¡c ÄÃ  (Camel)', 7, 22800000.00, 'AUR-COAT-M-CM'),
(9, 13, 'FreeSize', 'NÃ¢u Di Sáº£n (Heritage Tan)', 12, 24000000.00, 'AUR-BAG-FS-TN'),
(10, 13, 'FreeSize', 'Äen Tuyá»n (Jet Black)', 8, 24000000.00, 'AUR-BAG-FS-BK'),
(11, 17, '37', 'Äen Tuyá»n (Jet Black)', 6, 15800000.00, 'AUR-BOOTS-37-BK'),
(12, 17, '38', 'Äen Tuyá»n (Jet Black)', 9, 15800000.00, 'AUR-BOOTS-38-BK'),
(13, 17, '39', 'Äen Tuyá»n (Jet Black)', 5, 15800000.00, 'AUR-BOOTS-39-BK')
ON CONFLICT (id) DO NOTHING;

-- Giá biến thể theo size; không dùng giá tổng ở bảng products.
UPDATE product_variants
SET variant_price = variant_price + CASE
  WHEN size ~ '^[0-9]+$' THEN (CAST(size AS INTEGER) - 36) * 20000
  WHEN UPPER(TRIM(size)) IN ('S', 'XS', 'FREESIZE', 'ONE SIZE') THEN 0
  WHEN UPPER(TRIM(size)) IN ('M', 'MEDIUM') THEN 20000
  WHEN UPPER(TRIM(size)) IN ('L', 'LARGE') THEN 40000
  WHEN UPPER(TRIM(size)) IN ('XL', 'XXL', 'XXXL') THEN 60000
  ELSE 0
END;

-- 6. ThÃªm HÃ¬nh áº¢nh Sáº£n Pháº©m (Product Images Gallery)
INSERT INTO product_images (id, product_id, image_url, is_thumbnail) VALUES
(1, 1, 'assets/card_1.jpg', TRUE),
(2, 2, 'assets/card_5.jpg', TRUE),
(3, 3, 'assets/card_1.jpg', TRUE),
(4, 5, 'assets/card_2.jpg', TRUE),
(5, 9, 'assets/card_3.jpg', TRUE),
(6, 10, 'assets/card_6.jpg', TRUE),
(7, 13, 'assets/card_4.jpg', TRUE),
(8, 17, 'assets/card_5.jpg', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 7. ThÃªm ÄÆ¡n HÃ ng Máº«u (Orders tá»« Admin Dashboard & KhÃ¡ch VIP)
INSERT INTO orders (id, user_id, order_code, total_amount, discount_amount, shipping_fee, shipping_address, phone_number, payment_method, payment_status, tracking_code, status, created_at) VALUES
(1, 2, 'AUR-2026-992', 18900000.00, 3000000.00, 0, 'CÄƒn há»™ 45.02, ThÃ¡p Landmark 81, Q.BÃ¬nh Tháº¡nh, TP.HCM', '0908888999', 'SEPAY_QR', 'PAID', 'GHN-VN-99210088', 'SHIPPED', CURRENT_TIMESTAMP - INTERVAL '2 days'),
(2, 3, 'AUR-2026-781', 18900000.00, 0, 0, 'Villa Golden River Aqua 1, Q.1, TP.HCM', '0912345678', 'SEPAY_QR', 'PAID', 'VNPOST-77123991', 'COMPLETED', CURRENT_TIMESTAMP - INTERVAL '5 days'),
(3, 4, 'AUR-2026-554', 25000000.00, 1000000.00, 0, 'Khu ÄÃ´ Thá»‹ Sala, TP.Thá»§ Äá»©c, TP.HCM', '0933112233', 'SEPAY_QR', 'PAID', 'GHN-VN-55409122', 'PROCESSING', CURRENT_TIMESTAMP - INTERVAL '1 days'),
(4, 5, 'AUR-2026-102', 12500000.00, 0, 0, 'Khu Biá»‡t Thá»± Tháº£o Äiá»n, Q.2, TP.HCM', '0977665544', 'COD', 'UNPAID', 'GHN-VN-10287411', 'PENDING', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

-- 8. ThÃªm Chi Tiáº¿t ÄÆ¡n HÃ ng (Order Items)
INSERT INTO order_items (id, order_id, variant_id, quantity, price) VALUES
(1, 1, 5, 1, 18900000.00), -- Minimalist Silk Trench Dress
(2, 2, 8, 1, 18900000.00), -- Alpine Cashmere Trench Coat
(3, 3, 9, 1, 24000000.00), -- Heritage Tan Leather Handbag
(4, 4, 2, 1, 12500000.00)  -- Double-Breasted Tailored Suit
ON CONFLICT (id) DO NOTHING;

-- 9. ThÃªm MÃ£ Giáº£m GiÃ¡ VIP (Coupons & Vouchers)
INSERT INTO coupons (id, code, discount_type, discount_value, min_order_amount, max_discount_amount, usage_limit, used_count, expiry_date, is_active) VALUES
(1, 'AURALIE2026', 'PERCENT', 20, 10000000.00, 3000000.00, 100, 14, CURRENT_TIMESTAMP + INTERVAL '180 days', TRUE),
(2, 'WELCOME10', 'PERCENT', 10, 0, 1000000.00, 500, 48, CURRENT_TIMESTAMP + INTERVAL '90 days', TRUE),
(3, 'FREESHIPLUX', 'FIXED', 100000.00, 5000000.00, 100000.00, 200, 29, CURRENT_TIMESTAMP + INTERVAL '365 days', TRUE),
(4, 'VIPPLATINUM', 'PERCENT', 25, 15000000.00, 5000000.00, 50, 8, CURRENT_TIMESTAMP + INTERVAL '365 days', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 10. ThÃªm ÄÃ¡nh GiÃ¡ KhÃ¡ch HÃ ng (Product Reviews kÃ¨m Admin Reply)
INSERT INTO product_reviews (id, product_id, user_name, user_email, rating, comment, variant_info, image_url, admin_reply, is_verified_buyer, created_at) VALUES
(1, 1, 'Nguyá»…n ThÃ nh Trung', 'trung.nguyen@gmail.com', 5, 'Ão vest may phom ráº¥t chuáº©n, máº·c lÃªn Ä‘á»©ng dÃ¡ng vÃ  cá»±c ká»³ tÃ´n vai. Váº£i len Cashmere má»m má»‹n, máº·c thoÃ¡ng mÃ¡t khÃ´ng lo bá»‹ nÃ³ng. ÄÃ³ng gÃ³i chá»‰n chu cÃ³ mÃ³c treo da xa xá»‰.', 'MÃ u: Äen Tuyá»n | KÃ­ch cá»¡: M', 'assets/card_1.jpg', 'AURALIÃˆ chÃ¢n thÃ nh cáº£m Æ¡n anh Trung Ä‘Ã£ tin chá»n dÃ²ng sáº£n pháº©m may Ä‘o thá»§ cÃ´ng. ChÃºc anh luÃ´n phong Ä‘á»™ vÃ  thÃ nh cÃ´ng!', TRUE, CURRENT_TIMESTAMP - INTERVAL '12 days'),
(2, 1, 'LÃª PhÆ°Æ¡ng Anh', 'phuonganh.le@yahoo.com', 5, 'Mua lÃ m quÃ  táº·ng sinh nháº­t cho sáº¿p. Sáº¿p ráº¥t khen cháº¥t liá»‡u vÃ  Ä‘Æ°á»ng kim mÅ©i chá»‰ tá»‰ má»‰. NhÃ¢n viÃªn CSKH AURALIÃˆ gá»i Ä‘iá»‡n tÆ° váº¥n size cá»±c ká»³ am hiá»ƒu thá»i trang.', 'MÃ u: Äen Tuyá»n | KÃ­ch cá»¡: S', NULL, 'AURALIÃˆ ráº¥t vinh háº¡nh Ä‘Æ°á»£c Ä‘á»“ng hÃ nh cÃ¹ng chá»‹ PhÆ°Æ¡ng Anh trong mÃ³n quÃ  Ä‘áº·c biá»‡t nÃ y!', TRUE, CURRENT_TIMESTAMP - INTERVAL '8 days'),
(3, 5, 'Pháº¡m HoÃ ng My', 'hoangmy.pham@hotmail.com', 5, 'Äáº§m lá»¥a sang trá»ng, xáº» tÃ  quyáº¿n rÅ© thÃ­ch há»£p Ä‘i dáº¡ tiá»‡c thÆ°á»£ng lÆ°u. Cháº¥t lá»¥a tÆ¡ táº±m má»m máº¡i nhÆ° lÃ n mÃ¢y, máº·c ráº¥t Ãªm da.', 'MÃ u: Tráº¯ng Lá»¥a | KÃ­ch cá»¡: S', 'assets/card_2.jpg', NULL, TRUE, CURRENT_TIMESTAMP - INTERVAL '5 days'),
(4, 13, 'Tráº§n ÄÃ¬nh Trá»ng', 'trong.tran@outlook.com', 5, 'TÃºi da thuá»™c thá»§ cÃ´ng mÃ u nÃ¢u ráº¥t sang trá»ng, khÃ³a kim loáº¡i máº¡ vÃ ng bÃ³ng báº©y khÃ´ng má»™t tÃ¬ váº¿t.', 'MÃ u: NÃ¢u Di Sáº£n | KÃ­ch cá»¡: FreeSize', 'assets/card_4.jpg', 'Cáº£m Æ¡n anh Trá»ng Ä‘Ã£ dÃ nh lá»i khen ngá»£i cho tay nghá» cháº¿ tÃ¡c tá»« cÃ¡c nghá»‡ nhÃ¢n Atelier Ã cá»§a AURALIÃˆ!', TRUE, CURRENT_TIMESTAMP - INTERVAL '3 days'),
(5, 17, 'Nguyá»…n Thanh VÃ¢n', 'thanhvan.nguyen@gmail.com', 5, 'Boots da bÃ² phom Ã´m chÃ¢n vá»«a váº·n, bÆ°á»›c Ä‘i ráº¥t Ãªm vÃ  tÃ´n dÃ¡ng. KhÃ³a vÃ ng 18K táº¡o Ä‘iá»ƒm nháº¥n kiÃªu sa tuyá»‡t Ä‘á»‰nh.', 'MÃ u: Äen Tuyá»n | KÃ­ch cá»¡: 38', 'assets/card_5.jpg', 'Cáº£m Æ¡n há»™i viÃªn Platinum Nguyá»…n Thanh VÃ¢n luÃ´n Ä‘á»“ng hÃ nh cÃ¹ng AURALIÃˆ!', TRUE, CURRENT_TIMESTAMP - INTERVAL '1 days')
ON CONFLICT (id) DO NOTHING;

-- 11. ThÃªm Danh SÃ¡ch YÃªu ThÃ­ch (Wishlists)
INSERT INTO wishlists (id, user_id, product_id, created_at) VALUES
(1, 2, 1, CURRENT_TIMESTAMP),
(2, 2, 5, CURRENT_TIMESTAMP),
(3, 3, 13, CURRENT_TIMESTAMP),
(4, 3, 17, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

-- 12. ThÃªm ToÃ n Bá»™ 6 BÃ i Viáº¿t Táº¡p ChÃ­ AURALIÃˆ Gazette (Blogs tá»« blog.html)
INSERT INTO blogs (id, title, slug, category, summary, content, cover_image, author_name) VALUES
(1, 'AURALIÃˆ Autumn Runway 2026: TuyÃªn NgÃ´n KhÃ¡i Niá»‡m "Power Dressing" Hiá»‡n Äáº¡i', 'auralie-autumn-runway-2026-power-dressing', 'XU HÆ¯á»šNG', 'Bá»™ sÆ°u táº­p Thu ÄÃ´ng 2026 Ä‘Ã¡nh dáº¥u sá»± lÃªn ngÃ´i cá»§a phom dÃ¡ng cáº¯t may kiáº¿n trÃºc Double-Breasted káº¿t há»£p lá»¥a tÆ¡ táº±m Mulberry thÆ°á»£ng háº¡ng.', 'Ná»™i dung chi tiáº¿t bÃ i viáº¿t phÃ¢n tÃ­ch táº§m nhÃ¬n Ä‘áº±ng sau nhá»¯ng náº¿p gáº¥p kiÃªu hÃ£nh cá»§a giÃ¡m Ä‘á»‘c sÃ¡ng táº¡o Elena VÅ©...', 'assets/card_1.jpg', 'Elena VÅ© (GiÃ¡m Äá»‘c SÃ¡ng Táº¡o)'),
(2, 'HÃ nh TrÃ¬nh Dá»‡t NÃªn Táº¥m Lá»¥a Mulberry 100% Báº£o Váº­t AURALIÃˆ', 'hanh-trinh-det-lua-mulberry-100', 'NGHá»† THUáº¬T Cáº®T MAY', 'KhÃ¡m phÃ¡ xÆ°á»Ÿng dá»‡t thá»§ cÃ´ng lÃ¢u Ä‘á»i táº¡i Ã, nÆ¡i má»—i sá»£i tÆ¡ táº±m Ä‘á»u Ä‘Æ°á»£c tuyá»ƒn chá»n nghiÃªm ngáº·t qua 12 cÃ´ng Ä‘oáº¡n tá»‰ má»‰.', 'Táº¡i xÆ°á»Ÿng may Atelier AURALIÃˆ, má»—i táº¥m lá»¥a tÆ¡ táº±m nguyÃªn báº£n Ä‘Æ°á»£c dá»‡t theo máº­t Ä‘á»™ sá»£i vÃ ng Ä‘á»ƒ Ä‘áº¡t Ä‘Æ°á»£c Ä‘á»™ bÃ³ng má»‹n vÃ  rá»§ tá»± nhiÃªn vÄ©nh cá»­u...', 'assets/card_2.jpg', 'Nghá»‡ NhÃ¢n Dá»‡t Lá»¥a Atelier Ã'),
(3, '5 Quy Táº¯c VÃ ng Giá»¯ Äáº§m Lá»¥a Haute Couture LuÃ´n NhÆ° Má»›i', '5-quy-tac-vang-cham-soc-dam-lua', 'BÃ QUYáº¾T PHONG CÃCH', 'HÆ°á»›ng dáº«n giáº·t khÃ´ chuyÃªn sÃ¢u, phÆ°Æ¡ng phÃ¡p báº£o quáº£n trong tá»§ gá»— tuyáº¿t tÃ¹ng vÃ  cÃ¡ch lÃ  hÆ¡i nÆ°á»›c chuáº©n couture.', 'Äá»ƒ giá»¯ cho Ä‘áº§m lá»¥a luÃ´n giá»¯ Ä‘Æ°á»£c phom dÃ¡ng vÃ  sáº¯c thÃ¡i kiÃªu sa, quÃ½ khÃ¡ch cáº§n tuÃ¢n thá»§ viá»‡c giáº·t khÃ´ chuyÃªn dá»¥ng vÃ  trÃ¡nh tiáº¿p xÃºc trá»±c tiáº¿p Ã¡nh náº¯ng gay gáº¯t...', 'assets/card_3.jpg', 'ChuyÃªn Gia Phá»¥c Cháº¿ Y Phá»¥c AURALIÃˆ'),
(4, 'Nghá»‡ Thuáº­t Chá»n Phá»¥ Kiá»‡n Kim Loáº¡i Máº¡ VÃ ng NÃ¢ng Táº§m Suit CÃ´ng Sá»Ÿ', 'nghe-thuat-chon-phu-kien-ma-vang', 'XU HÆ¯á»šNG', 'Äiá»ƒm xuyáº¿t nÃºt gÃ i khÄƒn lá»¥a máº¡ vÃ ng 18K Ä‘á»ƒ táº¡o Ä‘iá»ƒm nháº¥n vá»«a thanh lá»‹ch vá»«a kháº³ng Ä‘á»‹nh gu tháº©m má»¹ tinh táº¿ cá»§a ná»¯ lÃ£nh Ä‘áº¡o.', 'Phá»¥ kiá»‡n kim loáº¡i máº¡ vÃ ng 18K khÃ´ng Ä‘Æ¡n thuáº§n lÃ  trang sá»©c, mÃ  lÃ  Ä‘iá»ƒm cÃ¢n báº±ng hoÃ n má»¹ cho nhá»¯ng bá»™ Ã¢u phá»¥c mang sáº¯c thÃ¡i tráº§m máº·c...', 'assets/card_4.jpg', 'Stylist Cao Cáº¥p AURALIÃˆ'),
(5, 'KhÃ¡m PhÃ¡ Lounge May Äo RiÃªng Cho ThÃ nh ViÃªn Platinum & Diamond', 'lounge-may-do-rieng-platinum-diamond', 'Äáº¶C QUYá»€N VIP', 'KhÃ´ng gian riÃªng tÆ° sang trá»ng vá»›i sá»± há»— trá»£ tá»« Stylist cÃ¡ nhÃ¢n vÃ  rÆ°á»£u Champagne MoÃ«t & Chandon thÆ°á»£ng háº¡ng.', 'Äáº·c quyá»n tráº£i nghiá»‡m khÃ´ng gian Ä‘o may Ä‘á»™c báº£n táº¡i táº§ng 45 Landmark 81 dÃ nh riÃªng cho há»™i viÃªn VIP Ä‘áº³ng cáº¥p nháº¥t...', 'assets/card_5.jpg', 'GiÃ¡m Äá»‘c Dá»‹ch Vá»¥ KhÃ¡ch HÃ ng VIP'),
(6, 'Báº£ng MÃ u Quiet Luxury: Sá»± Káº¿t Há»£p Giá»¯a Tone Cream, Camel & Gold', 'bang-mau-quiet-luxury-cream-camel-gold', 'BÃ QUYáº¾T PHONG CÃCH', 'CÃ¡ch lá»±a chá»n sáº¯c Ä‘á»™ trang phá»¥c phÃ¹ há»£p vá»›i tÃ´ng da ChÃ¢u Ã Ä‘á»ƒ toÃ¡t lÃªn khÃ­ cháº¥t quÃ½ phÃ¡i khÃ´ng phÃ´ trÆ°Æ¡ng.', 'Phong cÃ¡ch Quiet Luxury nÄƒm 2026 kháº³ng Ä‘á»‹nh sá»± tá»‘i thÆ°á»£ng cá»§a nhá»¯ng gam mÃ u trung tÃ­nh sang trá»ng Ä‘Æ°á»£c dá»‡t nÃªn tá»« sá»£i tá»± nhiÃªn nguyÃªn cháº¥t...', 'assets/card_1.jpg', 'NhÃ  Thiáº¿t Káº¿ ChÃ­nh AURALIÃˆ')
ON CONFLICT (id) DO NOTHING;

-- 13. ThÃªm PhiÃªn Chat AI Stylist (AI Chat Sessions)
INSERT INTO ai_chat_sessions (id, session_code, user_id, channel, status) VALUES
(1, 'SESS-AI-20261020-001', 2, 'WEB_WIDGET', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 14. ThÃªm Tin Nháº¯n Trá»£ LÃ½ AI Stylist (AI Chat Messages)
INSERT INTO ai_chat_messages (id, session_id, sender_type, message_text, attachment_type, intent_detected) VALUES
(1, 1, 'USER', 'TÆ° váº¥n giÃºp mÃ¬nh máº«u Ä‘áº§m Ä‘i dá»± dáº¡ tiá»‡c tá»‘i sang trá»ng vá»›i?', 'NONE', 'RECOMMEND_OUTFIT'),
(2, 1, 'AI_BOT', 'ChÃ o chá»‹ VÃ¢n! Äá»‘i vá»›i dáº¡ tiá»‡c sang trá»ng, em gá»£i Ã½ máº«u Minimalist Silk Trench Dress phá»‘i cÃ¹ng tÃºi xÃ¡ch Heritage Tan Leather Handbag.', 'NONE', 'RECOMMEND_OUTFIT')
ON CONFLICT (id) DO NOTHING;

-- 15. ThÃªm Vector AI PhÃ¢n TÃ­ch HÃ¬nh áº¢nh (AI Computer Vision Embedding)
INSERT INTO ai_image_embeddings (id, product_id, image_url, feature_vector_json, detected_category, confidence_score) VALUES
(1, 1, 'assets/card_1.jpg', '[0.125, 0.942, 0.881, 0.003, 0.514, 0.778, 0.334, 0.651]', 'Ão Vest Double-Breasted Tailored', 98.60),
(2, 13, 'assets/card_4.jpg', '[0.884, 0.112, 0.449, 0.912, 0.051, 0.228, 0.814, 0.199]', 'TÃºi XÃ¡ch Da Thuá»™c Heritage Tan', 99.10)
ON CONFLICT (id) DO NOTHING;

-- 16. ThÃªm Giá» HÃ ng Bá» QuÃªn Cáº§n Tiáº¿p Thá»‹ Láº¡i (Abandoned Carts Recovery)
INSERT INTO abandoned_carts (id, user_id, user_email, cart_data_json, coupon_code_offered, status) VALUES
(1, 2, 'thanhvan.nguyen@gmail.com', '[{"id": 13, "name": "Heritage Tan Leather Handbag", "price": 24000000, "qty": 1}]', 'AURALIE2026', 'NOTIFIED')
ON CONFLICT (id) DO NOTHING;

-- 17. ThÃªm LÃ´ HÃ ng Nháº­p Kho HÃ ng Loáº¡t (Inventory Batch Imports tá»« admin.html)
INSERT INTO inventory_imports (id, batch_code, supplier_name, total_quantity, total_cost, imported_by, notes) VALUES
(1, 'IMP-BATCH-2026-001', 'NhÃ  Cung Cáº¥p Milano Leather S.p.A (Ã)', 50, 450000000.00, 'Admin Executive', 'Nháº­p lÃ´ hÃ ng len Cashmere vÃ  da thuá»™c thá»§ cÃ´ng BST Thu ÄÃ´ng 2026'),
(2, 'IMP-BATCH-2026-002', 'Atelier Da Thuá»™c Florence (Ã)', 100, 680000000.00, 'Admin Executive', 'Nháº­p da bÃª thuá»™c Nappa háº£o háº¡ng khÃ¢u tÃºi xÃ¡ch vÃ  giÃ y boots'),
(3, 'IMP-BATCH-2026-003', 'XÆ°á»Ÿng Lá»¥a TÆ¡ Táº±m Báº£o Lá»™c (Viá»‡t Nam)', 200, 320000000.00, 'Admin Executive', 'Lá»¥a tÆ¡ táº±m Mulberry 100% nguyÃªn báº£n dá»‡t Ä‘áº§m dáº¡ há»™i')
ON CONFLICT (id) DO NOTHING;

-- 18. ThÃªm Lá»‹ch Sá»­ Giao Dá»‹ch Thanh ToÃ¡n (Payment Transactions - SePay QR, COD)
INSERT INTO payment_transactions (id, transaction_code, order_id, payment_method, amount, gateway_response_code, status) VALUES
(1, 'SEPAY-TRANS-99882211', 1, 'SEPAY_QR', 18900000.00, '00', 'SUCCESS'),
(2, 'SEPAY-TRANS-77112233', 2, 'SEPAY_QR', 18900000.00, '00', 'SUCCESS'),
(3, 'SEPAY-TRANS-55449911', 3, 'SEPAY_QR', 25000000.00, '00', 'SUCCESS')
ON CONFLICT (id) DO NOTHING;


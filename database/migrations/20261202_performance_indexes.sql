-- Performance indexes for core storefront, order, checkout, review, and AI chat tables
IF COL_LENGTH('dbo.products', 'base_price') IS NOT NULL
AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_products_active_cat_price' AND object_id = OBJECT_ID('dbo.products'))
  CREATE NONCLUSTERED INDEX IX_products_active_cat_price ON dbo.products (is_active, category_id, base_price) INCLUDE (name, slug, material, fit);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_product_variants_product_stock' AND object_id = OBJECT_ID('dbo.product_variants'))
  CREATE NONCLUSTERED INDEX IX_product_variants_product_stock ON dbo.product_variants (product_id, stock_quantity) INCLUDE (size, color, variant_price, sku);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_product_images_product_thumb' AND object_id = OBJECT_ID('dbo.product_images'))
  CREATE NONCLUSTERED INDEX IX_product_images_product_thumb ON dbo.product_images (product_id, is_thumbnail, id) INCLUDE (image_url);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_product_reviews_product' AND object_id = OBJECT_ID('dbo.product_reviews'))
  CREATE NONCLUSTERED INDEX IX_product_reviews_product ON dbo.product_reviews (product_id, created_at DESC) INCLUDE (rating, image_url);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_orders_user_created' AND object_id = OBJECT_ID('dbo.orders'))
  CREATE NONCLUSTERED INDEX IX_orders_user_created ON dbo.orders (user_id, created_at DESC) INCLUDE (order_code, status, payment_status, payment_method, total_amount);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_orders_status_pay_created' AND object_id = OBJECT_ID('dbo.orders'))
  CREATE NONCLUSTERED INDEX IX_orders_status_pay_created ON dbo.orders (status, payment_method, payment_status, created_at DESC) INCLUDE (total_amount, paid_at, completed_at);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_order_items_order_variant' AND object_id = OBJECT_ID('dbo.order_items'))
  CREATE NONCLUSTERED INDEX IX_order_items_order_variant ON dbo.order_items (order_id, variant_id) INCLUDE (quantity, price);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_order_items_variant' AND object_id = OBJECT_ID('dbo.order_items'))
  CREATE NONCLUSTERED INDEX IX_order_items_variant ON dbo.order_items (variant_id, order_id) INCLUDE (quantity, price);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_payment_tx_order_status' AND object_id = OBJECT_ID('dbo.payment_transactions'))
  CREATE NONCLUSTERED INDEX IX_payment_tx_order_status ON dbo.payment_transactions (order_id, status, paid_at DESC) INCLUDE (amount, payment_method, transaction_code);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ai_chat_messages_session' AND object_id = OBJECT_ID('dbo.ai_chat_messages'))
  CREATE NONCLUSTERED INDEX IX_ai_chat_messages_session ON dbo.ai_chat_messages (session_id, id DESC);

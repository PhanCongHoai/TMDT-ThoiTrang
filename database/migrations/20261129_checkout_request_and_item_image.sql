-- Preserve successful checkout requests and the image attached to each purchased item.
SET XACT_ABORT ON;
GO
IF COL_LENGTH('dbo.orders', 'checkout_request_key') IS NULL
    ALTER TABLE dbo.orders ADD checkout_request_key UNIQUEIDENTIFIER NULL;
IF COL_LENGTH('dbo.orders', 'checkout_request_hash') IS NULL
    ALTER TABLE dbo.orders ADD checkout_request_hash CHAR(64) NULL;
IF COL_LENGTH('dbo.order_items', 'product_image_url') IS NULL
    ALTER TABLE dbo.order_items ADD product_image_url NVARCHAR(MAX) NULL;
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('dbo.orders') AND name = 'UX_orders_user_checkout_request'
)
    CREATE UNIQUE INDEX UX_orders_user_checkout_request
    ON dbo.orders (user_id, checkout_request_key)
    WHERE checkout_request_key IS NOT NULL;

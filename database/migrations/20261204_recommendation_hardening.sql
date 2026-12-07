-- Recommendation engine indexes.
-- Non-destructive and idempotent: supports session/user behavior lookups,
-- wishlist history and recent order-product context without changing data.

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_ProductInteractions_User_Time'
      AND object_id = OBJECT_ID(N'dbo.product_interactions')
)
    CREATE NONCLUSTERED INDEX IX_ProductInteractions_User_Time
      ON dbo.product_interactions (user_id, created_at DESC)
      INCLUDE (product_id, interaction_type)
      WHERE user_id IS NOT NULL;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_ProductInteractions_Session_Time'
      AND object_id = OBJECT_ID(N'dbo.product_interactions')
)
    CREATE NONCLUSTERED INDEX IX_ProductInteractions_Session_Time
      ON dbo.product_interactions (session_id, created_at DESC)
      INCLUDE (product_id, interaction_type);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Wishlists_User_Created'
      AND object_id = OBJECT_ID(N'dbo.wishlists')
)
    CREATE NONCLUSTERED INDEX IX_Wishlists_User_Created
      ON dbo.wishlists (user_id, created_at DESC)
      INCLUDE (product_id);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_OrderItems_Variant_Order'
      AND object_id = OBJECT_ID(N'dbo.order_items')
)
    CREATE NONCLUSTERED INDEX IX_OrderItems_Variant_Order
      ON dbo.order_items (variant_id, order_id)
      INCLUDE (quantity, price);

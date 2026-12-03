-- Chuẩn hóa các luồng nghiệp vụ thương mại điện tử.

IF COL_LENGTH('dbo.product_reviews', 'user_id') IS NULL
BEGIN
    ALTER TABLE dbo.product_reviews ADD user_id INT NULL;
END;
GO

IF OBJECT_ID('dbo.FK_ProductReviews_Users', 'F') IS NULL
BEGIN
    ALTER TABLE dbo.product_reviews
      ADD CONSTRAINT FK_ProductReviews_Users
      FOREIGN KEY (user_id) REFERENCES dbo.users(id) ON DELETE SET NULL;
END;
GO

UPDATE r
SET user_id = u.id
FROM dbo.product_reviews r
JOIN dbo.users u ON LOWER(LTRIM(RTRIM(u.email))) = LOWER(LTRIM(RTRIM(r.user_email)))
WHERE r.user_id IS NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UX_ProductReviews_UserProduct'
      AND object_id = OBJECT_ID('dbo.product_reviews')
)
BEGIN
    CREATE UNIQUE INDEX UX_ProductReviews_UserProduct
      ON dbo.product_reviews(user_id, product_id)
      WHERE user_id IS NOT NULL;
END;
GO

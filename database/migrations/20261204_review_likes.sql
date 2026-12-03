-- Chống một tài khoản bấm "Hữu ích" nhiều lần cho cùng một đánh giá.
-- Khóa chính kép là ràng buộc chống trùng ở cấp CSDL, kể cả khi gọi API đồng thời.
IF OBJECT_ID(N'dbo.review_likes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.review_likes (
        review_id INT NOT NULL,
        user_id INT NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_ReviewLikes_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_ReviewLikes PRIMARY KEY (review_id, user_id),
        CONSTRAINT FK_ReviewLikes_Reviews FOREIGN KEY (review_id)
            REFERENCES dbo.product_reviews(id) ON DELETE CASCADE,
        CONSTRAINT FK_ReviewLikes_Users FOREIGN KEY (user_id)
            REFERENCES dbo.users(id) ON DELETE CASCADE
    );
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_ReviewLikes_User'
      AND object_id = OBJECT_ID(N'dbo.review_likes')
)
BEGIN
    CREATE INDEX IX_ReviewLikes_User ON dbo.review_likes(user_id, created_at DESC);
END;
GO

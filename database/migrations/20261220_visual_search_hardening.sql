/*
  Visual search hardening:
  - tie each embedding to the concrete product image;
  - keep model/version and indexing status for rebuilds and diagnostics;
  - add indexes for multi-image product retrieval.
*/

IF COL_LENGTH(N'dbo.ai_image_embeddings', N'product_image_id') IS NULL
BEGIN
  ALTER TABLE dbo.ai_image_embeddings ADD product_image_id INT NULL;
END;
GO

IF COL_LENGTH(N'dbo.ai_image_embeddings', N'model_name') IS NULL
BEGIN
  ALTER TABLE dbo.ai_image_embeddings ADD model_name NVARCHAR(100) NULL;
END;
GO

IF COL_LENGTH(N'dbo.ai_image_embeddings', N'model_version') IS NULL
BEGIN
  ALTER TABLE dbo.ai_image_embeddings ADD model_version NVARCHAR(100) NULL;
END;
GO

IF COL_LENGTH(N'dbo.ai_image_embeddings', N'image_hash') IS NULL
BEGIN
  ALTER TABLE dbo.ai_image_embeddings ADD image_hash CHAR(64) NULL;
END;
GO

IF COL_LENGTH(N'dbo.ai_image_embeddings', N'embedding_dimension') IS NULL
BEGIN
  ALTER TABLE dbo.ai_image_embeddings ADD embedding_dimension INT NULL;
END;
GO

IF COL_LENGTH(N'dbo.ai_image_embeddings', N'index_status') IS NULL
BEGIN
  ALTER TABLE dbo.ai_image_embeddings ADD index_status VARCHAR(20) NOT NULL
    CONSTRAINT DF_ai_image_embeddings_index_status DEFAULT 'READY';
END;
GO

IF COL_LENGTH(N'dbo.ai_image_embeddings', N'last_error') IS NULL
BEGIN
  ALTER TABLE dbo.ai_image_embeddings ADD last_error NVARCHAR(1000) NULL;
END;
GO

/* Link legacy rows to the matching concrete product image when possible. */
UPDATE e
SET e.product_image_id = pi.id
FROM dbo.ai_image_embeddings e
JOIN dbo.product_images pi
  ON pi.product_id = e.product_id
 AND pi.image_url = e.image_url
WHERE e.product_image_id IS NULL;
GO

UPDATE dbo.ai_image_embeddings
SET model_name = COALESCE(NULLIF(model_name, N''), N'legacy-embedding'),
    model_version = COALESCE(NULLIF(model_version, N''), N'legacy'),
    embedding_dimension = COALESCE(embedding_dimension, 768),
    index_status = CASE WHEN feature_vector_json IS NULL THEN 'FAILED' ELSE 'READY' END
WHERE model_name IS NULL
   OR model_version IS NULL
   OR embedding_dimension IS NULL
   OR index_status IS NULL;
GO

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'IX_ai_image_embeddings_product_image_status'
    AND object_id = OBJECT_ID(N'dbo.ai_image_embeddings')
)
BEGIN
  CREATE INDEX IX_ai_image_embeddings_product_image_status
    ON dbo.ai_image_embeddings(product_id, product_image_id, index_status, indexed_at DESC);
END;
GO

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'IX_ai_image_embeddings_hash'
    AND object_id = OBJECT_ID(N'dbo.ai_image_embeddings')
)
BEGIN
  CREATE INDEX IX_ai_image_embeddings_hash
    ON dbo.ai_image_embeddings(image_hash)
    WHERE image_hash IS NOT NULL;
END;
GO

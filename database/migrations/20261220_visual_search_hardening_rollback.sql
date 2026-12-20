/* Rollback for 20261220_visual_search_hardening.sql. Existing vector rows are preserved. */

IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_ai_image_embeddings_product_images')
BEGIN
  ALTER TABLE dbo.ai_image_embeddings DROP CONSTRAINT FK_ai_image_embeddings_product_images;
END;
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ai_image_embeddings_product_image_status' AND object_id = OBJECT_ID(N'dbo.ai_image_embeddings'))
BEGIN
  DROP INDEX IX_ai_image_embeddings_product_image_status ON dbo.ai_image_embeddings;
END;
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ai_image_embeddings_hash' AND object_id = OBJECT_ID(N'dbo.ai_image_embeddings'))
BEGIN
  DROP INDEX IX_ai_image_embeddings_hash ON dbo.ai_image_embeddings;
END;
GO

IF COL_LENGTH(N'dbo.ai_image_embeddings', N'last_error') IS NOT NULL ALTER TABLE dbo.ai_image_embeddings DROP COLUMN last_error;
IF COL_LENGTH(N'dbo.ai_image_embeddings', N'index_status') IS NOT NULL
BEGIN
  DECLARE @constraintName SYSNAME;
  SELECT @constraintName = dc.name
  FROM sys.default_constraints dc
  JOIN sys.columns c ON c.default_object_id = dc.object_id
  WHERE dc.parent_object_id = OBJECT_ID(N'dbo.ai_image_embeddings') AND c.name = N'index_status';
  IF @constraintName IS NOT NULL EXEC(N'ALTER TABLE dbo.ai_image_embeddings DROP CONSTRAINT ' + QUOTENAME(@constraintName));
  ALTER TABLE dbo.ai_image_embeddings DROP COLUMN index_status;
END;
IF COL_LENGTH(N'dbo.ai_image_embeddings', N'embedding_dimension') IS NOT NULL ALTER TABLE dbo.ai_image_embeddings DROP COLUMN embedding_dimension;
IF COL_LENGTH(N'dbo.ai_image_embeddings', N'image_hash') IS NOT NULL ALTER TABLE dbo.ai_image_embeddings DROP COLUMN image_hash;
IF COL_LENGTH(N'dbo.ai_image_embeddings', N'model_version') IS NOT NULL ALTER TABLE dbo.ai_image_embeddings DROP COLUMN model_version;
IF COL_LENGTH(N'dbo.ai_image_embeddings', N'model_name') IS NOT NULL ALTER TABLE dbo.ai_image_embeddings DROP COLUMN model_name;
IF COL_LENGTH(N'dbo.ai_image_embeddings', N'product_image_id') IS NOT NULL ALTER TABLE dbo.ai_image_embeddings DROP COLUMN product_image_id;
GO

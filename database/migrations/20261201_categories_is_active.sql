IF COL_LENGTH('dbo.categories', 'is_active') IS NULL
BEGIN
  ALTER TABLE dbo.categories
  ADD is_active BIT NOT NULL
    CONSTRAINT DF_categories_is_active DEFAULT 1 WITH VALUES;
END;
GO
UPDATE dbo.categories SET is_active = 1 WHERE is_active IS NULL;
GO

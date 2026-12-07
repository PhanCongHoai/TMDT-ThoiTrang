-- Chuẩn hóa mô hình giá: giá bán chỉ nằm ở product_variants theo từng size/màu.
-- Migration này giữ nguyên dữ liệu sản phẩm, chỉ bổ sung/chỉnh giá biến thể
-- đang thiếu hoặc đang dùng cùng một giá cho mọi size.

IF EXISTS (
  SELECT 1
  FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.product_variants')
    AND name = 'variant_price'
    AND is_nullable = 0
)
  ALTER TABLE dbo.product_variants ALTER COLUMN variant_price DECIMAL(18,2) NULL;

IF COL_LENGTH('dbo.products', 'base_price') IS NOT NULL
BEGIN
  EXEC(N'
    UPDATE v
    SET variant_price = CAST(
      COALESCE(state.min_valid_price, p.base_price) +
      CASE
        WHEN TRY_CONVERT(int, REPLACE(UPPER(LTRIM(RTRIM(v.size))), ''EU'', '''')) IS NOT NULL
          THEN (TRY_CONVERT(int, REPLACE(UPPER(LTRIM(RTRIM(v.size))), ''EU'', '''')) - COALESCE(size_floor.min_numeric_size, TRY_CONVERT(int, REPLACE(UPPER(LTRIM(RTRIM(v.size))), ''EU'', '''')))) * 20000
        WHEN UPPER(LTRIM(RTRIM(v.size))) IN (''XS'', ''S'', ''FREESIZE'', ''ONE SIZE'', ''MINI'', ''SMALL'') THEN 0
        WHEN UPPER(LTRIM(RTRIM(v.size))) IN (''M'', ''MEDIUM'') THEN 20000
        WHEN UPPER(LTRIM(RTRIM(v.size))) IN (''L'', ''LARGE'') THEN 40000
        WHEN UPPER(LTRIM(RTRIM(v.size))) IN (''XL'', ''XXL'', ''XXXL'') THEN 60000
        ELSE 0
      END AS DECIMAL(18,2))
    FROM dbo.product_variants v
    JOIN dbo.products p ON p.id = v.product_id
    OUTER APPLY (
      SELECT
        MIN(CASE WHEN v2.variant_price > 0 THEN v2.variant_price END) AS min_valid_price,
        COUNT(DISTINCT CASE WHEN v2.variant_price > 0 THEN v2.variant_price END) AS distinct_valid_prices
      FROM dbo.product_variants v2
      WHERE v2.product_id = v.product_id
    ) state
    OUTER APPLY (
      SELECT MIN(TRY_CONVERT(int, REPLACE(UPPER(LTRIM(RTRIM(v3.size))), ''EU'', ''''))) AS min_numeric_size
      FROM dbo.product_variants v3
      WHERE v3.product_id = v.product_id
        AND TRY_CONVERT(int, REPLACE(UPPER(LTRIM(RTRIM(v3.size))), ''EU'', '''')) IS NOT NULL
    ) size_floor
    WHERE v.stock_quantity > 0
      AND (v.variant_price IS NULL
       OR v.variant_price <= 0
       OR state.distinct_valid_prices <= 1);
  ');
END;

IF EXISTS (
  SELECT 1
  FROM dbo.product_variants
  WHERE stock_quantity > 0 AND (variant_price IS NULL OR variant_price <= 0)
)
  THROW 51070, 'Không thể chuẩn hóa: vẫn còn biến thể chưa có giá bán hợp lệ.', 1;

UPDATE dbo.product_variants
SET variant_price = NULL
WHERE ISNULL(stock_quantity, 0) = 0;

IF EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_product_variants_product_stock'
    AND object_id = OBJECT_ID('dbo.product_variants')
)
  DROP INDEX IX_product_variants_product_stock ON dbo.product_variants;

IF EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_products_active_cat_price'
    AND object_id = OBJECT_ID('dbo.products')
)
  DROP INDEX IX_products_active_cat_price ON dbo.products;

DECLARE @baseDefaultConstraint nvarchar(300);
SELECT @baseDefaultConstraint = QUOTENAME(dc.name)
FROM sys.default_constraints dc
JOIN sys.columns col ON col.default_object_id = dc.object_id
WHERE dc.parent_object_id = OBJECT_ID('dbo.products')
  AND col.name = 'base_price';
IF @baseDefaultConstraint IS NOT NULL
  EXEC(N'ALTER TABLE dbo.products DROP CONSTRAINT ' + @baseDefaultConstraint);

IF COL_LENGTH('dbo.products', 'base_price') IS NOT NULL
  ALTER TABLE dbo.products DROP COLUMN base_price;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_product_variants_product_stock'
    AND object_id = OBJECT_ID('dbo.product_variants')
)
  CREATE NONCLUSTERED INDEX IX_product_variants_product_stock
    ON dbo.product_variants (product_id, stock_quantity)
    INCLUDE (size, color, variant_price, sku);

/*
  Dynamic product attributes.
  The four legacy columns on products are deliberately kept for compatibility.
  Existing values are copied into the new attribute-value table below.
*/

IF OBJECT_ID(N'dbo.category_attributes', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.category_attributes (
    id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    category_id INT NOT NULL,
    attribute_code NVARCHAR(100) NOT NULL,
    attribute_name NVARCHAR(150) NOT NULL,
    data_type VARCHAR(20) NOT NULL CONSTRAINT DF_category_attributes_data_type DEFAULT 'text',
    options_json NVARCHAR(MAX) NULL,
    is_required BIT NOT NULL CONSTRAINT DF_category_attributes_is_required DEFAULT 0,
    is_filterable BIT NOT NULL CONSTRAINT DF_category_attributes_is_filterable DEFAULT 0,
    is_system BIT NOT NULL CONSTRAINT DF_category_attributes_is_system DEFAULT 0,
    sort_order INT NOT NULL CONSTRAINT DF_category_attributes_sort_order DEFAULT 0,
    is_active BIT NOT NULL CONSTRAINT DF_category_attributes_is_active DEFAULT 1,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_category_attributes_created_at DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_category_attributes_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_category_attributes_category_code UNIQUE (category_id, attribute_code),
    CONSTRAINT CK_category_attributes_data_type CHECK (data_type IN ('text', 'number', 'select', 'textarea', 'boolean')),
    CONSTRAINT CK_category_attributes_options_json CHECK (options_json IS NULL OR ISJSON(options_json) = 1),
    CONSTRAINT FK_category_attributes_categories FOREIGN KEY (category_id)
      REFERENCES dbo.categories(id) ON DELETE NO ACTION
  );
END;
GO

IF OBJECT_ID(N'dbo.product_attribute_values', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.product_attribute_values (
    product_id INT NOT NULL,
    attribute_id INT NOT NULL,
    value_text NVARCHAR(MAX) NULL,
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_product_attribute_values_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_product_attribute_values PRIMARY KEY (product_id, attribute_id),
    CONSTRAINT FK_product_attribute_values_products FOREIGN KEY (product_id)
      REFERENCES dbo.products(id) ON DELETE CASCADE,
    CONSTRAINT FK_product_attribute_values_attributes FOREIGN KEY (attribute_id)
      REFERENCES dbo.category_attributes(id) ON DELETE CASCADE
  );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_category_attributes_category_active' AND object_id = OBJECT_ID(N'dbo.category_attributes'))
BEGIN
  CREATE INDEX IX_category_attributes_category_active
    ON dbo.category_attributes(category_id, is_active, sort_order, id);
END;
GO

/* Preserve the existing four product columns as system attributes. */
INSERT INTO dbo.category_attributes
  (category_id, attribute_code, attribute_name, data_type, is_required, is_system, sort_order)
SELECT c.id, a.attribute_code, a.attribute_name, 'text', 0, 1, a.sort_order
FROM dbo.categories c
CROSS JOIN (VALUES
  (N'fit', N'Phom dáng / Thiết kế', 10),
  (N'material', N'Chất liệu', 20),
  (N'lining', N'Lớp lót', 30),
  (N'hardware', N'Khóa / Chi tiết', 40)
) a(attribute_code, attribute_name, sort_order)
WHERE NOT EXISTS (
  SELECT 1
  FROM dbo.category_attributes ca
  WHERE ca.category_id = c.id AND ca.attribute_code = a.attribute_code
);
GO

/* Copy old values into the normalized attribute table without duplicating rows. */
INSERT INTO dbo.product_attribute_values (product_id, attribute_id, value_text)
SELECT p.id, ca.id, v.value_text
FROM dbo.products p
CROSS APPLY (VALUES
  (N'fit', CONVERT(NVARCHAR(MAX), p.fit)),
  (N'material', CONVERT(NVARCHAR(MAX), p.material)),
  (N'lining', CONVERT(NVARCHAR(MAX), p.lining)),
  (N'hardware', CONVERT(NVARCHAR(MAX), p.hardware))
) v(attribute_code, value_text)
JOIN dbo.category_attributes ca
  ON ca.category_id = p.category_id
 AND ca.attribute_code = v.attribute_code
WHERE NULLIF(LTRIM(RTRIM(v.value_text)), N'') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM dbo.product_attribute_values pav
    WHERE pav.product_id = p.id AND pav.attribute_id = ca.id
  );
GO

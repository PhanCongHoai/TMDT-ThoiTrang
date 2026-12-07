/*
  Inventory receipt history
  - Keeps the receipt header, immutable receipt lines and status history.
  - Existing inventory_imports rows are preserved and backfilled where possible.
*/

SET XACT_ABORT ON;
BEGIN TRANSACTION;
BEGIN TRY
    IF COL_LENGTH(N'dbo.inventory_imports', N'status') IS NULL
    BEGIN
        ALTER TABLE dbo.inventory_imports
          ADD status NVARCHAR(20) NOT NULL
            CONSTRAINT DF_inventory_imports_status DEFAULT N'COMPLETED';
    END;

    IF COL_LENGTH(N'dbo.inventory_imports', N'received_at') IS NULL
    BEGIN
        ALTER TABLE dbo.inventory_imports ADD received_at DATETIME2 NULL;
    END;

    IF COL_LENGTH(N'dbo.inventory_imports', N'updated_at') IS NULL
    BEGIN
        ALTER TABLE dbo.inventory_imports
          ADD updated_at DATETIME2 NOT NULL
            CONSTRAINT DF_inventory_imports_updated_at DEFAULT SYSUTCDATETIME();
    END;

    IF OBJECT_ID(N'dbo.inventory_import_lines', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.inventory_import_lines (
            id BIGINT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_inventory_import_lines PRIMARY KEY,
            inventory_import_id INT NOT NULL,
            line_no INT NOT NULL,
            variant_id INT NOT NULL,
            expected_quantity INT NOT NULL CONSTRAINT DF_inventory_import_lines_expected DEFAULT 0,
            received_quantity INT NOT NULL CONSTRAINT DF_inventory_import_lines_received DEFAULT 0,
            accepted_quantity INT NOT NULL CONSTRAINT DF_inventory_import_lines_accepted DEFAULT 0,
            rejected_quantity INT NOT NULL CONSTRAINT DF_inventory_import_lines_rejected DEFAULT 0,
            unit_cost DECIMAL(18, 2) NOT NULL CONSTRAINT DF_inventory_import_lines_unit_cost DEFAULT 0,
            line_total_cost DECIMAL(18, 2) NOT NULL CONSTRAINT DF_inventory_import_lines_total_cost DEFAULT 0,
            note NVARCHAR(500) NULL,
            created_at DATETIME2 NOT NULL CONSTRAINT DF_inventory_import_lines_created_at DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_inventory_import_lines_no UNIQUE (inventory_import_id, line_no),
            CONSTRAINT CK_inventory_import_lines_quantities CHECK (
                expected_quantity >= 0 AND received_quantity >= 0 AND accepted_quantity >= 0
                AND rejected_quantity >= 0 AND accepted_quantity + rejected_quantity <= received_quantity
            ),
            CONSTRAINT FK_inventory_import_lines_import FOREIGN KEY (inventory_import_id) REFERENCES dbo.inventory_imports(id),
            CONSTRAINT FK_inventory_import_lines_variant FOREIGN KEY (variant_id) REFERENCES dbo.product_variants(id)
        );
    END;

    IF OBJECT_ID(N'dbo.inventory_import_history', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.inventory_import_history (
            id BIGINT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_inventory_import_history PRIMARY KEY,
            inventory_import_id INT NOT NULL,
            event_type NVARCHAR(30) NOT NULL,
            from_status NVARCHAR(20) NULL,
            to_status NVARCHAR(20) NOT NULL,
            quantity_delta INT NOT NULL CONSTRAINT DF_inventory_import_history_quantity DEFAULT 0,
            actor_id INT NULL,
            actor_name NVARCHAR(100) NULL,
            note NVARCHAR(500) NULL,
            created_at DATETIME2 NOT NULL CONSTRAINT DF_inventory_import_history_created_at DEFAULT SYSUTCDATETIME(),
            CONSTRAINT CK_inventory_import_history_event CHECK (event_type IN (N'RECEIVED', N'ADJUSTED', N'CANCELLED', N'BACKFILL')),
            CONSTRAINT FK_inventory_import_history_import FOREIGN KEY (inventory_import_id) REFERENCES dbo.inventory_imports(id)
        );
    END;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_inventory_import_lines_import' AND object_id = OBJECT_ID(N'dbo.inventory_import_lines'))
        CREATE INDEX IX_inventory_import_lines_import ON dbo.inventory_import_lines(inventory_import_id, line_no);

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_inventory_import_lines_variant' AND object_id = OBJECT_ID(N'dbo.inventory_import_lines'))
        CREATE INDEX IX_inventory_import_lines_variant ON dbo.inventory_import_lines(variant_id, created_at);

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_inventory_import_history_import' AND object_id = OBJECT_ID(N'dbo.inventory_import_history'))
        CREATE INDEX IX_inventory_import_history_import ON dbo.inventory_import_history(inventory_import_id, created_at, id);

    /* Preserve history for imports that existed before this migration. */
    INSERT INTO dbo.inventory_import_history
        (inventory_import_id, event_type, from_status, to_status, quantity_delta, actor_name, note, created_at)
    SELECT ii.id, N'BACKFILL', NULL, COALESCE(ii.status, N'COMPLETED'), ii.total_quantity,
           ii.imported_by, N'Lịch sử được khởi tạo từ phiếu nhập kho hiện hữu', COALESCE(ii.created_at, SYSUTCDATETIME())
    FROM dbo.inventory_imports ii
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.inventory_import_history h WHERE h.inventory_import_id = ii.id
    );

    /* Reconstruct receipt lines from the existing inventory movement ledger. */
    ;WITH movement_lines AS (
        SELECT
            ii.id AS inventory_import_id,
            im.variant_id,
            SUM(CASE WHEN im.quantity_delta > 0 THEN im.quantity_delta ELSE 0 END) AS quantity,
            MIN(im.created_at) AS first_movement_at
        FROM dbo.inventory_imports ii
        JOIN dbo.inventory_movements im
          ON im.source_ref = ii.batch_code
         AND im.movement_type = N'IMPORT'
         AND im.source_type = N'INVENTORY_BATCH'
        GROUP BY ii.id, im.variant_id
    ), numbered AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY inventory_import_id ORDER BY variant_id) AS line_no
        FROM movement_lines
    )
    INSERT INTO dbo.inventory_import_lines
        (inventory_import_id, line_no, variant_id, expected_quantity, received_quantity,
         accepted_quantity, rejected_quantity, unit_cost, line_total_cost, note, created_at)
    SELECT n.inventory_import_id, n.line_no, n.variant_id, n.quantity, n.quantity,
           n.quantity, 0, 0, 0, N'Khôi phục từ sổ biến động kho', COALESCE(n.first_movement_at, SYSUTCDATETIME())
    FROM numbered n
    WHERE n.quantity > 0
      AND NOT EXISTS (
          SELECT 1 FROM dbo.inventory_import_lines l
          WHERE l.inventory_import_id = n.inventory_import_id
            AND l.variant_id = n.variant_id
      );

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

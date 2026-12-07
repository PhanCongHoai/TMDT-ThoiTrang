/*
  Inventory unit traceability
  - product_variants remains the aggregate/cache quantity used by old flows.
  - inventory_units is the identity of each physical item.
  - inventory_unit_allocations links a physical item to an order line.
  - inventory_unit_events is the immutable lifecycle audit trail.
*/

SET XACT_ABORT ON;
BEGIN TRANSACTION;
BEGIN TRY
    IF OBJECT_ID(N'dbo.inventory_units', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.inventory_units (
            id BIGINT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_inventory_units PRIMARY KEY,
            unit_code NVARCHAR(100) NOT NULL,
            variant_id INT NOT NULL,
            inventory_import_id INT NULL,
            status NVARCHAR(20) NOT NULL CONSTRAINT DF_inventory_units_status DEFAULT N'AVAILABLE',
            cost_price DECIMAL(18, 2) NULL,
            received_at DATETIME2 NOT NULL CONSTRAINT DF_inventory_units_received_at DEFAULT SYSUTCDATETIME(),
            updated_at DATETIME2 NOT NULL CONSTRAINT DF_inventory_units_updated_at DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_inventory_units_unit_code UNIQUE (unit_code),
            CONSTRAINT CK_inventory_units_status CHECK (status IN (N'AVAILABLE', N'RESERVED', N'SOLD', N'RETURNED', N'WRITTEN_OFF')),
            CONSTRAINT FK_inventory_units_variant FOREIGN KEY (variant_id) REFERENCES dbo.product_variants(id),
            CONSTRAINT FK_inventory_units_import FOREIGN KEY (inventory_import_id) REFERENCES dbo.inventory_imports(id)
        );
    END;

    IF OBJECT_ID(N'dbo.inventory_unit_allocations', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.inventory_unit_allocations (
            id BIGINT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_inventory_unit_allocations PRIMARY KEY,
            unit_id BIGINT NOT NULL,
            order_id INT NULL,
            order_item_id INT NULL,
            reservation_ref NVARCHAR(100) NULL,
            source_type NVARCHAR(50) NULL,
            line_no INT NULL,
            allocation_status NVARCHAR(20) NOT NULL CONSTRAINT DF_inventory_unit_allocations_status DEFAULT N'RESERVED',
            active_unit_id AS (CASE WHEN allocation_status IN (N'RESERVED', N'SOLD') THEN unit_id ELSE NULL END) PERSISTED,
            reserved_at DATETIME2 NOT NULL CONSTRAINT DF_inventory_unit_allocations_reserved_at DEFAULT SYSUTCDATETIME(),
            sold_at DATETIME2 NULL,
            released_at DATETIME2 NULL,
            returned_at DATETIME2 NULL,
            CONSTRAINT CK_inventory_unit_allocations_status CHECK (allocation_status IN (N'RESERVED', N'SOLD', N'RELEASED', N'RETURNED')),
            CONSTRAINT FK_inventory_unit_allocations_unit FOREIGN KEY (unit_id) REFERENCES dbo.inventory_units(id),
            CONSTRAINT FK_inventory_unit_allocations_order FOREIGN KEY (order_id) REFERENCES dbo.orders(id),
            CONSTRAINT FK_inventory_unit_allocations_order_item FOREIGN KEY (order_item_id) REFERENCES dbo.order_items(id)
        );
    END;

    IF OBJECT_ID(N'dbo.inventory_unit_events', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.inventory_unit_events (
            id BIGINT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_inventory_unit_events PRIMARY KEY,
            unit_id BIGINT NOT NULL,
            variant_id INT NOT NULL,
            event_type NVARCHAR(30) NOT NULL,
            from_status NVARCHAR(20) NULL,
            to_status NVARCHAR(20) NOT NULL,
            inventory_import_id INT NULL,
            order_id INT NULL,
            order_item_id INT NULL,
            source_type NVARCHAR(50) NULL,
            source_ref NVARCHAR(100) NULL,
            note NVARCHAR(500) NULL,
            actor_id INT NULL,
            created_at DATETIME2 NOT NULL CONSTRAINT DF_inventory_unit_events_created_at DEFAULT SYSUTCDATETIME(),
            CONSTRAINT CK_inventory_unit_events_type CHECK (event_type IN (N'RECEIVE', N'RESERVE', N'RELEASE', N'SELL', N'RETURN', N'WRITE_OFF', N'EXPORT', N'LEGACY_BACKFILL')),
            CONSTRAINT FK_inventory_unit_events_unit FOREIGN KEY (unit_id) REFERENCES dbo.inventory_units(id),
            CONSTRAINT FK_inventory_unit_events_variant FOREIGN KEY (variant_id) REFERENCES dbo.product_variants(id),
            CONSTRAINT FK_inventory_unit_events_import FOREIGN KEY (inventory_import_id) REFERENCES dbo.inventory_imports(id),
            CONSTRAINT FK_inventory_unit_events_order FOREIGN KEY (order_id) REFERENCES dbo.orders(id),
            CONSTRAINT FK_inventory_unit_events_order_item FOREIGN KEY (order_item_id) REFERENCES dbo.order_items(id)
        );
    END;

    IF NOT EXISTS (
        SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID(N'dbo.inventory_unit_allocations')
          AND name = N'active_unit_id'
    )
    BEGIN
        ALTER TABLE dbo.inventory_unit_allocations
          ADD active_unit_id AS (CASE WHEN allocation_status IN (N'RESERVED', N'SOLD') THEN unit_id ELSE NULL END) PERSISTED;
    END;

    /* SQL Server does not allow a filtered index predicate to reference a computed column. */
    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE name = N'UX_inventory_unit_allocations_reserved_unit'
          AND object_id = OBJECT_ID(N'dbo.inventory_unit_allocations')
    )
    BEGIN
        CREATE UNIQUE INDEX UX_inventory_unit_allocations_reserved_unit
            ON dbo.inventory_unit_allocations(unit_id)
            WHERE allocation_status = N'RESERVED';
    END;

    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE name = N'UX_inventory_unit_allocations_sold_unit'
          AND object_id = OBJECT_ID(N'dbo.inventory_unit_allocations')
    )
    BEGIN
        CREATE UNIQUE INDEX UX_inventory_unit_allocations_sold_unit
            ON dbo.inventory_unit_allocations(unit_id)
            WHERE allocation_status = N'SOLD';
    END;

    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE name = N'IX_inventory_unit_allocations_order_item'
          AND object_id = OBJECT_ID(N'dbo.inventory_unit_allocations')
    )
    BEGIN
        CREATE INDEX IX_inventory_unit_allocations_order_item
            ON dbo.inventory_unit_allocations(order_item_id, allocation_status, id);
    END;

    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE name = N'IX_inventory_unit_allocations_reservation'
          AND object_id = OBJECT_ID(N'dbo.inventory_unit_allocations')
    )
    BEGIN
        CREATE INDEX IX_inventory_unit_allocations_reservation
            ON dbo.inventory_unit_allocations(reservation_ref, allocation_status, line_no);
    END;

    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE name = N'IX_inventory_units_variant_status'
          AND object_id = OBJECT_ID(N'dbo.inventory_units')
    )
    BEGIN
        CREATE INDEX IX_inventory_units_variant_status
            ON dbo.inventory_units(variant_id, status, id);
    END;

    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE name = N'IX_inventory_unit_events_unit_created'
          AND object_id = OBJECT_ID(N'dbo.inventory_unit_events')
    )
    BEGIN
        CREATE INDEX IX_inventory_unit_events_unit_created
            ON dbo.inventory_unit_events(unit_id, created_at, id);
    END;

    /* Backfill old aggregate stock and old orders exactly once. */
    IF NOT EXISTS (SELECT 1 FROM dbo.inventory_units)
    BEGIN
        DECLARE @variantId INT;
        DECLARE @sku NVARCHAR(50);
        DECLARE @stock INT;
        DECLARE @cost DECIMAL(18, 2);
        DECLARE @counter INT;
        DECLARE @unitId BIGINT;
        DECLARE @unitCode NVARCHAR(100);

        DECLARE variant_cursor CURSOR LOCAL FAST_FORWARD FOR
            SELECT pv.id, pv.sku, COALESCE(pv.stock_quantity, 0), COALESCE(pv.cost_price, p.cost_price)
            FROM dbo.product_variants pv
            JOIN dbo.products p ON p.id = pv.product_id;
        OPEN variant_cursor;
        FETCH NEXT FROM variant_cursor INTO @variantId, @sku, @stock, @cost;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @counter = 1;
            WHILE @counter <= @stock
            BEGIN
                SET @unitCode = LEFT(CONCAT(N'LEGACY-', COALESCE(@sku, CONCAT(N'VARIANT-', @variantId)), N'-AVAILABLE-', @counter), 100);
                INSERT INTO dbo.inventory_units (unit_code, variant_id, status, cost_price)
                VALUES (@unitCode, @variantId, N'AVAILABLE', @cost);
                SET @unitId = CONVERT(BIGINT, SCOPE_IDENTITY());
                INSERT INTO dbo.inventory_unit_events
                    (unit_id, variant_id, event_type, to_status, source_type, source_ref, note)
                VALUES
                    (@unitId, @variantId, N'LEGACY_BACKFILL', N'AVAILABLE', N'LEGACY_BACKFILL', @unitCode, N'Khởi tạo từ stock_quantity hiện hữu');
                SET @counter += 1;
            END;
            FETCH NEXT FROM variant_cursor INTO @variantId, @sku, @stock, @cost;
        END;
        CLOSE variant_cursor;
        DEALLOCATE variant_cursor;

        DECLARE @orderItemId INT;
        DECLARE @orderId INT;
        DECLARE @orderCode NVARCHAR(50);
        DECLARE @quantity INT;
        DECLARE @orderStatus NVARCHAR(30);
        DECLARE @createdAt DATETIME2;
        DECLARE @allocationStatus NVARCHAR(20);

        DECLARE order_item_cursor CURSOR LOCAL FAST_FORWARD FOR
            SELECT oi.id, oi.order_id, o.order_code, oi.variant_id, oi.quantity, o.status, o.created_at,
                   pv.sku, COALESCE(pv.cost_price, p.cost_price)
            FROM dbo.order_items oi
            JOIN dbo.orders o ON o.id = oi.order_id
            JOIN dbo.product_variants pv ON pv.id = oi.variant_id
            JOIN dbo.products p ON p.id = pv.product_id
            WHERE oi.variant_id IS NOT NULL
              AND o.status IN (N'PENDING', N'CONFIRMED', N'PROCESSING', N'SHIPPED', N'COMPLETED');

        DECLARE @itemVariantId INT;
        DECLARE @itemSku NVARCHAR(50);
        DECLARE @itemCost DECIMAL(18, 2);
        OPEN order_item_cursor;
        FETCH NEXT FROM order_item_cursor INTO @orderItemId, @orderId, @orderCode, @itemVariantId, @quantity, @orderStatus, @createdAt, @itemSku, @itemCost;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @counter = 1;
            SET @allocationStatus = CASE WHEN @orderStatus IN (N'SHIPPED', N'COMPLETED') THEN N'SOLD' ELSE N'RESERVED' END;
            WHILE @counter <= @quantity
            BEGIN
                SET @unitCode = LEFT(CONCAT(N'LEGACY-', COALESCE(@itemSku, CONCAT(N'VARIANT-', @itemVariantId)), N'-ORDER-', @orderItemId, N'-', @counter), 100);
                INSERT INTO dbo.inventory_units (unit_code, variant_id, status, cost_price, received_at, updated_at)
                VALUES (@unitCode, @itemVariantId, @allocationStatus, @itemCost, COALESCE(@createdAt, SYSUTCDATETIME()), COALESCE(@createdAt, SYSUTCDATETIME()));
                SET @unitId = CONVERT(BIGINT, SCOPE_IDENTITY());
                INSERT INTO dbo.inventory_unit_allocations
                    (unit_id, order_id, order_item_id, reservation_ref, source_type, allocation_status, reserved_at, sold_at)
                VALUES
                    (@unitId, @orderId, @orderItemId, @orderCode, N'LEGACY_BACKFILL', @allocationStatus,
                     COALESCE(@createdAt, SYSUTCDATETIME()), CASE WHEN @allocationStatus = N'SOLD' THEN COALESCE(@createdAt, SYSUTCDATETIME()) ELSE NULL END);
                INSERT INTO dbo.inventory_unit_events
                    (unit_id, variant_id, event_type, to_status, order_id, order_item_id, source_type, source_ref, note, created_at)
                VALUES
                    (@unitId, @itemVariantId, N'LEGACY_BACKFILL', @allocationStatus, @orderId, @orderItemId,
                     N'LEGACY_BACKFILL', @orderCode, N'Khởi tạo truy vết từ đơn hàng hiện hữu', COALESCE(@createdAt, SYSUTCDATETIME()));
                SET @counter += 1;
            END;
            FETCH NEXT FROM order_item_cursor INTO @orderItemId, @orderId, @orderCode, @itemVariantId, @quantity, @orderStatus, @createdAt, @itemSku, @itemCost;
        END;
        CLOSE order_item_cursor;
        DEALLOCATE order_item_cursor;

        /* Preserve holds that are still waiting for a SePay transfer. */
        IF OBJECT_ID(N'dbo.sepay_checkout_sessions', N'U') IS NOT NULL
        BEGIN
            DECLARE @sessionCode NVARCHAR(50);
            DECLARE @sessionItems NVARCHAR(MAX);
            DECLARE @sessionVariantId INT;
            DECLARE @sessionQuantity INT;
            DECLARE @sessionLineNo INT;
            DECLARE @sessionCost DECIMAL(18, 2);

            DECLARE session_cursor CURSOR LOCAL FAST_FORWARD FOR
                SELECT code, items
                FROM dbo.sepay_checkout_sessions
                WHERE expired = 0 AND order_id IS NULL;
            OPEN session_cursor;
            FETCH NEXT FROM session_cursor INTO @sessionCode, @sessionItems;
            WHILE @@FETCH_STATUS = 0
            BEGIN
                DECLARE session_item_cursor CURSOR LOCAL FAST_FORWARD FOR
                    SELECT j.variant_id, j.quantity, COALESCE(j.line_no, CONVERT(INT, raw.[key])),
                           COALESCE(pv.cost_price, p.cost_price)
                    FROM OPENJSON(@sessionItems) raw
                    CROSS APPLY OPENJSON(raw.value)
                    WITH (
                        variant_id INT '$.variant_id',
                        quantity INT '$.quantity',
                        line_no INT '$.line_no'
                    ) j
                    JOIN dbo.product_variants pv ON pv.id = j.variant_id
                    JOIN dbo.products p ON p.id = pv.product_id
                    WHERE j.quantity > 0;
                OPEN session_item_cursor;
                FETCH NEXT FROM session_item_cursor INTO @sessionVariantId, @sessionQuantity, @sessionLineNo, @sessionCost;
                WHILE @@FETCH_STATUS = 0
                BEGIN
                    SET @counter = 1;
                    WHILE @counter <= @sessionQuantity
                    BEGIN
                        SET @unitCode = LEFT(CONCAT(N'LEGACY-', @sessionVariantId, N'-SEPAY-', @sessionCode, N'-', @counter), 100);
                        INSERT INTO dbo.inventory_units (unit_code, variant_id, status, cost_price)
                        VALUES (@unitCode, @sessionVariantId, N'RESERVED', @sessionCost);
                        SET @unitId = CONVERT(BIGINT, SCOPE_IDENTITY());
                        INSERT INTO dbo.inventory_unit_allocations
                            (unit_id, reservation_ref, source_type, line_no, allocation_status)
                        VALUES
                            (@unitId, @sessionCode, N'SEPAY_SESSION', @sessionLineNo, N'RESERVED');
                        INSERT INTO dbo.inventory_unit_events
                            (unit_id, variant_id, event_type, to_status, source_type, source_ref, note)
                        VALUES
                            (@unitId, @sessionVariantId, N'LEGACY_BACKFILL', N'RESERVED',
                             N'SEPAY_SESSION', @sessionCode, N'Khởi tạo truy vết cho phiên SePay đang giữ kho');
                        SET @counter += 1;
                    END;
                    FETCH NEXT FROM session_item_cursor INTO @sessionVariantId, @sessionQuantity, @sessionLineNo, @sessionCost;
                END;
                CLOSE session_item_cursor;
                DEALLOCATE session_item_cursor;
                FETCH NEXT FROM session_cursor INTO @sessionCode, @sessionItems;
            END;
            CLOSE session_cursor;
            DEALLOCATE session_cursor;
        END;
    END;

    SELECT N'inventory_units' AS table_name, COUNT(*) AS row_count FROM dbo.inventory_units
    UNION ALL
    SELECT N'inventory_unit_allocations', COUNT(*) FROM dbo.inventory_unit_allocations
    UNION ALL
    SELECT N'inventory_unit_events', COUNT(*) FROM dbo.inventory_unit_events;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- Migration: Bổ sung các bảng và cột phục vụ đối soát tài chính, dòng tiền, hoàn tiền,
-- biến động tồn kho, giá vốn, lịch sử đơn hàng và lịch sử hạng thành viên.

IF COL_LENGTH('dbo.orders', 'completed_at') IS NULL
    ALTER TABLE dbo.orders ADD completed_at DATETIME2 NULL;
IF COL_LENGTH('dbo.orders', 'paid_at') IS NULL
    ALTER TABLE dbo.orders ADD paid_at DATETIME2 NULL;

IF COL_LENGTH('dbo.products', 'cost_price') IS NULL
    ALTER TABLE dbo.products ADD cost_price DECIMAL(18, 2) NULL;

IF COL_LENGTH('dbo.product_variants', 'cost_price') IS NULL
    ALTER TABLE dbo.product_variants ADD cost_price DECIMAL(18, 2) NULL;

IF COL_LENGTH('dbo.order_items', 'unit_cost') IS NULL
    ALTER TABLE dbo.order_items ADD unit_cost DECIMAL(18, 2) NULL;
GO

-- 1. Lịch sử chuyển trạng thái đơn hàng (đo thời gian xử lý & giao hàng)
IF OBJECT_ID('dbo.order_status_history', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.order_status_history (
        id INT IDENTITY(1,1) PRIMARY KEY,
        order_id INT NOT NULL REFERENCES dbo.orders(id) ON DELETE CASCADE,
        from_status NVARCHAR(30) NULL,
        to_status NVARCHAR(30) NOT NULL,
        changed_by INT NULL REFERENCES dbo.users(id) ON DELETE SET NULL,
        note NVARCHAR(500) NULL,
        changed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_order_status_history_order ON dbo.order_status_history(order_id, changed_at);
END;
GO

-- 2. Giao dịch SePay hợp lệ chưa khớp mã đơn / phiên thanh toán (phục vụ đối soát)
IF OBJECT_ID('dbo.sepay_unmatched_transactions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.sepay_unmatched_transactions (
        id INT IDENTITY(1,1) PRIMARY KEY,
        transaction_code NVARCHAR(64) NOT NULL UNIQUE,
        gateway NVARCHAR(64) NULL,
        transfer_type NVARCHAR(20) NOT NULL DEFAULT N'in',
        amount DECIMAL(18, 2) NOT NULL CHECK (amount > 0),
        content NVARCHAR(MAX) NULL,
        matched_status NVARCHAR(30) NOT NULL DEFAULT N'UNMATCHED', -- UNMATCHED, MATCHED, IGNORED
        matched_order_code NVARCHAR(50) NULL,
        matched_by INT NULL REFERENCES dbo.users(id) ON DELETE SET NULL,
        matched_at DATETIME2 NULL,
        raw_payload NVARCHAR(MAX) NULL,
        received_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_sepay_unmatched_status ON dbo.sepay_unmatched_transactions(matched_status, received_at DESC);
END;
GO

-- 3. Nhật ký hoàn tiền chi tiết (hỗ trợ hoàn 1 phần hoặc toàn phần theo dòng hàng / giao dịch)
IF OBJECT_ID('dbo.refund_records', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.refund_records (
        id INT IDENTITY(1,1) PRIMARY KEY,
        refund_code NVARCHAR(64) NOT NULL UNIQUE,
        order_id INT NOT NULL REFERENCES dbo.orders(id),
        order_item_id INT NULL REFERENCES dbo.order_items(id),
        payment_transaction_id INT NULL REFERENCES dbo.payment_transactions(id),
        amount DECIMAL(18, 2) NOT NULL CHECK (amount > 0),
        reason NVARCHAR(500) NOT NULL,
        status NVARCHAR(30) NOT NULL DEFAULT N'CONFIRMED', -- PENDING, CONFIRMED, REJECTED
        processed_by INT NULL REFERENCES dbo.users(id) ON DELETE SET NULL,
        processed_by_name NVARCHAR(100) NULL,
        refunded_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_refund_records_order ON dbo.refund_records(order_id, status, refunded_at);
END;
GO

-- 4. Sổ biến động tồn kho chung (nhập, xuất, giữ kho, giải phóng, trả hàng theo biến thể)
IF OBJECT_ID('dbo.inventory_movements', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.inventory_movements (
        id INT IDENTITY(1,1) PRIMARY KEY,
        variant_id INT NOT NULL REFERENCES dbo.product_variants(id) ON DELETE CASCADE,
        product_id INT NOT NULL,
        movement_type NVARCHAR(30) NOT NULL, -- IMPORT, EXPORT, RESERVE, RELEASE, RETURN, SALE
        quantity_delta INT NOT NULL,
        stock_before INT NULL,
        stock_after INT NULL,
        source_type NVARCHAR(50) NOT NULL, -- ORDER, SEPAY_SESSION, INVENTORY_ADJUST, BATCH_IMPORT, REFUND
        source_ref NVARCHAR(100) NULL,
        note NVARCHAR(500) NULL,
        actor_id INT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_inventory_movements_variant_time ON dbo.inventory_movements(variant_id, created_at DESC);
    CREATE INDEX IX_inventory_movements_product_time ON dbo.inventory_movements(product_id, created_at DESC);
END;
GO

-- 5. Lịch sử thay đổi hạng thành viên
IF OBJECT_ID('dbo.membership_history', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.membership_history (
        id INT IDENTITY(1,1) PRIMARY KEY,
        user_id INT NOT NULL REFERENCES dbo.users(id) ON DELETE CASCADE,
        from_tier NVARCHAR(30) NULL,
        to_tier NVARCHAR(30) NOT NULL,
        reason NVARCHAR(500) NULL,
        updated_by INT NULL,
        updated_by_name NVARCHAR(100) NULL,
        changed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_membership_history_user ON dbo.membership_history(user_id, changed_at DESC);
END;
GO

-- Đồng bộ dữ liệu nền cho đơn đã hoàn thành hoặc đã thanh toán trước khi migration
UPDATE o
SET paid_at = COALESCE(
  o.paid_at,
  (SELECT MIN(pt.paid_at) FROM dbo.payment_transactions pt WHERE pt.order_id = o.id AND pt.status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA')),
  CASE WHEN o.payment_status = 'PAID' THEN o.created_at ELSE NULL END
),
completed_at = COALESCE(
  o.completed_at,
  CASE WHEN o.status = 'COMPLETED' THEN o.created_at ELSE NULL END
)
FROM dbo.orders o
WHERE o.paid_at IS NULL OR (o.status = 'COMPLETED' AND o.completed_at IS NULL);
GO

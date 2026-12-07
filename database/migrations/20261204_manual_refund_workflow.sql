-- Luồng yêu cầu hoàn tiền thủ công:
-- PENDING -> APPROVED -> CONFIRMED
-- Hệ thống chỉ ghi nhận yêu cầu và đối soát; admin tự chuyển khoản ngoài hệ thống.

IF COL_LENGTH('dbo.orders', 'refund_eligible') IS NULL
BEGIN
    ALTER TABLE dbo.orders ADD refund_eligible BIT NOT NULL CONSTRAINT DF_orders_refund_eligible DEFAULT (1);
END;
IF COL_LENGTH('dbo.orders', 'refund_exclusion_reason') IS NULL
BEGIN
    ALTER TABLE dbo.orders ADD refund_exclusion_reason NVARCHAR(500) NULL;
END;
GO

IF COL_LENGTH('dbo.refund_records', 'request_type') IS NULL
    ALTER TABLE dbo.refund_records ADD request_type NVARCHAR(40) NULL;
IF COL_LENGTH('dbo.refund_records', 'requested_by') IS NULL
    ALTER TABLE dbo.refund_records ADD requested_by INT NULL;
IF COL_LENGTH('dbo.refund_records', 'requested_by_name') IS NULL
    ALTER TABLE dbo.refund_records ADD requested_by_name NVARCHAR(100) NULL;
IF COL_LENGTH('dbo.refund_records', 'requested_at') IS NULL
    ALTER TABLE dbo.refund_records ADD requested_at DATETIME2 NULL;
IF COL_LENGTH('dbo.refund_records', 'approved_by') IS NULL
    ALTER TABLE dbo.refund_records ADD approved_by INT NULL;
IF COL_LENGTH('dbo.refund_records', 'approved_by_name') IS NULL
    ALTER TABLE dbo.refund_records ADD approved_by_name NVARCHAR(100) NULL;
IF COL_LENGTH('dbo.refund_records', 'approved_at') IS NULL
    ALTER TABLE dbo.refund_records ADD approved_at DATETIME2 NULL;
IF COL_LENGTH('dbo.refund_records', 'rejection_reason') IS NULL
    ALTER TABLE dbo.refund_records ADD rejection_reason NVARCHAR(500) NULL;
IF COL_LENGTH('dbo.refund_records', 'payout_method') IS NULL
    ALTER TABLE dbo.refund_records ADD payout_method NVARCHAR(40) NULL;
IF COL_LENGTH('dbo.refund_records', 'bank_name') IS NULL
    ALTER TABLE dbo.refund_records ADD bank_name NVARCHAR(120) NULL;
IF COL_LENGTH('dbo.refund_records', 'bank_account_name') IS NULL
    ALTER TABLE dbo.refund_records ADD bank_account_name NVARCHAR(160) NULL;
IF COL_LENGTH('dbo.refund_records', 'bank_account_number') IS NULL
    ALTER TABLE dbo.refund_records ADD bank_account_number NVARCHAR(80) NULL;
IF COL_LENGTH('dbo.refund_records', 'customer_note') IS NULL
    ALTER TABLE dbo.refund_records ADD customer_note NVARCHAR(1000) NULL;
IF COL_LENGTH('dbo.refund_records', 'transfer_reference') IS NULL
    ALTER TABLE dbo.refund_records ADD transfer_reference NVARCHAR(120) NULL;
IF COL_LENGTH('dbo.refund_records', 'transferred_at') IS NULL
    ALTER TABLE dbo.refund_records ADD transferred_at DATETIME2 NULL;
GO

UPDATE dbo.refund_records
SET request_type = COALESCE(request_type, N'ORDER_CANCELLATION'),
    payout_method = COALESCE(payout_method, N'MANUAL_BANK_TRANSFER'),
    requested_at = COALESCE(requested_at, created_at)
WHERE request_type IS NULL OR payout_method IS NULL OR requested_at IS NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_refund_records_workflow_status' AND object_id = OBJECT_ID('dbo.refund_records')
)
BEGIN
    CREATE INDEX IX_refund_records_workflow_status
        ON dbo.refund_records(status, requested_at DESC, created_at DESC);
END;
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_refund_records_requested_by' AND object_id = OBJECT_ID('dbo.refund_records')
)
BEGIN
    CREATE INDEX IX_refund_records_requested_by
        ON dbo.refund_records(requested_by, created_at DESC);
END;
GO

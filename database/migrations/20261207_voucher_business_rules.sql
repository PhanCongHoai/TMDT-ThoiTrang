/* Business invariants for voucher quota and campaign configuration. */

IF OBJECT_ID(N'dbo.voucher_templates', N'U') IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_voucher_templates_issued_limit' AND parent_object_id = OBJECT_ID(N'dbo.voucher_templates'))
        ALTER TABLE dbo.voucher_templates ADD CONSTRAINT CK_voucher_templates_issued_limit CHECK (issuance_limit IS NULL OR issued_count <= issuance_limit);
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_voucher_templates_valid_days_max' AND parent_object_id = OBJECT_ID(N'dbo.voucher_templates'))
        ALTER TABLE dbo.voucher_templates ADD CONSTRAINT CK_voucher_templates_valid_days_max CHECK (valid_days IS NULL OR valid_days <= 3650);
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_voucher_templates_max_discount' AND parent_object_id = OBJECT_ID(N'dbo.voucher_templates'))
        ALTER TABLE dbo.voucher_templates ADD CONSTRAINT CK_voucher_templates_max_discount CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0);
END;
GO

IF OBJECT_ID(N'dbo.voucher_campaigns', N'U') IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_voucher_campaigns_max_recipients' AND parent_object_id = OBJECT_ID(N'dbo.voucher_campaigns'))
        ALTER TABLE dbo.voucher_campaigns ADD CONSTRAINT CK_voucher_campaigns_max_recipients CHECK (max_recipients IS NULL OR max_recipients > 0);
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_voucher_campaigns_per_customer_max' AND parent_object_id = OBJECT_ID(N'dbo.voucher_campaigns'))
        ALTER TABLE dbo.voucher_campaigns ADD CONSTRAINT CK_voucher_campaigns_per_customer_max CHECK (per_customer BETWEEN 1 AND 20);
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_voucher_campaigns_valid_days_max' AND parent_object_id = OBJECT_ID(N'dbo.voucher_campaigns'))
        ALTER TABLE dbo.voucher_campaigns ADD CONSTRAINT CK_voucher_campaigns_valid_days_max CHECK (valid_days IS NULL OR valid_days BETWEEN 1 AND 3650);
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_voucher_campaigns_dates' AND parent_object_id = OBJECT_ID(N'dbo.voucher_campaigns'))
        ALTER TABLE dbo.voucher_campaigns ADD CONSTRAINT CK_voucher_campaigns_dates CHECK (
            (claim_starts_at IS NULL OR claim_ends_at IS NULL OR claim_ends_at > claim_starts_at)
            AND (claim_starts_at IS NULL OR use_expiry_date IS NULL OR use_expiry_date > claim_starts_at)
        );
END;
GO

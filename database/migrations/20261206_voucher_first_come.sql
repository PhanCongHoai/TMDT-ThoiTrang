IF OBJECT_ID(N'dbo.voucher_campaigns', N'U') IS NOT NULL
BEGIN
    IF EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = N'CK_voucher_campaigns_mode'
          AND parent_object_id = OBJECT_ID(N'dbo.voucher_campaigns')
    )
        ALTER TABLE dbo.voucher_campaigns DROP CONSTRAINT CK_voucher_campaigns_mode;

    ALTER TABLE dbo.voucher_campaigns
      ADD CONSTRAINT CK_voucher_campaigns_mode
      CHECK (issuance_mode IN (N'MANUAL', N'CAMPAIGN', N'FIRST_COME'));
END;
GO

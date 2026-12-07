/*
  Rollback for 20261205_voucher_wallet.sql.
  Intentionally excluded by backend/scripts/migrate.js. Review and run only
  after an explicit backup and deployment approval; it removes voucher data.
*/

IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_orders_customer_voucher')
    ALTER TABLE dbo.orders DROP CONSTRAINT FK_orders_customer_voucher;
IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_sepay_sessions_customer_voucher')
    ALTER TABLE dbo.sepay_checkout_sessions DROP CONSTRAINT FK_sepay_sessions_customer_voucher;
IF COL_LENGTH(N'dbo.orders', N'customer_voucher_id') IS NOT NULL
    ALTER TABLE dbo.orders DROP COLUMN customer_voucher_id;
IF COL_LENGTH(N'dbo.sepay_checkout_sessions', N'customer_voucher_id') IS NOT NULL
    ALTER TABLE dbo.sepay_checkout_sessions DROP COLUMN customer_voucher_id;

IF OBJECT_ID(N'dbo.voucher_audit_logs', N'U') IS NOT NULL DROP TABLE dbo.voucher_audit_logs;
IF OBJECT_ID(N'dbo.voucher_email_deliveries', N'U') IS NOT NULL DROP TABLE dbo.voucher_email_deliveries;
IF OBJECT_ID(N'dbo.voucher_notifications', N'U') IS NOT NULL DROP TABLE dbo.voucher_notifications;
IF OBJECT_ID(N'dbo.voucher_issuance_recipients', N'U') IS NOT NULL DROP TABLE dbo.voucher_issuance_recipients;
IF OBJECT_ID(N'dbo.customer_vouchers', N'U') IS NOT NULL DROP TABLE dbo.customer_vouchers;
IF OBJECT_ID(N'dbo.voucher_issuance_batches', N'U') IS NOT NULL DROP TABLE dbo.voucher_issuance_batches;
IF OBJECT_ID(N'dbo.voucher_campaigns', N'U') IS NOT NULL DROP TABLE dbo.voucher_campaigns;
IF OBJECT_ID(N'dbo.voucher_templates', N'U') IS NOT NULL DROP TABLE dbo.voucher_templates;

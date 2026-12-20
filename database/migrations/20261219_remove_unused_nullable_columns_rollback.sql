/* Rollback for 20261219_remove_unused_nullable_columns.sql.
   Recreates the columns only; previously NULL data cannot be restored. */
IF COL_LENGTH(N'dbo.voucher_issuance_recipients', N'notification_id') IS NULL
    ALTER TABLE dbo.voucher_issuance_recipients ADD notification_id BIGINT NULL;

IF COL_LENGTH(N'dbo.MLTrainingLogs', N'baseline_mae') IS NULL
    ALTER TABLE dbo.MLTrainingLogs ADD baseline_mae DECIMAL(12, 4) NULL;

IF COL_LENGTH(N'dbo.MLModelVersions', N'hyperparameters_json') IS NULL
    ALTER TABLE dbo.MLModelVersions ADD hyperparameters_json NVARCHAR(MAX) NULL;

IF COL_LENGTH(N'dbo.MLModelVersions', N'artifact_path') IS NULL
    ALTER TABLE dbo.MLModelVersions ADD artifact_path NVARCHAR(500) NULL;

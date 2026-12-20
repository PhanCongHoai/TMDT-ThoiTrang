/*
  Remove nullable columns confirmed unused by the current backend.
  All target columns were verified as 100% NULL in the live database.
*/
IF COL_LENGTH(N'dbo.voucher_issuance_recipients', N'notification_id') IS NOT NULL
    ALTER TABLE dbo.voucher_issuance_recipients DROP COLUMN notification_id;

IF COL_LENGTH(N'dbo.MLTrainingLogs', N'baseline_mae') IS NOT NULL
    ALTER TABLE dbo.MLTrainingLogs DROP COLUMN baseline_mae;

IF COL_LENGTH(N'dbo.MLModelVersions', N'hyperparameters_json') IS NOT NULL
    ALTER TABLE dbo.MLModelVersions DROP COLUMN hyperparameters_json;

IF COL_LENGTH(N'dbo.MLModelVersions', N'artifact_path') IS NOT NULL
    ALTER TABLE dbo.MLModelVersions DROP COLUMN artifact_path;

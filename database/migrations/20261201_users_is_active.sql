IF COL_LENGTH('dbo.users', 'is_active') IS NULL
BEGIN
  ALTER TABLE dbo.users
  ADD is_active BIT NOT NULL
    CONSTRAINT DF_users_is_active DEFAULT 1 WITH VALUES;
END;
GO

IF COL_LENGTH('dbo.users', 'locked_reason') IS NULL
BEGIN
  ALTER TABLE dbo.users
  ADD locked_reason NVARCHAR(500) NULL;
END;
GO

IF COL_LENGTH('dbo.users', 'locked_at') IS NULL
BEGIN
  ALTER TABLE dbo.users
  ADD locked_at DATETIME2 NULL;
END;
GO

UPDATE dbo.users SET is_active = 1 WHERE is_active IS NULL;
GO

IF OBJECT_ID('dbo.account_status_history', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.account_status_history (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL,
    action NVARCHAR(20) NOT NULL,
    reason NVARCHAR(500) NULL,
    email_sent BIT NOT NULL CONSTRAINT DF_account_status_history_email_sent DEFAULT 0,
    acted_by INT NULL,
    acted_by_name NVARCHAR(120) NULL,
    acted_at DATETIME2 NOT NULL CONSTRAINT DF_account_status_history_acted_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_AccountStatusHistory_Users FOREIGN KEY (user_id) REFERENCES dbo.users(id)
  );
END;
GO

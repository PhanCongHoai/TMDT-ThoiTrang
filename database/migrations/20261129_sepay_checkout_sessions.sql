IF OBJECT_ID('dbo.sepay_checkout_sessions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.sepay_checkout_sessions (
        code NVARCHAR(50) NOT NULL PRIMARY KEY,
        user_id INT NULL REFERENCES dbo.users(id) ON DELETE SET NULL,
        request_key UNIQUEIDENTIFIER NULL,
        request_hash CHAR(64) NULL,
        order_data NVARCHAR(MAX) NOT NULL,
        items NVARCHAR(MAX) NOT NULL,
        coupon_id INT NULL,
        total_amount DECIMAL(18,2) NOT NULL,
        received_amount DECIMAL(18,2) NOT NULL DEFAULT 0,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        expires_at DATETIME2 NOT NULL,
        expired BIT NOT NULL DEFAULT 0,
        order_id INT NULL REFERENCES dbo.orders(id),
        CHECK (ISJSON(order_data) = 1 AND ISJSON(items) = 1)
    );
    CREATE UNIQUE INDEX UX_sepay_checkout_session_request
        ON dbo.sepay_checkout_sessions(user_id, request_key) WHERE request_key IS NOT NULL;
    CREATE INDEX IX_sepay_checkout_session_expiry
        ON dbo.sepay_checkout_sessions(expires_at) WHERE expired = 0 AND order_id IS NULL;
END;
GO
IF OBJECT_ID('dbo.sepay_checkout_transfers', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.sepay_checkout_transfers (
        transaction_code NVARCHAR(64) NOT NULL PRIMARY KEY,
        checkout_code NVARCHAR(50) NOT NULL REFERENCES dbo.sepay_checkout_sessions(code),
        amount DECIMAL(18,2) NOT NULL CHECK (amount > 0),
        paid_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        late BIT NOT NULL
    );
END;

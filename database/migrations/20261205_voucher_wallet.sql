/*
  AURALIÈ - Voucher wallet and admin issuance
  SQL Server migration. Idempotent and safe to re-run.
  The migration creates a private customer voucher wallet without changing
  the existing public coupons contract used by the current checkout.
*/

IF OBJECT_ID(N'dbo.voucher_templates', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.voucher_templates (
        id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_voucher_templates PRIMARY KEY,
        name NVARCHAR(150) NOT NULL,
        description NVARCHAR(1000) NULL,
        voucher_type NVARCHAR(30) NOT NULL CONSTRAINT DF_voucher_templates_type DEFAULT (N'PERCENT'),
        discount_value DECIMAL(18,2) NOT NULL CONSTRAINT DF_voucher_templates_value DEFAULT (0),
        min_order_amount DECIMAL(18,2) NOT NULL CONSTRAINT DF_voucher_templates_min_order DEFAULT (0),
        max_discount_amount DECIMAL(18,2) NULL,
        category_id INT NULL,
        member_tier NVARCHAR(30) NULL,
        issuance_limit INT NULL,
        issued_count INT NOT NULL CONSTRAINT DF_voucher_templates_issued DEFAULT (0),
        valid_days INT NULL,
        expiry_date DATETIME2 NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_voucher_templates_status DEFAULT (N'ACTIVE'),
        is_active BIT NOT NULL CONSTRAINT DF_voucher_templates_active DEFAULT (1),
        created_by INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_templates_created DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_templates_updated DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_voucher_templates_type CHECK (voucher_type IN (N'PERCENT', N'FIXED', N'FREE_SHIPPING', N'CATEGORY_PERCENT', N'MEMBER_PERCENT')),
        CONSTRAINT CK_voucher_templates_status CHECK (status IN (N'DRAFT', N'ACTIVE', N'LOCKED', N'EXPIRED')),
        CONSTRAINT CK_voucher_templates_value CHECK (discount_value >= 0),
        CONSTRAINT CK_voucher_templates_min_order CHECK (min_order_amount >= 0),
        CONSTRAINT CK_voucher_templates_limit CHECK (issuance_limit IS NULL OR issuance_limit > 0),
        CONSTRAINT CK_voucher_templates_issued CHECK (issued_count >= 0),
        CONSTRAINT CK_voucher_templates_valid_days CHECK (valid_days IS NULL OR valid_days > 0),
        CONSTRAINT FK_voucher_templates_category FOREIGN KEY (category_id) REFERENCES dbo.categories(id),
        CONSTRAINT FK_voucher_templates_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id)
    );
END;
GO

IF OBJECT_ID(N'dbo.voucher_campaigns', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.voucher_campaigns (
        id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_voucher_campaigns PRIMARY KEY,
        campaign_code NVARCHAR(50) NOT NULL,
        name NVARCHAR(180) NOT NULL,
        description NVARCHAR(1500) NULL,
        template_id INT NOT NULL,
        issuance_mode NVARCHAR(20) NOT NULL CONSTRAINT DF_voucher_campaigns_mode DEFAULT (N'CAMPAIGN'),
        target_rules_json NVARCHAR(MAX) NULL,
        filter_logic NVARCHAR(3) NOT NULL CONSTRAINT DF_voucher_campaigns_logic DEFAULT (N'AND'),
        max_recipients INT NULL,
        per_customer INT NOT NULL CONSTRAINT DF_voucher_campaigns_per_customer DEFAULT (1),
        allow_repeat BIT NOT NULL CONSTRAINT DF_voucher_campaigns_repeat DEFAULT (0),
        claim_starts_at DATETIME2 NULL,
        claim_ends_at DATETIME2 NULL,
        valid_days INT NULL,
        use_expiry_date DATETIME2 NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_voucher_campaigns_status DEFAULT (N'DRAFT'),
        total_target_count INT NOT NULL CONSTRAINT DF_voucher_campaigns_target_count DEFAULT (0),
        eligible_count INT NOT NULL CONSTRAINT DF_voucher_campaigns_eligible_count DEFAULT (0),
        issued_count INT NOT NULL CONSTRAINT DF_voucher_campaigns_issued_count DEFAULT (0),
        failed_count INT NOT NULL CONSTRAINT DF_voucher_campaigns_failed_count DEFAULT (0),
        created_by INT NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_campaigns_created DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_campaigns_updated DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_voucher_campaigns_code UNIQUE (campaign_code),
        CONSTRAINT CK_voucher_campaigns_mode CHECK (issuance_mode IN (N'MANUAL', N'CAMPAIGN')),
        CONSTRAINT CK_voucher_campaigns_logic CHECK (filter_logic IN (N'AND', N'OR')),
        CONSTRAINT CK_voucher_campaigns_status CHECK (status IN (N'DRAFT', N'SCHEDULED', N'ACTIVE', N'PAUSED', N'COMPLETED', N'CANCELLED')),
        CONSTRAINT CK_voucher_campaigns_per_customer CHECK (per_customer > 0),
        CONSTRAINT FK_voucher_campaigns_template FOREIGN KEY (template_id) REFERENCES dbo.voucher_templates(id),
        CONSTRAINT FK_voucher_campaigns_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id)
    );
END;
GO

IF OBJECT_ID(N'dbo.voucher_issuance_batches', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.voucher_issuance_batches (
        id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_voucher_issuance_batches PRIMARY KEY,
        batch_code NVARCHAR(64) NOT NULL,
        campaign_id INT NULL,
        template_id INT NOT NULL,
        source_type NVARCHAR(20) NOT NULL,
        idempotency_key NVARCHAR(100) NULL,
        created_by INT NOT NULL,
        reason NVARCHAR(500) NULL,
        internal_note NVARCHAR(1000) NULL,
        notification_title NVARCHAR(200) NULL,
        notification_content NVARCHAR(1000) NULL,
        per_customer INT NOT NULL CONSTRAINT DF_voucher_batches_per_customer DEFAULT (1),
        starts_at DATETIME2 NOT NULL,
        expires_at DATETIME2 NOT NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_voucher_batches_status DEFAULT (N'PENDING'),
        requested_count INT NOT NULL CONSTRAINT DF_voucher_batches_requested DEFAULT (0),
        eligible_count INT NOT NULL CONSTRAINT DF_voucher_batches_eligible DEFAULT (0),
        success_count INT NOT NULL CONSTRAINT DF_voucher_batches_success DEFAULT (0),
        failure_count INT NOT NULL CONSTRAINT DF_voucher_batches_failure DEFAULT (0),
        processed_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_batches_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_voucher_batches_code UNIQUE (batch_code),
        CONSTRAINT UQ_voucher_batches_idempotency UNIQUE (idempotency_key),
        CONSTRAINT CK_voucher_batches_source CHECK (source_type IN (N'MANUAL', N'CAMPAIGN')),
        CONSTRAINT CK_voucher_batches_status CHECK (status IN (N'PENDING', N'PROCESSING', N'COMPLETED', N'PARTIAL', N'FAILED', N'CANCELLED')),
        CONSTRAINT CK_voucher_batches_dates CHECK (expires_at > starts_at),
        CONSTRAINT FK_voucher_batches_campaign FOREIGN KEY (campaign_id) REFERENCES dbo.voucher_campaigns(id),
        CONSTRAINT FK_voucher_batches_template FOREIGN KEY (template_id) REFERENCES dbo.voucher_templates(id),
        CONSTRAINT FK_voucher_batches_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id)
    );
END;
GO

IF OBJECT_ID(N'dbo.customer_vouchers', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.customer_vouchers (
        id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_customer_vouchers PRIMARY KEY,
        user_id INT NOT NULL,
        template_id INT NOT NULL,
        campaign_id INT NULL,
        batch_id BIGINT NOT NULL,
        voucher_token UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_customer_vouchers_token DEFAULT (NEWSEQUENTIALID()),
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_customer_vouchers_status DEFAULT (N'AVAILABLE'),
        received_at DATETIME2 NOT NULL CONSTRAINT DF_customer_vouchers_received DEFAULT (SYSUTCDATETIME()),
        starts_at DATETIME2 NOT NULL,
        expires_at DATETIME2 NOT NULL,
        source_type NVARCHAR(20) NOT NULL,
        issued_by INT NOT NULL,
        reason NVARCHAR(500) NULL,
        internal_note NVARCHAR(1000) NULL,
        reserved_order_code NVARCHAR(50) NULL,
        reserved_until DATETIME2 NULL,
        used_order_id INT NULL,
        used_at DATETIME2 NULL,
        revoked_by INT NULL,
        revoked_at DATETIME2 NULL,
        revoke_reason NVARCHAR(500) NULL,
        email_status NVARCHAR(20) NOT NULL CONSTRAINT DF_customer_vouchers_email_status DEFAULT (N'NOT_CONFIGURED'),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_customer_vouchers_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_customer_vouchers_token UNIQUE (voucher_token),
        CONSTRAINT CK_customer_vouchers_status CHECK (status IN (N'AVAILABLE', N'RESERVED', N'USED', N'EXPIRED', N'REVOKED')),
        CONSTRAINT CK_customer_vouchers_source CHECK (source_type IN (N'MANUAL', N'CAMPAIGN')),
        CONSTRAINT CK_customer_vouchers_email_status CHECK (email_status IN (N'NOT_CONFIGURED', N'PENDING', N'SENT', N'FAILED')),
        CONSTRAINT CK_customer_vouchers_dates CHECK (expires_at > starts_at),
        CONSTRAINT FK_customer_vouchers_user FOREIGN KEY (user_id) REFERENCES dbo.users(id),
        CONSTRAINT FK_customer_vouchers_template FOREIGN KEY (template_id) REFERENCES dbo.voucher_templates(id),
        CONSTRAINT FK_customer_vouchers_campaign FOREIGN KEY (campaign_id) REFERENCES dbo.voucher_campaigns(id),
        CONSTRAINT FK_customer_vouchers_batch FOREIGN KEY (batch_id) REFERENCES dbo.voucher_issuance_batches(id),
        CONSTRAINT FK_customer_vouchers_issued_by FOREIGN KEY (issued_by) REFERENCES dbo.users(id),
        CONSTRAINT FK_customer_vouchers_used_order FOREIGN KEY (used_order_id) REFERENCES dbo.orders(id),
        CONSTRAINT FK_customer_vouchers_revoked_by FOREIGN KEY (revoked_by) REFERENCES dbo.users(id)
    );
END;
GO

IF OBJECT_ID(N'dbo.voucher_issuance_recipients', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.voucher_issuance_recipients (
        id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_voucher_issuance_recipients PRIMARY KEY,
        batch_id BIGINT NOT NULL,
        user_id INT NOT NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_voucher_recipients_status DEFAULT (N'PENDING'),
        customer_voucher_id BIGINT NULL,
        failure_reason NVARCHAR(500) NULL,
        notification_id BIGINT NULL,
        issued_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_recipients_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_voucher_recipients_batch_user UNIQUE (batch_id, user_id),
        CONSTRAINT CK_voucher_recipients_status CHECK (status IN (N'PENDING', N'ISSUED', N'SKIPPED', N'FAILED')),
        CONSTRAINT FK_voucher_recipients_batch FOREIGN KEY (batch_id) REFERENCES dbo.voucher_issuance_batches(id),
        CONSTRAINT FK_voucher_recipients_user FOREIGN KEY (user_id) REFERENCES dbo.users(id),
        CONSTRAINT FK_voucher_recipients_voucher FOREIGN KEY (customer_voucher_id) REFERENCES dbo.customer_vouchers(id)
    );
END;
GO

IF OBJECT_ID(N'dbo.voucher_notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.voucher_notifications (
        id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_voucher_notifications PRIMARY KEY,
        user_id INT NOT NULL,
        customer_voucher_id BIGINT NULL,
        notification_type NVARCHAR(40) NOT NULL CONSTRAINT DF_voucher_notifications_type DEFAULT (N'VOUCHER_ISSUED'),
        title NVARCHAR(200) NOT NULL,
        content NVARCHAR(1000) NOT NULL,
        is_read BIT NOT NULL CONSTRAINT DF_voucher_notifications_read DEFAULT (0),
        read_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_notifications_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_voucher_notifications_user FOREIGN KEY (user_id) REFERENCES dbo.users(id),
        CONSTRAINT FK_voucher_notifications_voucher FOREIGN KEY (customer_voucher_id) REFERENCES dbo.customer_vouchers(id)
    );
END;
GO

IF OBJECT_ID(N'dbo.voucher_email_deliveries', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.voucher_email_deliveries (
        id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_voucher_email_deliveries PRIMARY KEY,
        customer_voucher_id BIGINT NOT NULL,
        user_id INT NOT NULL,
        email NVARCHAR(150) NOT NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_voucher_email_status DEFAULT (N'PENDING'),
        attempts INT NOT NULL CONSTRAINT DF_voucher_email_attempts DEFAULT (0),
        last_error NVARCHAR(1000) NULL,
        sent_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_email_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_voucher_email_voucher UNIQUE (customer_voucher_id),
        CONSTRAINT CK_voucher_email_status CHECK (status IN (N'PENDING', N'SENT', N'FAILED', N'NOT_CONFIGURED')),
        CONSTRAINT FK_voucher_email_voucher FOREIGN KEY (customer_voucher_id) REFERENCES dbo.customer_vouchers(id),
        CONSTRAINT FK_voucher_email_user FOREIGN KEY (user_id) REFERENCES dbo.users(id)
    );
END;
GO

IF OBJECT_ID(N'dbo.voucher_audit_logs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.voucher_audit_logs (
        id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_voucher_audit_logs PRIMARY KEY,
        customer_voucher_id BIGINT NULL,
        batch_id BIGINT NULL,
        campaign_id INT NULL,
        action NVARCHAR(40) NOT NULL,
        from_status NVARCHAR(20) NULL,
        to_status NVARCHAR(20) NULL,
        actor_id INT NULL,
        actor_name NVARCHAR(120) NULL,
        reason NVARCHAR(500) NULL,
        metadata_json NVARCHAR(MAX) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_voucher_audit_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_voucher_audit_voucher FOREIGN KEY (customer_voucher_id) REFERENCES dbo.customer_vouchers(id),
        CONSTRAINT FK_voucher_audit_batch FOREIGN KEY (batch_id) REFERENCES dbo.voucher_issuance_batches(id),
        CONSTRAINT FK_voucher_audit_campaign FOREIGN KEY (campaign_id) REFERENCES dbo.voucher_campaigns(id),
        CONSTRAINT FK_voucher_audit_actor FOREIGN KEY (actor_id) REFERENCES dbo.users(id)
    );
END;
GO

IF COL_LENGTH(N'dbo.orders', N'customer_voucher_id') IS NULL
    ALTER TABLE dbo.orders ADD customer_voucher_id BIGINT NULL;
IF COL_LENGTH(N'dbo.sepay_checkout_sessions', N'customer_voucher_id') IS NULL
    ALTER TABLE dbo.sepay_checkout_sessions ADD customer_voucher_id BIGINT NULL;
IF COL_LENGTH(N'dbo.voucher_issuance_batches', N'allow_repeat') IS NULL
    ALTER TABLE dbo.voucher_issuance_batches ADD allow_repeat BIT NOT NULL CONSTRAINT DF_voucher_batches_allow_repeat DEFAULT (0);
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_orders_customer_voucher')
    ALTER TABLE dbo.orders ADD CONSTRAINT FK_orders_customer_voucher FOREIGN KEY (customer_voucher_id) REFERENCES dbo.customer_vouchers(id);
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_sepay_sessions_customer_voucher')
    ALTER TABLE dbo.sepay_checkout_sessions ADD CONSTRAINT FK_sepay_sessions_customer_voucher FOREIGN KEY (customer_voucher_id) REFERENCES dbo.customer_vouchers(id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_voucher_templates_status' AND object_id = OBJECT_ID(N'dbo.voucher_templates'))
    CREATE INDEX IX_voucher_templates_status ON dbo.voucher_templates(status, is_active, expiry_date);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_voucher_campaigns_status' AND object_id = OBJECT_ID(N'dbo.voucher_campaigns'))
    CREATE INDEX IX_voucher_campaigns_status ON dbo.voucher_campaigns(status, claim_starts_at, claim_ends_at);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_voucher_batches_campaign' AND object_id = OBJECT_ID(N'dbo.voucher_issuance_batches'))
    CREATE INDEX IX_voucher_batches_campaign ON dbo.voucher_issuance_batches(campaign_id, created_at DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_customer_vouchers_wallet' AND object_id = OBJECT_ID(N'dbo.customer_vouchers'))
    CREATE INDEX IX_customer_vouchers_wallet ON dbo.customer_vouchers(user_id, status, expires_at DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_customer_vouchers_template_user' AND object_id = OBJECT_ID(N'dbo.customer_vouchers'))
    CREATE INDEX IX_customer_vouchers_template_user ON dbo.customer_vouchers(template_id, user_id, campaign_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_voucher_recipients_status' AND object_id = OBJECT_ID(N'dbo.voucher_issuance_recipients'))
    CREATE INDEX IX_voucher_recipients_status ON dbo.voucher_issuance_recipients(batch_id, status, id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_voucher_notifications_user' AND object_id = OBJECT_ID(N'dbo.voucher_notifications'))
    CREATE INDEX IX_voucher_notifications_user ON dbo.voucher_notifications(user_id, is_read, created_at DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_voucher_audit_voucher' AND object_id = OBJECT_ID(N'dbo.voucher_audit_logs'))
    CREATE INDEX IX_voucher_audit_voucher ON dbo.voucher_audit_logs(customer_voucher_id, created_at DESC);
GO

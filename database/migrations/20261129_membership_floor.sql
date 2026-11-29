IF COL_LENGTH('dbo.users', 'vip_tier_floor') IS NULL
    ALTER TABLE dbo.users ADD vip_tier_floor NVARCHAR(30) NULL;

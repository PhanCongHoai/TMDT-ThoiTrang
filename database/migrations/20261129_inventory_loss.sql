IF COL_LENGTH('dbo.inventory_movements', 'unit_loss') IS NULL
    ALTER TABLE dbo.inventory_movements ADD unit_loss DECIMAL(18,2) NULL;

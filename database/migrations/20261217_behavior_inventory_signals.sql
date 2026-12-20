-- AURALIE: điểm bán chạy và cảnh báo tồn kho dựa trên hành vi + dự báo ML.
-- Chạy sau 20261112_behavior_and_ai_forecasting.sql.

IF OBJECT_ID('ProductForecasts', 'U') IS NULL
BEGIN
    THROW 51000, 'ProductForecasts must exist before applying behavior/inventory signals migration.', 1;
END
GO

IF COL_LENGTH('ProductForecasts', 'demand_score') IS NULL
BEGIN
    ALTER TABLE ProductForecasts
      ADD demand_score DECIMAL(8, 2) NOT NULL CONSTRAINT DF_ProductForecasts_DemandScore DEFAULT 0;
END
GO

IF COL_LENGTH('ProductForecasts', 'behavior_score') IS NULL
BEGIN
    ALTER TABLE ProductForecasts
      ADD behavior_score DECIMAL(8, 2) NOT NULL CONSTRAINT DF_ProductForecasts_BehaviorScore DEFAULT 0;
END
GO

IF COL_LENGTH('ProductForecasts', 'stock_pressure_score') IS NULL
BEGIN
    ALTER TABLE ProductForecasts
      ADD stock_pressure_score DECIMAL(8, 2) NOT NULL CONSTRAINT DF_ProductForecasts_StockPressureScore DEFAULT 0;
END
GO

IF COL_LENGTH('ProductForecasts', 'alert_reason') IS NULL
BEGIN
    ALTER TABLE ProductForecasts
      ADD alert_reason NVARCHAR(200) NULL;
END
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'IX_ProductForecast_DemandStock'
      AND object_id = OBJECT_ID('ProductForecasts')
)
BEGIN
    CREATE INDEX IX_ProductForecast_DemandStock
      ON ProductForecasts(forecast_base_date DESC, horizon_days, demand_score DESC, low_stock_risk);
END
GO

PRINT '[Migration] Added behavior and inventory signal columns to ProductForecasts';

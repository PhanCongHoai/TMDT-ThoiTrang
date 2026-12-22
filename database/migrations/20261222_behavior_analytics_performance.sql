-- Read-only analytics optimization: preserve all event and KPI logic while
-- making time-window reports seek by event/session time first.
IF OBJECT_ID('dbo.user_events', 'U') IS NOT NULL
AND NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_Events_Time_Name'
    AND object_id = OBJECT_ID('dbo.user_events')
)
BEGIN
  CREATE NONCLUSTERED INDEX IX_Events_Time_Name
    ON dbo.user_events (event_timestamp DESC, event_name)
    INCLUDE (session_id, anonymous_id, product_id, user_id);
END;

IF OBJECT_ID('dbo.user_sessions', 'U') IS NOT NULL
AND NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_Sessions_Started'
    AND object_id = OBJECT_ID('dbo.user_sessions')
)
BEGIN
  CREATE NONCLUSTERED INDEX IX_Sessions_Started
    ON dbo.user_sessions (started_at DESC)
    INCLUDE (session_id, anonymous_id, user_id, last_activity_at, ended_at);
END;

IF OBJECT_ID('dbo.user_sessions', 'U') IS NOT NULL
AND NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_Sessions_Activity_Ended'
    AND object_id = OBJECT_ID('dbo.user_sessions')
)
BEGIN
  CREATE NONCLUSTERED INDEX IX_Sessions_Activity_Ended
    ON dbo.user_sessions (last_activity_at DESC, ended_at)
    INCLUDE (session_id, anonymous_id, user_id);
END;

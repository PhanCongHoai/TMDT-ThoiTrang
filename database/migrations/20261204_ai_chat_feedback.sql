IF COL_LENGTH('dbo.ai_chat_messages', 'feedback_status') IS NULL
BEGIN
  ALTER TABLE dbo.ai_chat_messages
  ADD feedback_status NVARCHAR(20) NULL;
END;
GO

IF COL_LENGTH('dbo.ai_chat_messages', 'feedback_note') IS NULL
BEGIN
  ALTER TABLE dbo.ai_chat_messages
  ADD feedback_note NVARCHAR(500) NULL;
END;
GO

IF COL_LENGTH('dbo.ai_chat_messages', 'feedback_at') IS NULL
BEGIN
  ALTER TABLE dbo.ai_chat_messages
  ADD feedback_at DATETIME2 NULL;
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ai_chat_messages_feedback' AND object_id = OBJECT_ID('dbo.ai_chat_messages'))
  CREATE NONCLUSTERED INDEX IX_ai_chat_messages_feedback
    ON dbo.ai_chat_messages (feedback_status, feedback_at DESC)
    INCLUDE (session_id, intent_detected);
GO

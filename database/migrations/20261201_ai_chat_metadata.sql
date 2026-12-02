IF COL_LENGTH('dbo.ai_chat_messages', 'metadata_json') IS NULL
BEGIN
  ALTER TABLE dbo.ai_chat_messages
  ADD metadata_json NVARCHAR(MAX) NULL;
END;
GO

const { query } = require('../backend/src/config/db');

const tableSql = `
  SELECT TABLE_SCHEMA, TABLE_NAME
  FROM INFORMATION_SCHEMA.TABLES
  WHERE TABLE_TYPE = 'BASE TABLE'
  ORDER BY TABLE_SCHEMA, TABLE_NAME
`;

const fkSql = `
  SELECT fk.name AS fk_name,
         OBJECT_SCHEMA_NAME(fk.parent_object_id) AS parent_schema,
         OBJECT_NAME(fk.parent_object_id) AS parent_table,
         pc.name AS parent_column,
         OBJECT_SCHEMA_NAME(fk.referenced_object_id) AS ref_schema,
         OBJECT_NAME(fk.referenced_object_id) AS ref_table,
         rc.name AS ref_column
  FROM sys.foreign_keys fk
  JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
  JOIN sys.columns pc ON pc.object_id = fkc.parent_object_id AND pc.column_id = fkc.parent_column_id
  JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id
  ORDER BY parent_table, fk.name
`;

Promise.all([query(tableSql), query(fkSql)])
  .then(([tables, fks]) => {
    console.log(JSON.stringify({ tables: tables.recordset, fks: fks.recordset }, null, 2));
    process.exit(0);
  })
  .catch(error => {
    console.error(error);
    process.exit(1);
  });

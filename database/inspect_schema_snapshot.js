const fs = require('fs');
const path = require('path');
const sql = require('../backend/node_modules/mssql');

const config = {
  user: process.env.DB_USER || 'auralie_user',
  password: process.env.DB_PASSWORD || 'AuraliePassword2026@',
  server: process.env.DB_SERVER || '127.0.0.1',
  port: Number(process.env.DB_PORT || 1433),
  database: process.env.DB_NAME || 'AURALIE_FashionDB',
  options: { encrypt: false, trustServerCertificate: true, enableArithAbort: true },
  connectionTimeout: 30000,
  requestTimeout: 60000
};

async function main() {
  const pool = await sql.connect(config);
  const request = pool.request();
  const [db, tables, columns, keys, foreignKeys, indexes, checks, counts] = await Promise.all([
    request.query(`SELECT DB_NAME() AS database_name, @@SERVERNAME AS server_name, SERVERPROPERTY('ProductVersion') AS product_version, GETDATE() AS inspected_at`),
    request.query(`
      SELECT t.object_id, s.name AS schema_name, t.name AS table_name, t.create_date, t.modify_date
      FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id
      WHERE t.is_ms_shipped = 0 ORDER BY s.name, t.name`),
    request.query(`
      SELECT t.object_id, s.name AS schema_name, t.name AS table_name, c.column_id, c.name AS column_name,
        ty.name AS data_type, c.max_length, c.precision, c.scale, c.is_nullable, c.is_identity,
        dc.definition AS default_definition
      FROM sys.tables t
      JOIN sys.schemas s ON s.schema_id = t.schema_id
      JOIN sys.columns c ON c.object_id = t.object_id
      JOIN sys.types ty ON ty.user_type_id = c.user_type_id
      LEFT JOIN sys.default_constraints dc ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
      WHERE t.is_ms_shipped = 0
      ORDER BY s.name, t.name, c.column_id`),
    request.query(`
      SELECT t.object_id, i.name AS constraint_name, i.is_unique, ic.key_ordinal, c.name AS column_name,
        CASE WHEN i.is_primary_key = 1 THEN 'PRIMARY KEY' ELSE 'UNIQUE' END AS constraint_type
      FROM sys.tables t
      JOIN sys.indexes i ON i.object_id=t.object_id AND (i.is_primary_key=1 OR i.is_unique_constraint=1)
      JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
      JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
      WHERE t.is_ms_shipped=0 ORDER BY t.name, i.name, ic.key_ordinal`),
    request.query(`
      SELECT fk.parent_object_id AS object_id, fk.name AS constraint_name, pc.name AS column_name,
        rs.name AS referenced_schema, rt.name AS referenced_table, rc.name AS referenced_column,
        fk.delete_referential_action_desc AS on_delete, fk.update_referential_action_desc AS on_update
      FROM sys.foreign_keys fk
      JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id=fk.object_id
      JOIN sys.tables pt ON pt.object_id=fk.parent_object_id
      JOIN sys.schemas ps ON ps.schema_id=pt.schema_id
      JOIN sys.columns pc ON pc.object_id=fk.parent_object_id AND pc.column_id=fkc.parent_column_id
      JOIN sys.tables rt ON rt.object_id=fk.referenced_object_id
      JOIN sys.schemas rs ON rs.schema_id=rt.schema_id
      JOIN sys.columns rc ON rc.object_id=fk.referenced_object_id AND rc.column_id=fkc.referenced_column_id
      WHERE pt.is_ms_shipped=0 ORDER BY pt.name, fk.name`),
    request.query(`
      SELECT t.object_id, i.name AS index_name, i.is_unique, i.is_primary_key, i.is_unique_constraint,
        ic.key_ordinal, ic.is_included_column, c.name AS column_name
      FROM sys.tables t JOIN sys.indexes i ON i.object_id=t.object_id AND i.index_id > 0
      JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
      JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
      WHERE t.is_ms_shipped=0 AND i.name IS NOT NULL
      ORDER BY t.name, i.name, ic.key_ordinal`),
    request.query(`
      SELECT t.object_id, cc.name AS constraint_name, cc.definition
      FROM sys.tables t JOIN sys.check_constraints cc ON cc.parent_object_id=t.object_id
      WHERE t.is_ms_shipped=0 ORDER BY t.name, cc.name`),
    request.query(`
      SELECT t.object_id, SUM(CASE WHEN p.index_id IN (0,1) THEN p.rows ELSE 0 END) AS row_count
      FROM sys.tables t LEFT JOIN sys.partitions p ON p.object_id=t.object_id
      WHERE t.is_ms_shipped=0 GROUP BY t.object_id`)
  ]);
  const snapshot = {
    database: db.recordset[0],
    tables: tables.recordset,
    columns: columns.recordset,
    keys: keys.recordset,
    foreignKeys: foreignKeys.recordset,
    indexes: indexes.recordset,
    checks: checks.recordset,
    counts: counts.recordset
  };
  const output = path.resolve(__dirname, 'schema_snapshot.generated.json');
  fs.writeFileSync(output, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(JSON.stringify({ output, database: snapshot.database, tableCount: snapshot.tables.length }));
  await pool.close();
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

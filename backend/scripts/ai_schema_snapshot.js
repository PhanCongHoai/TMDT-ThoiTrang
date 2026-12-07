const { query, poolPromise } = require('../src/config/db');

(async () => {
  try {
    const tables = (await query(`
      SELECT TABLE_SCHEMA, TABLE_NAME
      FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_TYPE = 'BASE TABLE'
      ORDER BY TABLE_SCHEMA, TABLE_NAME
    `)).recordset;
    const columns = (await query(`
      SELECT TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, DATA_TYPE,
             CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION, IS_NULLABLE, COLUMN_DEFAULT
      FROM INFORMATION_SCHEMA.COLUMNS
      ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION
    `)).recordset;
    const keys = (await query(`
      SELECT tc.TABLE_SCHEMA, tc.TABLE_NAME, kcu.COLUMN_NAME,
             tc.CONSTRAINT_TYPE, tc.CONSTRAINT_NAME,
             rc.UNIQUE_CONSTRAINT_SCHEMA, rc.UNIQUE_CONSTRAINT_NAME,
             kcu_ref.TABLE_NAME AS REFERENCED_TABLE,
             kcu_ref.COLUMN_NAME AS REFERENCED_COLUMN
      FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
      JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
        ON tc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
       AND tc.TABLE_SCHEMA = kcu.TABLE_SCHEMA
       AND tc.TABLE_NAME = kcu.TABLE_NAME
      LEFT JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
        ON tc.CONSTRAINT_NAME = rc.CONSTRAINT_NAME
       AND tc.CONSTRAINT_SCHEMA = rc.CONSTRAINT_SCHEMA
      LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu_ref
        ON rc.UNIQUE_CONSTRAINT_NAME = kcu_ref.CONSTRAINT_NAME
       AND rc.UNIQUE_CONSTRAINT_SCHEMA = kcu_ref.CONSTRAINT_SCHEMA
      WHERE tc.CONSTRAINT_TYPE IN ('PRIMARY KEY', 'FOREIGN KEY')
      ORDER BY tc.TABLE_SCHEMA, tc.TABLE_NAME, tc.CONSTRAINT_TYPE, kcu.ORDINAL_POSITION
    `)).recordset;
    const counts = [];
    for (const table of tables) {
      const safeName = `[${String(table.TABLE_SCHEMA).replace(/]/g, ']]')}].[${String(table.TABLE_NAME).replace(/]/g, ']]')}]`;
      const result = await query(`SELECT COUNT_BIG(*) AS row_count FROM ${safeName}`);
      counts.push({ ...table, row_count: Number(result.recordset[0].row_count) });
    }
    console.log(JSON.stringify({ tables: counts, columns, keys }, null, 2));
  } catch (error) {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  } finally {
    const pool = await poolPromise;
    await pool.close();
  }
})();

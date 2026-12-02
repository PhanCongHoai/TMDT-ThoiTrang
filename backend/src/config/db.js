const sql = require('mssql');
const { DB } = require('./env');

const config = {
  ...DB,
  server: DB.server === 'localhost' ? '127.0.0.1' : DB.server,
  connectionTimeout: 30000,
  requestTimeout: 30000,
  options: {
    encrypt: false, // For local dev
    trustServerCertificate: true, // Self-signed certs
    enableArithAbort: true
  },
  pool: {
    max: 15,
    min: 0,
    idleTimeoutMillis: 30000
  }
};

const poolPromise = new sql.ConnectionPool(config)
  .connect()
  .then(pool => {
    pool.on('error', err => {
      console.error('[Database Pool Error]', err.message);
    });
    console.log(`[Database] Kết nối thành công tới Microsoft SQL Server (${pool.config.database})`);
    return pool;
  })
  .catch(err => {
    console.error('[Database] Lỗi kết nối CSDL:', err.message);
    throw err;
  });

module.exports = {
  sql,
  poolPromise,
  query: async (queryString, inputs = {}) => {
    const pool = await poolPromise;
    if (!pool) throw new Error('Database connection failed');
    const request = pool.request();
    for (const [key, value] of Object.entries(inputs)) {
      request.input(key, value);
    }
    return request.query(queryString);
  }
};

const sql = require('mssql');
const { DB } = require('./env');

function positiveIntEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

const poolMin = positiveIntEnv('DB_POOL_MIN', 5);
const poolMax = Math.max(poolMin, positiveIntEnv('DB_POOL_MAX', 35));

const config = {
  ...DB,
  server: DB.server === 'localhost' ? '127.0.0.1' : DB.server,
  connectionTimeout: 45000,
  requestTimeout: 45000,
  options: {
    encrypt: false, // For local dev
    trustServerCertificate: true, // Self-signed certs
    enableArithAbort: true
  },
  pool: {
    max: poolMax,
    min: poolMin,
    idleTimeoutMillis: 120000
  }
};

async function connectPoolWithRetry(retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const candidate = new sql.ConnectionPool(config);
    candidate.on('error', err => {
      console.error('[Database Pool Error]', err.message);
    });
    try {
      const pool = await candidate.connect();
      await pool.request().query('SELECT 1 AS warm').catch(() => {});
      setInterval(() => {
        pool.request().query('SELECT 1 AS ping').catch(() => {});
      }, 25000).unref();
      console.log(`[Database] Kết nối thành công tới Microsoft SQL Server (${pool.config.database})`);
      return pool;
    } catch (err) {
      lastErr = err;
      console.warn(`[Database] Thử kết nối lần ${attempt}/${retries} thất bại: ${err.message}`);
      await candidate.close().catch(() => {});
      if (attempt < retries) await new Promise(r => setTimeout(r, 2000));
    }
  }
  console.error('[Database] Lỗi kết nối CSDL:', lastErr?.message);
  throw lastErr;
}

const poolPromise = connectPoolWithRetry();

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

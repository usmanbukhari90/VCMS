// One shared MySQL connection pool and two small helpers.
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: 'vcms',
  charset: 'utf8mb4',
  dateStrings: true,      // times stay exactly as stored (UTC), no timezone shift
  decimalNumbers: true,
});

// Values are always sent separately from the SQL text, so input can never
// change the query (no SQL injection).
async function query(sql, values) {
  const [rows] = await pool.query(sql, values);
  return rows;
}

// Calls a stored procedure and returns its first result set.
async function callProcedure(name, args = []) {
  const [result] = await pool.query(`CALL ${name}(${args.map(() => '?').join(', ')})`, args);
  return Array.isArray(result) && Array.isArray(result[0]) ? result[0] : [];
}

module.exports = { pool, query, callProcedure };

// npm run update
// Brings an existing vcms database up to date without touching its data.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');
const dbConfig = require('../server/db-config');
const { runSqlFile } = require('./sql-runner');

(async () => {
  const connection = await mysql.createConnection(dbConfig());
  try {
    await runSqlFile(connection, path.join(__dirname, '..', 'database', '11_profiles.sql'));
    console.log('Database is up to date. No data was removed.');
  } finally {
    await connection.end();
  }
})().catch((error) => {
  console.error('Update failed:', error.message);
  process.exitCode = 1;
});

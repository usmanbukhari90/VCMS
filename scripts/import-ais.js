// npm run import -- path/to/file.csv
// Loads a one-time copy of AIS positions. See data/sample-ais.csv for the format.
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { pool } = require('../server/db');
const { importCsv } = require('../server/ais-import');

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run import -- path/to/file.csv');
  process.exit(1);
}

importCsv(fs.readFileSync(file, 'utf8'))
  .then((result) => console.table(result))
  .catch((error) => {
    console.error('Import failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

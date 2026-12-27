// npm run setup
// Creates .env on first use, then builds the vcms database from database/NN_*.sql.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');
const mysql = require('mysql2/promise');
const { runSqlFile } = require('./sql-runner');

const root = path.join(__dirname, '..');
const envFile = path.join(root, '.env');

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => { rl.close(); resolve(answer); }));
}

async function createEnvFile() {
  console.log('First run: enter your local MySQL details (saved in .env, which git ignores).');
  const host = (await ask('  Host [127.0.0.1]: ')).trim() || '127.0.0.1';
  const port = (await ask('  Port [3306]: ')).trim() || '3306';
  const user = (await ask('  User [root]: ')).trim() || 'root';
  const password = await ask('  Password (shown while typing): ');
  // double quotes would need escaping, single quotes keep # and spaces literal
  const quote = password.includes("'") ? '"' : "'";
  fs.writeFileSync(envFile, [
    `DB_HOST=${host}`,
    `DB_PORT=${port}`,
    `DB_USER=${user}`,
    `DB_PASSWORD=${quote}${password}${quote}`,
    'PORT=3000',
    `SESSION_SECRET=${crypto.randomBytes(32).toString('hex')}`,
    '',
  ].join('\n'));
}

async function main() {
  if (!fs.existsSync(envFile) && !process.env.DB_USER) await createEnvFile();
  require('dotenv').config({ path: envFile, quiet: true });

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    charset: 'utf8mb4',
  });

  try {
    const [existing] = await connection.query("SHOW DATABASES LIKE 'vcms'");
    if (existing.length && !process.argv.includes('--reset')) {
      const answer = await ask('Database "vcms" already exists. Delete it and start again? Type yes: ');
      if (answer.trim().toLowerCase() !== 'yes') {
        console.log('Nothing changed.');
        return;
      }
    }
    const dir = path.join(root, 'database');
    for (const file of fs.readdirSync(dir).filter((name) => /^\d\d_.*\.sql$/.test(name)).sort()) {
      const started = Date.now();
      process.stdout.write(`  ${file} ... `);
      await runSqlFile(connection, path.join(dir, file));
      console.log(`done (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    }
    console.log('\nDatabase ready. Run "npm start" and open http://localhost:' + (process.env.PORT || 3000));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  if (error.code === 'ER_ACCESS_DENIED_ERROR') {
    console.error('\nMySQL refused the login. Correct DB_USER / DB_PASSWORD in .env and run setup again.');
  } else if (error.code === 'ECONNREFUSED') {
    console.error('\nCould not reach MySQL. Is the MySQL service running, and is DB_PORT in .env correct?');
  } else {
    console.error('\nSetup failed:', error.message);
  }
  process.exitCode = 1;
});

// Runs .sql files through mysql2, including files that use DELIMITER.
// DELIMITER is a command of the mysql client, not of the server, so it has to
// be handled here.
const fs = require('fs');

function splitStatements(sql) {
  const statements = [];
  let delimiter = ';';
  let current = '';
  let quote = null;        // inside '...', "..." or `...`
  let blockComment = false;
  let i = 0;

  const push = () => {
    if (current.trim()) statements.push(current.trim());
    current = '';
  };

  while (i < sql.length) {
    const atLineStart = i === 0 || sql[i - 1] === '\n';
    if (!quote && !blockComment) {
      if (atLineStart) {
        const match = /^[ \t]*DELIMITER[ \t]+(\S+)[ \t]*(\r?\n|$)/i.exec(sql.slice(i, i + 100));
        if (match) {
          push();
          delimiter = match[1];
          i += match[0].length;
          continue;
        }
      }
      if (sql.startsWith('--', i) && /\s|^$/.test(sql[i + 2] || '')) {   // line comment
        const end = sql.indexOf('\n', i);
        i = end === -1 ? sql.length : end;
        continue;
      }
      if (sql.startsWith('/*', i)) {
        blockComment = true;
        i += 2;
        continue;
      }
      if (sql.startsWith(delimiter, i)) {
        push();
        i += delimiter.length;
        continue;
      }
      if (`'"\``.includes(sql[i])) quote = sql[i];
    } else if (blockComment) {
      if (sql.startsWith('*/', i)) {
        blockComment = false;
        i += 2;
      } else {
        i += 1;
      }
      continue;
    } else if (sql[i] === '\\' && quote !== '`') {
      current += sql[i] + (sql[i + 1] || '');
      i += 2;
      continue;
    } else if (sql[i] === quote) {
      quote = null;
    }
    current += sql[i];
    i += 1;
  }
  push();
  return statements;
}

async function runSqlFile(connection, file) {
  for (const statement of splitStatements(fs.readFileSync(file, 'utf8'))) {
    try {
      await connection.query(statement);
    } catch (error) {
      error.message = `${error.message}\n  in ${file}\n  near: ${statement.slice(0, 120)}...`;
      throw error;
    }
  }
}

module.exports = { splitStatements, runSqlFile };

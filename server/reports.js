// Reads database/queries.sql, so the website and Workbench use the same SQL.
const fs = require('fs');
const path = require('path');
const { pool } = require('./db');
const { AppError } = require('./middleware/errors');

const paramNames = ['zone_id', 'country_id', 'near_km', 'from_date', 'to_date'];

function loadReports() {
  const file = fs.readFileSync(path.join(__dirname, '..', 'database', 'queries.sql'), 'utf8').replace(/\r\n/g, '\n');
  return file.split(/^-- @report /m).slice(1).map((block) => {
    const tag = (name) => new RegExp(`^-- @${name} (.*)$`, 'm').exec(block)?.[1].trim() || '';
    return {
      id: block.slice(0, block.indexOf('\n')).trim(),
      title: tag('title'),
      about: tag('about'),
      concepts: tag('concepts').split(',').map((s) => s.trim()),
      params: tag('params').split(',').map((s) => s.trim()).filter(Boolean),
      sql: block.split('\n').slice(1).filter((line) => !line.startsWith('-- @')).join('\n').trim().replace(/;$/, ''),
    };
  });
}

const reports = loadReports();

async function runReport(id, input) {
  const report = reports.find((r) => r.id === id);
  if (!report) throw new AppError(404, 'Report not found.');
  // Parameters are MySQL session variables, so a report needs one connection.
  const connection = await pool.getConnection();
  try {
    for (const name of report.params.filter((p) => paramNames.includes(p))) {
      let value = input[name];
      if (value === undefined || value === '') throw new AppError(400, 'Fill in all filters.');
      if (!name.endsWith('_date')) {
        value = Number(value);
        if (!Number.isFinite(value)) throw new AppError(400, 'A filter has the wrong format.');
      } else if (!/^\d{4}-\d\d-\d\d$/.test(value)) {
        throw new AppError(400, 'A date has the wrong format.');
      }
      await connection.query(`SET @${name} = ?`, [value]);
    }
    const started = process.hrtime.bigint();
    const [rows, fields] = await connection.query(report.sql);
    return {
      columns: fields.map((f) => f.name),
      rows,
      milliseconds: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
    };
  } finally {
    connection.release();
  }
}

module.exports = { reports, runReport };

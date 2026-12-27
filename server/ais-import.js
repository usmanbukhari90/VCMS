// Loads AIS position data from CSV text. Used by the website and by
// scripts/import-ais.js.
//
// Accepted column names (any order, any case):
//   mmsi | time, timestamp, basedatetime | lat, latitude | lon, longitude
//   speed, sog, speed_knots (optional)   | heading, cog (optional)
// Times are read as UTC.
const { pool } = require('./db');
const { AppError } = require('./middleware/errors');

const aliases = {
  mmsi: ['mmsi'],
  time: ['ping_time', 'time', 'timestamp', 'basedatetime', 'base_date_time'],
  lat: ['lat', 'latitude'],
  lon: ['lon', 'longitude'],
  speed: ['speed_knots', 'speed', 'sog'],
  heading: ['heading', 'cog'],
};

function readRows(csv) {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) throw new AppError(400, 'The file has no data rows.');
  const split = (line) => line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
  const header = split(lines[0]).map((name) => name.toLowerCase());
  const index = {};
  for (const [field, names] of Object.entries(aliases)) {
    index[field] = names.map((name) => header.indexOf(name)).find((i) => i >= 0) ?? -1;
  }
  const missing = ['mmsi', 'time', 'lat', 'lon'].filter((field) => index[field] < 0);
  if (missing.length) throw new AppError(400, `Missing column: ${missing.join(', ')}.`);

  return lines.slice(1).map((line) => {
    const cells = split(line);
    const number = (field) => {
      const cell = index[field] < 0 ? '' : cells[index[field]] ?? '';
      return cell === '' ? null : Number(cell);
    };
    return {
      mmsi: cells[index.mmsi],
      time: (cells[index.time] || '').replace('T', ' ').replace(/(\.\d+)?Z?$/, ''),
      lat: number('lat'), lon: number('lon'), speed: number('speed'), heading: number('heading'),
    };
  });
}

const within = (value, min, max) => value !== null && value >= min && value <= max;

async function importCsv(csv) {
  const rows = readRows(csv);
  const result = { rows: rows.length, added: 0, duplicates: 0, unknown_vessel: 0, invalid: 0, new_gaps: 0, new_encounters: 0 };
  const connection = await pool.getConnection();
  try {
    const [vessels] = await connection.query('SELECT vessel_id, mmsi FROM vessel');
    const byMmsi = new Map(vessels.map((v) => [v.mmsi, v.vessel_id]));

    const valid = [];
    for (const row of rows) {
      const vesselId = byMmsi.get(row.mmsi);
      if (!vesselId) {
        result.unknown_vessel += 1;
      } else if (!/^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(row.time) || Number.isNaN(Date.parse(`${row.time.replace(' ', 'T')}Z`))
        || !within(row.lat, -90, 90) || !within(row.lon, -180, 180)) {
        result.invalid += 1;
      } else {
        // AIS sends special values (102.3 knots, 511 degrees) for "not available"
        valid.push([vesselId, row.time, row.lat, row.lon,
          within(row.speed, 0, 80) ? row.speed : null, within(row.heading, 0, 359.99) ? row.heading : null]);
      }
    }
    // oldest first, so the gap trigger always compares with the true previous ping
    valid.sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));

    const count = async () => (await connection.query(
      'SELECT (SELECT COUNT(*) FROM signal_gap) AS gaps, (SELECT COUNT(*) FROM encounter) AS encounters'))[0][0];
    const before = await count();

    // One transaction: the whole file is loaded or nothing is.
    await connection.beginTransaction();
    for (const values of valid) {
      try {
        await connection.query(
          'INSERT INTO position_ping (vessel_id, ping_time, latitude, longitude, speed_knots, heading) VALUES (?)', [values]);
        result.added += 1;
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') result.duplicates += 1;
        else if (error.code === 'ER_SIGNAL_EXCEPTION') result.invalid += 1;      // time in the future
        else throw error;
      }
    }
    await connection.commit();

    if (result.added) {
      // One day of margin so meetings that began before the file are joined up
      await connection.query('CALL sp_run_detection(? - INTERVAL 1 DAY, ? + INTERVAL 1 DAY)',
        [valid[0][1], valid[valid.length - 1][1]]);
    }
    const after = await count();
    result.new_gaps = after.gaps - before.gaps;
    result.new_encounters = after.encounters - before.encounters;
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { importCsv };

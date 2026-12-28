// Positions, zones, ports, signal gaps and encounters (FR6 - FR11).
const express = require('express');
const { query, callProcedure } = require('../db');
const { allow } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { addCrud } = require('../crud');
const { importCsv } = require('../ais-import');

const router = express.Router();
const analyst = allow('Analyst');

// ---- Map ----
router.get('/map', async (req, res) => {
  const [vessels, zones, ports, encounters] = await Promise.all([
    query(`SELECT lp.*, v.name, v.type_name, v.flag_country, v.risk_level, v.risk_score
           FROM vw_latest_position lp JOIN vw_vessel_overview v ON v.vessel_id = lp.vessel_id
           ORDER BY v.name`),
    query('SELECT * FROM protected_zone'),
    query(`SELECT p.*, c.name AS country FROM port p JOIN country c ON c.country_id = p.country_id`),
    query('SELECT * FROM vw_encounter_detail'),
  ]);
  res.json({ vessels, zones, ports, encounters });
});

// All positions of one period in a compact form, for the replay slider
router.get('/map/replay', async (req, res) => {
  const [range] = await query('SELECT MIN(ping_time) AS first, MAX(ping_time) AS last FROM position_ping');
  const to = req.query.to || range.last;
  const rows = await query(
    `SELECT vessel_id, TIMESTAMPDIFF(SECOND, '1970-01-01', ping_time) AS t, latitude, longitude, heading
     FROM position_ping
     WHERE ping_time BETWEEN ? - INTERVAL 30 DAY AND ?
     ORDER BY ping_time LIMIT 50000`, [to, to]);
  res.json(rows.map((r) => [r.vessel_id, Number(r.t), r.latitude, r.longitude, r.heading]));
});

router.get('/vessels/:id/track', async (req, res) => {
  const [pings, gaps] = await Promise.all([
    query(`SELECT ping_id, ping_time, latitude, longitude, speed_knots, heading
           FROM position_ping WHERE vessel_id = ? ORDER BY ping_time DESC LIMIT 5000`, [req.params.id]),
    query('SELECT * FROM vw_gap_detail WHERE vessel_id = ? ORDER BY gap_start DESC', [req.params.id]),
  ]);
  res.json({ pings: pings.reverse(), gaps });
});

// ---- Pings ----
router.post('/pings', analyst, async (req, res) => {
  const { vessel_id, ping_time, latitude, longitude, speed_knots, heading } = req.body || {};
  const orNull = (value) => (value === '' || value === undefined ? null : value);
  const [before] = await query('SELECT COUNT(*) AS n FROM signal_gap WHERE vessel_id = ?', [vessel_id]);
  await query(`INSERT INTO position_ping (vessel_id, ping_time, latitude, longitude, speed_knots, heading)
               VALUES (?, ?, ?, ?, ?, ?)`,
  [orNull(vessel_id), orNull(ping_time), orNull(latitude), orNull(longitude), orNull(speed_knots), orNull(heading)]);
  const [after] = await query('SELECT COUNT(*) AS n FROM signal_gap WHERE vessel_id = ?', [vessel_id]);
  res.status(201).json({ new_gaps: Math.max(0, after.n - before.n) });
});

router.post('/pings/import', analyst, async (req, res) => {
  if (typeof req.body?.csv !== 'string') throw new AppError(400, 'Choose a CSV file.');
  res.json(await importCsv(req.body.csv));
});

// ---- Detection results ----
router.get('/gaps', async (req, res) => {
  res.json(await query('SELECT * FROM vw_gap_detail ORDER BY gap_start DESC'));
});
router.get('/encounters', async (req, res) => {
  res.json(await query('SELECT * FROM vw_encounter_detail ORDER BY start_time DESC'));
});
router.post('/detection/run', analyst, async (req, res) => {
  const [result] = await callProcedure('sp_run_detection', [null, null]);
  res.json(result);
});

// ---- Zones ----
addCrud(router, '/zones', {
  table: 'protected_zone', key: 'zone_id', roles: ['Analyst'],
  columns: ['name', 'zone_type', 'min_lat', 'max_lat', 'min_lon', 'max_lon', 'max_silence_hours'],
  list: `SELECT z.*, (SELECT COUNT(*) FROM signal_gap g WHERE g.zone_id = z.zone_id) AS gaps
         FROM protected_zone z ORDER BY z.name`,
});
router.get('/incursions', async (req, res) => {
  res.json(await query(`SELECT i.*, v.name AS vessel_name FROM vw_zone_incursion i
                        JOIN vessel v ON v.vessel_id = i.vessel_id
                        ORDER BY i.first_seen DESC LIMIT 1000`));
});

// ---- Ports and visits ----
addCrud(router, '/ports', {
  table: 'port', key: 'port_id', roles: ['Analyst'],
  columns: ['name', 'country_id', 'latitude', 'longitude', 'description'],
  list: `SELECT p.*, c.name AS country,
                (SELECT COUNT(*) FROM port_visit pv WHERE pv.port_id = p.port_id) AS visits,
                (SELECT COUNT(*) FROM port_visit pv WHERE pv.port_id = p.port_id
                                                      AND pv.departure_time IS NULL) AS in_port
         FROM port p JOIN country c ON c.country_id = p.country_id ORDER BY p.name`,
});
addCrud(router, '/port-visits', {
  table: 'port_visit', key: 'visit_id', roles: ['Analyst', 'Inspector'],
  columns: ['vessel_id', 'port_id', 'arrival_time', 'departure_time'],
  list: `SELECT pv.*, v.name AS vessel_name, p.name AS port_name,
                ROUND(TIMESTAMPDIFF(MINUTE, pv.arrival_time, pv.departure_time) / 60, 1) AS hours
         FROM port_visit pv
         JOIN vessel v ON v.vessel_id = pv.vessel_id
         JOIN port p   ON p.port_id   = pv.port_id
         ORDER BY pv.arrival_time DESC, v.name`,
});

module.exports = router;

// Dashboard, inspections, risk scores, alerts and reports (FR12 - FR15).
const express = require('express');
const { query, callProcedure } = require('../db');
const { allow } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { addCrud } = require('../crud');
const { reports, runReport } = require('../reports');

const router = express.Router();

router.get('/dashboard', async (req, res) => {
  const [[totals], risk, gapsPerDay, alerts] = await Promise.all([
    query(`SELECT (SELECT COUNT(*) FROM vessel WHERE status <> 'Decommissioned')         AS vessels,
                  (SELECT COUNT(*) FROM vw_latest_risk WHERE risk_level = 'High')        AS high_risk,
                  (SELECT COUNT(*) FROM alert WHERE status = 'Open')                     AS open_alerts,
                  (SELECT COUNT(*) FROM alert WHERE status = 'Open' AND severity = 'Critical') AS critical_alerts,
                  (SELECT COUNT(*) FROM signal_gap WHERE gap_end IS NULL)                AS dark_now,
                  (SELECT COUNT(*) FROM encounter WHERE signal_off_flag)                 AS dark_meetings,
                  fn_data_clock()                                                        AS data_until`),
    query(`SELECT r.*, v.name FROM vw_latest_risk r JOIN vessel v ON v.vessel_id = r.vessel_id
           WHERE r.score > 0 ORDER BY r.score DESC LIMIT 8`),
    query(`SELECT DATE(gap_start) AS day, COUNT(*) AS gaps, SUM(zone_id IS NOT NULL) AS zone_gaps
           FROM signal_gap
           WHERE gap_start >= DATE(fn_data_clock()) - INTERVAL 29 DAY
           GROUP BY DATE(gap_start) ORDER BY day`),
    query(`SELECT * FROM vw_alert_detail WHERE status <> 'Resolved'
           ORDER BY severity DESC, created_at DESC LIMIT 8`),
  ]);
  res.json({ totals, risk, gapsPerDay, alerts });
});

// ---- Inspections ----
router.get('/inspections', async (req, res) => {
  const filter = req.query.vessel ? 'WHERE i.vessel_id = ?' : '';
  res.json(await query(
    `SELECT i.*, v.name AS vessel_name, a.name AS authority_name, p.name AS port_name
     FROM inspection i
     JOIN vessel v    ON v.vessel_id    = i.vessel_id
     JOIN authority a ON a.authority_id = i.authority_id
     LEFT JOIN port p ON p.port_id      = i.port_id
     ${filter} ORDER BY i.inspection_date DESC, i.inspection_id DESC`, [req.query.vessel]));
});

// The procedure saves the inspection, vessel status, alert and new score together
router.post('/inspections', allow('Inspector'), async (req, res) => {
  const { vessel_id, authority_id, port_id, inspection_date, outcome, notes } = req.body || {};
  if (!vessel_id || !authority_id || !inspection_date || !outcome) throw new AppError(400, 'Fill in all required fields.');
  const [row] = await callProcedure('sp_record_inspection',
    [vessel_id, authority_id, port_id || null, inspection_date, outcome, notes || null]);
  res.status(201).json(row);
});

addCrud(router, '/authorities', {
  table: 'authority', key: 'authority_id', columns: ['name', 'country_id'], roles: ['Inspector'],
  list: `SELECT a.*, c.name AS country,
                (SELECT COUNT(*) FROM inspection i WHERE i.authority_id = a.authority_id) AS inspections
         FROM authority a JOIN country c ON c.country_id = a.country_id ORDER BY a.name`,
});

// ---- Risk ----
router.get('/risk', async (req, res) => {
  res.json(await query(`SELECT r.*, v.name, v.status FROM vw_latest_risk r
                        JOIN vessel v ON v.vessel_id = r.vessel_id ORDER BY r.score DESC, v.name`));
});
router.get('/vessels/:id/risk', async (req, res) => {
  res.json(await query('SELECT * FROM risk_score WHERE vessel_id = ? ORDER BY computed_at', [req.params.id]));
});
router.post('/risk/compute', allow('Analyst'), async (req, res) => {
  await callProcedure('sp_compute_all_risk', [null]);
  res.json({ ok: true });
});

// ---- Alerts ----
router.get('/alerts', async (req, res) => {
  const filter = req.query.vessel ? 'WHERE vessel_id = ?' : '';
  res.json(await query(`SELECT * FROM vw_alert_detail ${filter} ORDER BY created_at DESC, alert_id DESC`, [req.query.vessel]));
});
router.put('/alerts/:id', allow('Analyst', 'Inspector'), async (req, res) => {
  const { status } = req.body || {};
  if (!['Open', 'Under Review', 'Resolved'].includes(status)) throw new AppError(400, 'Unknown status.');
  const result = await query('UPDATE alert SET status = ? WHERE alert_id = ?', [status, req.params.id]);
  if (!result.affectedRows) throw new AppError(404, 'Alert not found.');
  res.json({ ok: true });
});

// ---- Reports ----
router.get('/reports', (req, res) => res.json(reports));
router.get('/reports/:id', async (req, res) => res.json(await runReport(req.params.id, req.query)));

module.exports = router;

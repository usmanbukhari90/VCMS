// Vessels, companies and ownership (FR1 - FR5).
const express = require('express');
const { query, callProcedure } = require('../db');
const { allow } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { addCrud } = require('../crud');

const router = express.Router();
const analyst = allow('Analyst');

// ---- Vessels ----
addCrud(router, '/vessels', {
  table: 'vessel', key: 'vessel_id', roles: ['Analyst'],
  columns: ['imo_number', 'mmsi', 'name', 'type_id', 'flag_country_id', 'gross_tonnage', 'build_year', 'status'],
  list: 'SELECT * FROM vw_vessel_overview ORDER BY risk_score DESC, name',
});

router.get('/vessels/:id', async (req, res) => {
  const [vessel] = await query('SELECT * FROM vw_vessel_overview WHERE vessel_id = ?', [req.params.id]);
  if (!vessel) throw new AppError(404, 'Vessel not found.');
  res.json(vessel);
});

// Full history, current and past
router.get('/vessels/:id/ownership', async (req, res) => {
  res.json(await query(
    `SELECT o.*, c.name AS company_name, c.is_shell_suspected
     FROM ownership o JOIN company c ON c.company_id = o.company_id
     WHERE o.vessel_id = ? ORDER BY o.role, o.start_date DESC`, [req.params.id]));
});

// Recursive chain up to the top parent company (FR4)
router.get('/vessels/:id/ownership-chain', async (req, res) => {
  res.json(await callProcedure('sp_trace_ownership', [req.params.id]));
});

// ---- Companies ----
addCrud(router, '/companies', {
  table: 'company', key: 'company_id', roles: ['Analyst'],
  columns: ['name', 'registered_country_id', 'parent_company_id', 'is_shell_suspected', 'incorporation_date', 'description'],
  list: `SELECT c.*, co.name AS country, p.name AS parent_name,
                (SELECT COUNT(DISTINCT o.vessel_id) FROM vw_current_ownership o
                 WHERE o.company_id = c.company_id) AS vessels
         FROM company c
         JOIN country co ON co.country_id = c.registered_country_id
         LEFT JOIN company p ON p.company_id = c.parent_company_id
         ORDER BY c.name`,
});

// Companies that control several vessels through other companies (FR5)
router.get('/controllers', async (req, res) => {
  res.json(await query('SELECT * FROM vw_hidden_controllers ORDER BY suspected_shells DESC, vessels_controlled DESC'));
});

// ---- Ownership records ----
addCrud(router, '/ownership', {
  table: 'ownership', key: 'ownership_id', roles: ['Analyst'],
  columns: ['vessel_id', 'company_id', 'role', 'start_date', 'end_date'],
  list: `SELECT o.*, v.name AS vessel_name, c.name AS company_name, c.is_shell_suspected
         FROM ownership o
         JOIN vessel v  ON v.vessel_id  = o.vessel_id
         JOIN company c ON c.company_id = o.company_id
         ORDER BY v.name, o.role, o.start_date DESC`,
});

// Closes the old record and opens the new one in a single transaction
router.post('/ownership/transfer', analyst, async (req, res) => {
  const { vessel_id, company_id, role, transfer_date } = req.body || {};
  if (!vessel_id || !company_id || !role || !transfer_date) throw new AppError(400, 'Fill in all fields.');
  await callProcedure('sp_transfer_ownership', [vessel_id, company_id, role, transfer_date]);
  res.status(201).json({ ok: true });
});

module.exports = router;

// Users, settings, reference data and the lists used by form fields.
const express = require('express');
const { query } = require('../db');
const { allow } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { addCrud, pick } = require('../crud');

const router = express.Router();
const adminOnly = allow();

router.get('/lookups', async (req, res) => {
  const lists = {
    countries: 'SELECT country_id AS id, name FROM country ORDER BY name',
    types: 'SELECT type_id AS id, type_name AS name FROM vessel_type ORDER BY type_name',
    vessels: 'SELECT vessel_id AS id, name FROM vessel ORDER BY name',
    companies: 'SELECT company_id AS id, name FROM company ORDER BY name',
    ports: 'SELECT port_id AS id, name FROM port ORDER BY name',
    zones: 'SELECT zone_id AS id, name FROM protected_zone ORDER BY name',
    authorities: 'SELECT authority_id AS id, name FROM authority ORDER BY name',
  };
  const names = Object.keys(lists);
  const results = await Promise.all(names.map((name) => query(lists[name])));
  res.json(Object.fromEntries(names.map((name, i) => [name, results[i]])));
});

addCrud(router, '/countries', {
  table: 'country', key: 'country_id', columns: ['name', 'iso_code'], roles: [],
  list: `SELECT c.*, (SELECT COUNT(*) FROM vessel v WHERE v.flag_country_id = c.country_id) AS vessels
         FROM country c ORDER BY c.name`,
});
addCrud(router, '/vessel-types', {
  table: 'vessel_type', key: 'type_id', columns: ['type_name', 'description'], roles: [],
  list: `SELECT t.*, (SELECT COUNT(*) FROM vessel v WHERE v.type_id = t.type_id) AS vessels
         FROM vessel_type t ORDER BY t.type_name`,
});

router.get('/users', adminOnly, async (req, res) => {
  res.json(await query(`SELECT user_id, username, full_name, role, is_active, created_at, last_login
                        FROM app_user ORDER BY is_active DESC, username`));
});

router.put('/users/:id', adminOnly, async (req, res) => {
  const row = pick(req.body, ['full_name', 'role', 'is_active']);
  if (!Object.keys(row).length) throw new AppError(400, 'Nothing to change.');
  const result = await query('UPDATE app_user SET ? WHERE user_id = ?', [row, req.params.id]);
  if (!result.affectedRows) throw new AppError(404, 'User not found.');
  res.json({ ok: true });
});

router.get('/settings', async (req, res) => {
  res.json(await query('SELECT * FROM system_setting ORDER BY setting_key'));
});

router.put('/settings/:key', adminOnly, async (req, res) => {
  const value = Number(req.body?.setting_value);
  if (req.body?.setting_value === '' || !Number.isFinite(value)) throw new AppError(400, 'Enter a number.');
  const result = await query('UPDATE system_setting SET setting_value = ? WHERE setting_key = ?', [value, req.params.key]);
  if (!result.affectedRows) throw new AppError(404, 'Setting not found.');
  res.json({ ok: true });
});

module.exports = router;

// Adds list / create / update / delete routes for one table.
// Table and column names come from our own code only, never from the request.
const { query } = require('./db');
const { allow } = require('./middleware/auth');
const { AppError } = require('./middleware/errors');

const clean = (value) => (typeof value === 'string' && value.trim() === '' ? null
  : typeof value === 'string' ? value.trim() : value);

// Keeps only allowed columns and turns empty strings into NULL.
function pick(body, columns) {
  const row = {};
  for (const column of columns) {
    if (body?.[column] !== undefined) {
      if (body[column] !== null && typeof body[column] === 'object') throw new AppError(400, `Invalid value for ${column}.`);
      row[column] = clean(body[column]);
    }
  }
  return row;
}

function addCrud(router, path, { table, key, columns, list, roles }) {
  if (list) router.get(path, async (req, res) => res.json(await query(list)));

  router.post(path, allow(...roles), async (req, res) => {
    const result = await query('INSERT INTO ?? SET ?', [table, pick(req.body, columns)]);
    res.status(201).json({ id: result.insertId });
  });

  router.put(`${path}/:id`, allow(...roles), async (req, res) => {
    const row = pick(req.body, columns);
    if (!Object.keys(row).length) throw new AppError(400, 'Nothing to change.');
    const result = await query('UPDATE ?? SET ? WHERE ?? = ?', [table, row, key, req.params.id]);
    if (!result.affectedRows) throw new AppError(404, 'Record not found.');
    res.json({ ok: true });
  });

  router.delete(`${path}/:id`, allow(...roles), async (req, res) => {
    const result = await query('DELETE FROM ?? WHERE ?? = ?', [table, key, req.params.id]);
    if (!result.affectedRows) throw new AppError(404, 'Record not found.');
    res.json({ ok: true });
  });
}

module.exports = { addCrud, pick };

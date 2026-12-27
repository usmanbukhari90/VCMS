// Login, registration and password change.
const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const { requireLogin } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');

const router = express.Router();

// After 5 wrong passwords an account name is blocked for 5 minutes.
const MAX_FAILURES = 5;
const BLOCK_MS = 5 * 60 * 1000;
const failures = new Map();
// Compared when the user does not exist, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', 10);

const text = (value) => (typeof value === 'string' ? value : '');

function checkPassword(password) {
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new AppError(400, 'Password needs at least 8 characters, with a letter and a number.');
  }
  if (Buffer.byteLength(password) > 72) throw new AppError(400, 'Password is too long (72 characters at most).');
}

function signIn(req, userId) {
  return new Promise((resolve, reject) => {
    // a new session id at login prevents session fixation
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = userId;
      return req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

router.post('/login', async (req, res) => {
  const username = text(req.body?.username).trim().toLowerCase();
  const password = text(req.body?.password);
  const record = failures.get(username);
  if (record && record.count >= MAX_FAILURES && Date.now() < record.until) {
    throw new AppError(429, 'Too many wrong attempts. Try again in 5 minutes.');
  }

  const [user] = await query('SELECT * FROM app_user WHERE username = ?', [username]);
  const matches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !matches) {
    const count = record && Date.now() < record.until ? record.count + 1 : 1;
    if (failures.size > 1000) failures.clear();
    failures.set(username, { count, until: Date.now() + BLOCK_MS });
    throw new AppError(401, 'Wrong username or password.');
  }
  if (!user.is_active) throw new AppError(403, 'This account is deactivated. Ask an administrator.');

  failures.delete(username);
  await query('UPDATE app_user SET last_login = UTC_TIMESTAMP() WHERE user_id = ?', [user.user_id]);
  await signIn(req, user.user_id);
  res.json({ user_id: user.user_id, username: user.username, full_name: user.full_name, role: user.role });
});

// New accounts can only read. An administrator gives them another role.
router.post('/register', async (req, res) => {
  const username = text(req.body?.username).trim().toLowerCase();
  const fullName = text(req.body?.full_name).trim();
  const password = text(req.body?.password);
  if (!/^[a-z0-9_.]{3,40}$/.test(username)) {
    throw new AppError(400, 'Username needs 3 to 40 letters, numbers, dots or underscores.');
  }
  if (!fullName || fullName.length > 100) throw new AppError(400, 'Enter your full name (100 characters at most).');
  checkPassword(password);

  const [existing] = await query('SELECT 1 FROM app_user WHERE username = ?', [username]);
  if (existing) throw new AppError(409, 'This username is taken.');
  const result = await query(
    "INSERT INTO app_user (username, full_name, password_hash, role) VALUES (?, ?, ?, 'Viewer')",
    [username, fullName, await bcrypt.hash(password, 10)],
  );
  await signIn(req, result.insertId);
  res.status(201).json({ user_id: result.insertId, username, full_name: fullName, role: 'Viewer' });
});

router.post('/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('vcms.sid');
    return res.json({ ok: true });
  });
});

router.get('/me', requireLogin, (req, res) => res.json(req.user));

router.post('/password', requireLogin, async (req, res) => {
  const [user] = await query('SELECT password_hash FROM app_user WHERE user_id = ?', [req.user.user_id]);
  if (!await bcrypt.compare(text(req.body?.current), user.password_hash)) {
    throw new AppError(400, 'The current password is wrong.');
  }
  checkPassword(text(req.body?.password));
  await query('UPDATE app_user SET password_hash = ? WHERE user_id = ?',
    [await bcrypt.hash(req.body.password, 10), req.user.user_id]);
  res.json({ ok: true });
});

module.exports = router;

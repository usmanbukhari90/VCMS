const { query } = require('../db');
const { AppError } = require('./errors');

// The user is read from the database on every request, so a changed role or a
// deactivated account takes effect immediately.
async function requireLogin(req, res, next) {
  const [user] = req.session.userId
    ? await query('SELECT user_id, username, full_name, role FROM app_user WHERE user_id = ? AND is_active', [req.session.userId])
    : [];
  if (!user) throw new AppError(401, 'Please sign in.');
  req.user = user;
  next();
}

// Admins may do everything; other roles must be listed.
const allow = (...roles) => (req, res, next) => {
  if (req.user.role !== 'Admin' && !roles.includes(req.user.role)) {
    throw new AppError(403, `Your role (${req.user.role}) cannot do this.`);
  }
  next();
};

module.exports = { requireLogin, allow };

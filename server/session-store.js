// Keeps sign-ins in MySQL when the site runs online, so a restart or a new
// version does not sign everybody out. On your own computer memory is enough.
const { Store } = require('express-session');
const { query } = require('./db');

class MySqlStore extends Store {
  async prepare() {
    await query(`CREATE TABLE IF NOT EXISTS app_session (
      session_id VARCHAR(128) PRIMARY KEY,
      data JSON NOT NULL,
      expires_at BIGINT UNSIGNED NOT NULL,
      INDEX idx_session_expiry (expires_at)
    )`);
    const clean = () => query('DELETE FROM app_session WHERE expires_at < ?', [Date.now()]).catch(console.error);
    await clean();
    setInterval(clean, 60 * 60 * 1000).unref();
  }

  get(id, done) {
    query('SELECT data FROM app_session WHERE session_id = ? AND expires_at > ?', [id, Date.now()])
      .then(([row]) => done(null, row ? (typeof row.data === 'string' ? JSON.parse(row.data) : row.data) : null), done);
  }

  set(id, session, done) {
    query(`INSERT INTO app_session (session_id, data, expires_at) VALUES (?, ?, ?) AS fresh
      ON DUPLICATE KEY UPDATE data = fresh.data, expires_at = fresh.expires_at`,
    [id, JSON.stringify(session), Date.now() + session.cookie.originalMaxAge]).then(() => done?.(), done);
  }

  touch(id, session, done) {
    query('UPDATE app_session SET expires_at = ? WHERE session_id = ?', [Date.now() + session.cookie.originalMaxAge, id])
      .then(() => done?.(), done);
  }

  destroy(id, done) {
    query('DELETE FROM app_session WHERE session_id = ?', [id]).then(() => done?.(), done);
  }
}

module.exports = MySqlStore;

const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const { pool } = require('./db');
const MySqlStore = require('./session-store');
const { requireLogin } = require('./middleware/auth');
const { AppError, errorHandler } = require('./middleware/errors');

const app = express();
const root = path.join(__dirname, '..');
const port = Number(process.env.PORT || 3000);
// NODE_ENV=production is set on the online server: visitors come from outside,
// over HTTPS, through the proxy of the host.
const online = process.env.NODE_ENV === 'production';
const store = online ? new MySqlStore() : undefined;
if (online && !process.env.SESSION_SECRET) throw new Error('Set SESSION_SECRET on the online server.');

app.disable('x-powered-by');
if (online) app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
  });
  next();
});

// Website files and the browser libraries installed by npm
app.use(express.static(path.join(root, 'public')));
app.use('/lib/leaflet', express.static(path.join(root, 'node_modules/leaflet/dist')));
app.use('/lib/topojson', express.static(path.join(root, 'node_modules/topojson-client/dist')));
app.use('/lib/atlas', express.static(path.join(root, 'node_modules/world-atlas'), { maxAge: '1d' }));
app.use('/lib/three', express.static(path.join(root, 'node_modules/three/build'), { maxAge: '1d' }));
app.use('/lib/flags', express.static(path.join(root, 'node_modules/flag-icons/flags/4x3'), { maxAge: '1d' }));

app.use(express.json({ limit: '10mb' }));
app.use(session({
  name: 'vcms.sid',
  store,
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: { httpOnly: true, sameSite: 'strict', secure: online, maxAge: 8 * 60 * 60 * 1000 },
}));

// auth.js works without a login; every other route file is protected.
// New files in server/routes are picked up automatically.
app.use('/api/auth', require('./routes/auth'));
app.use('/api', requireLogin);
for (const file of fs.readdirSync(path.join(__dirname, 'routes')).sort()) {
  if (file.endsWith('.js') && file !== 'auth.js') app.use('/api', require(`./routes/${file}`));
}
app.use('/api', () => { throw new AppError(404, 'This feature is not installed.'); });
app.use(errorHandler);

pool.query('SELECT 1 FROM app_user LIMIT 1').then(() => store?.prepare()).then(() => {
  const server = app.listen(port, online ? '0.0.0.0' : '127.0.0.1', () => console.log(online ? `VCMS is online on port ${port}` : `VCMS is running at http://localhost:${port}`));
  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Change PORT in .env.` : error.message);
    process.exit(1);
  });
}).catch((error) => {
  console.error(`Cannot open the vcms database: ${error.message}\nRun "npm run setup" first and check .env.`);
  process.exit(1);
});

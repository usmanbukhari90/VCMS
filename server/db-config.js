// MySQL connection settings from .env, shared by the server and the setup script.
module.exports = function dbConfig() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host);
  return {
    host,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    charset: 'utf8mb4',
    // MySQL 8 encrypts the password with the server's public key. Fetching that key
    // is safe on this computer.
    // An online server gets an encrypted connection instead. Hosts such as Railway use
    // a certificate they signed themselves, so its issuer cannot be checked.
    ...(local ? { allowPublicKeyRetrieval: true } : { ssl: { rejectUnauthorized: false } }),
  };
};

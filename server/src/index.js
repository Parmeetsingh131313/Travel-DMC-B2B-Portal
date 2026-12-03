import fs from 'node:fs';
import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

fs.mkdirSync(config.uploads.dir, { recursive: true });

try {
  await pool.query('SELECT 1 FROM users LIMIT 1');
} catch (err) {
  console.error(`\nCannot use the database "${config.db.database}": ${err.message}`);
  console.error('Check server/.env, make sure PostgreSQL is running, then run: npm run db:setup\n');
  process.exit(1);
}

const app = createApp();

// Bound to 127.0.0.1 only: the API is never exposed on other network interfaces.
const server = app.listen(config.port, config.host, () => {
  console.log(`API ready on http://${config.host}:${config.port}  (mock emails are printed in this window)`);
});

function shutdown() {
  server.close(() => pool.end().then(() => process.exit(0)));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

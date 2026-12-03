import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`\nMissing environment variable ${name}. Copy server/.env.example to server/.env and fill it in.\n`);
    process.exit(1);
  }
  return value;
}

const int = (name, fallback) => {
  const n = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) {
  console.error('\nJWT_SECRET must be at least 32 characters long.\n');
  process.exit(1);
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: int('PORT', 4000),
  // Ground rule: the dev server only ever listens on the loopback interface.
  host: process.env.HOST ?? '127.0.0.1',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: int('DB_PORT', 5432),
    user: required('DB_USER'),
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'dmc_portal',
  },
  auth: {
    jwtSecret,
    sessionMinutes: int('SESSION_MINUTES', 60),
    applicationSessionMinutes: 30,
    maxLoginAttempts: int('MAX_LOGIN_ATTEMPTS', 5),
    lockMinutes: int('LOCK_MINUTES', 15),
    resetTokenMinutes: 30,
    cookieName: 'dmc_session',
  },
  uploads: {
    // Stored outside the web root and never served statically.
    dir: process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.resolve(__dirname, '..', 'uploads'),
    maxBytes: 5 * 1024 * 1024,
  },
  seed: {
    adminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345',
    agentPassword: process.env.SEED_AGENT_PASSWORD ?? 'Agent@12345',
  },
};

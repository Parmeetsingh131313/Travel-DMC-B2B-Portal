import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { HttpError } from '../middleware/errors.js';

const { auth } = config;
const BCRYPT_ROUNDS = 12;
// Compared against when the account does not exist, so response time does not reveal it.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

export const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);
export const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

/**
 * Check email + password for the given role, applying the lock-out policy.
 * Returns the user row (with agency fields) or throws 401 / 423.
 */
export async function verifyCredentials(email, password, role) {
  const { rows } = await query(
    `SELECT u.*, a.id AS agency_id, a.status AS agency_status, a.company_name
       FROM users u
       LEFT JOIN agencies a ON a.user_id = u.id
      WHERE u.email = $1`,
    [String(email).trim().toLowerCase()],
  );
  const user = rows[0];
  const invalid = () =>
    new HttpError(401, 'Incorrect email or password.', { code: 'INVALID_CREDENTIALS' });

  if (!user || user.role !== role) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw invalid();
  }

  if (user.locked_until && user.locked_until > new Date()) {
    const minutes = Math.max(1, Math.ceil((user.locked_until - Date.now()) / 60000));
    throw new HttpError(
      423,
      `This account is locked after too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
      { code: 'ACCOUNT_LOCKED', retryAfterMinutes: minutes },
    );
  }

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const updated = await query(
      `UPDATE users SET failed_login_attempts = failed_login_attempts + 1
        WHERE id = $1 RETURNING failed_login_attempts`,
      [user.id],
    );
    const attempts = updated.rows[0].failed_login_attempts;
    if (attempts >= auth.maxLoginAttempts) {
      await query(
        `UPDATE users
            SET locked_until = now() + make_interval(mins => $2), failed_login_attempts = 0
          WHERE id = $1`,
        [user.id, auth.lockMinutes],
      );
      throw new HttpError(
        423,
        `Too many failed attempts. This account is locked for ${auth.lockMinutes} minutes.`,
        { code: 'ACCOUNT_LOCKED', retryAfterMinutes: auth.lockMinutes },
      );
    }
    const left = auth.maxLoginAttempts - attempts;
    throw new HttpError(
      401,
      `Incorrect email or password. ${left} attempt${left === 1 ? '' : 's'} left before a temporary lock.`,
      { code: 'INVALID_CREDENTIALS', attemptsLeft: left },
    );
  }

  await query(
    'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1',
    [user.id],
  );
  return user;
}

/**
 * Session = signed JWT in an httpOnly, SameSite=Strict cookie.
 * scope 'full'        -> normal signed-in session (approved agents, QC admins)
 * scope 'application' -> an applicant viewing / fixing their own application only
 */
export function startSession(res, user, scope) {
  const minutes = scope === 'full' ? auth.sessionMinutes : auth.applicationSessionMinutes;
  const token = jwt.sign(
    { sub: String(user.id), role: user.role, scope, tv: user.token_version },
    auth.jwtSecret,
    { expiresIn: minutes * 60 },
  );
  res.cookie(auth.cookieName, token, cookieOptions(minutes));
  return new Date(Date.now() + minutes * 60000).toISOString();
}

export function endSession(res) {
  res.clearCookie(auth.cookieName, cookieOptions());
}

function cookieOptions(minutes) {
  return {
    httpOnly: true, // not readable from JavaScript
    sameSite: 'strict', // not sent on cross-site requests (CSRF defence)
    secure: config.isProduction,
    path: '/',
    ...(minutes ? { maxAge: minutes * 60000 } : {}),
  };
}

export function readSessionToken(token) {
  return jwt.verify(token, auth.jwtSecret);
}

/** Messages shown when an agent who is not approved tries to sign in. */
export const BLOCKED_LOGIN = {
  pending: {
    code: 'ACCOUNT_PENDING',
    message: 'Your application is still being reviewed. You can sign in as soon as it is approved.',
  },
  changes_requested: {
    code: 'ACCOUNT_CHANGES_REQUESTED',
    message: 'We need more information before we can approve your account. Open your application status to respond.',
  },
  rejected: {
    code: 'ACCOUNT_REJECTED',
    message: 'Your application was not approved. Open your application status to see the reason.',
  },
  suspended: {
    code: 'ACCOUNT_SUSPENDED',
    message: 'This account is suspended. Contact your Saffron Route account manager to restore access.',
  },
};

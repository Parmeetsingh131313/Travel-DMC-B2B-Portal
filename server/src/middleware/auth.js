import { config } from '../config.js';
import { query } from '../db.js';
import { BLOCKED_LOGIN, endSession, readSessionToken } from '../services/authService.js';
import { HttpError } from './errors.js';

/**
 * Reads the session cookie and loads the user fresh from the database on every
 * request, so a suspension or password reset takes effect immediately.
 */
export async function authenticate(req, res, next) {
  const token = req.cookies?.[config.auth.cookieName];
  if (!token) {
    throw new HttpError(401, 'Sign in to continue.', { code: 'UNAUTHENTICATED' });
  }

  let payload;
  try {
    payload = readSessionToken(token);
  } catch {
    endSession(res);
    throw new HttpError(401, 'Your session has expired. Sign in again.', { code: 'SESSION_EXPIRED' });
  }

  const { rows } = await query(
    `SELECT u.id, u.role, u.name, u.email, u.token_version,
            a.id AS agency_id, a.status AS agency_status, a.company_name
       FROM users u
       LEFT JOIN agencies a ON a.user_id = u.id
      WHERE u.id = $1`,
    [Number(payload.sub)],
  );
  const user = rows[0];
  if (!user || user.token_version !== payload.tv) {
    endSession(res);
    throw new HttpError(401, 'Your session is no longer valid. Sign in again.', { code: 'SESSION_EXPIRED' });
  }

  req.user = user;
  req.scope = payload.scope;
  req.sessionExpiresAt = new Date(payload.exp * 1000).toISOString();
  next();
}

/** QC staff only. */
export function requireAdmin(req, res, next) {
  if (req.user.role !== 'qc_admin' || req.scope !== 'full') {
    throw new HttpError(403, 'This area is for Saffron Route QC staff only.', { code: 'FORBIDDEN' });
  }
  next();
}

/** Any agent, approved or not - used for the "my application" endpoints. */
export function requireAgent(req, res, next) {
  if (req.user.role !== 'agent') {
    throw new HttpError(403, 'This area is for travel agents only.', { code: 'FORBIDDEN' });
  }
  next();
}

/**
 * Rates and bookings: a fully signed-in agent whose agency is approved *right now*.
 * This is the server-side guard behind "typing the URL does not get you in".
 */
export function requireApprovedAgent(req, res, next) {
  if (req.user.role !== 'agent') {
    throw new HttpError(403, 'Hotel rates and bookings are available to travel agents only.', { code: 'FORBIDDEN' });
  }
  if (req.user.agency_status !== 'approved') {
    const blocked = BLOCKED_LOGIN[req.user.agency_status];
    throw new HttpError(403, blocked?.message ?? 'Your account is not approved.', {
      code: 'NOT_APPROVED',
      status: req.user.agency_status,
    });
  }
  if (req.scope !== 'full') {
    throw new HttpError(401, 'Sign in to see rates and make bookings.', { code: 'UNAUTHENTICATED' });
  }
  next();
}

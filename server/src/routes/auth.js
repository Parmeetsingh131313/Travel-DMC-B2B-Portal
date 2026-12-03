import crypto from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { HttpError, validate } from '../middleware/errors.js';
import {
  DOCUMENT_FIELDS,
  assertFileSignatures,
  discardUploads,
  documentUpload,
} from '../middleware/upload.js';
import { notify, recordAudit } from '../services/applications.js';
import {
  BLOCKED_LOGIN,
  endSession,
  hashPassword,
  sha256,
  startSession,
  verifyCredentials,
} from '../services/authService.js';
import {
  companyKey,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators.js';

const router = Router();

const publicUser = (user) => ({
  id: user.id,
  role: user.role,
  name: user.name,
  email: user.email,
  company: user.company_name ?? null,
  agencyStatus: user.agency_status ?? null,
});

// ---------- Agent registration (multipart: fields + 2 documents) ----------

router.post('/register', documentUpload, async (req, res) => {
  try {
    const data = validate(registerSchema, req.body);

    const missing = {};
    for (const [field, { label }] of Object.entries(DOCUMENT_FIELDS)) {
      if (!req.files?.[field]?.[0]) missing[field] = `${label} is required (PDF, JPG or PNG, up to 5 MB).`;
    }
    if (Object.keys(missing).length) {
      throw new HttpError(400, 'Some fields need your attention.', { code: 'VALIDATION_ERROR', errors: missing });
    }
    await assertFileSignatures(req);

    const key = companyKey(data.companyName);
    const duplicates = await query(
      `SELECT (SELECT 1 FROM users WHERE email = $1) AS email_taken,
              (SELECT 1 FROM agencies WHERE company_name_key = $2) AS company_taken`,
      [data.email, key],
    );
    const { email_taken, company_taken } = duplicates.rows[0];
    if (email_taken || company_taken) {
      throw new HttpError(409, 'An application with these details already exists.', {
        code: 'DUPLICATE',
        errors: {
          ...(email_taken ? { email: 'This email is already registered. Sign in or check your application status.' } : {}),
          ...(company_taken ? { companyName: 'A company with this name has already applied.' } : {}),
        },
      });
    }

    const passwordHash = await hashPassword(data.password);

    const user = await withTransaction(async (db) => {
      const userRow = (
        await db.query(
          `INSERT INTO users (role, name, email, password_hash)
           VALUES ('agent', $1, $2, $3) RETURNING *`,
          [data.contactPerson, data.email, passwordHash],
        )
      ).rows[0];

      const agency = (
        await db.query(
          `INSERT INTO agencies
             (user_id, company_name, company_name_key, contact_person, phone, country, city,
              company_type, years_in_business, website, tax_id, iata_number)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
          [
            userRow.id, data.companyName, key, data.contactPerson, data.phone, data.country, data.city,
            data.companyType, data.yearsInBusiness, data.website ?? null, data.taxId ?? null, data.iataNumber ?? null,
          ],
        )
      ).rows[0];

      for (const [field, { docType }] of Object.entries(DOCUMENT_FIELDS)) {
        const file = req.files[field][0];
        await db.query(
          `INSERT INTO agency_documents (agency_id, doc_type, original_name, stored_name, mime_type, size_bytes)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [agency.id, docType, file.originalname.slice(0, 200), file.filename, file.mimetype, file.size],
        );
      }

      await recordAudit(db, { agencyId: agency.id, actorId: userRow.id, action: 'submitted', toStatus: 'pending' });
      await notify(db, {
        userId: userRow.id,
        email: userRow.email,
        title: 'We received your application',
        body: `Thanks, ${data.contactPerson}. ${data.companyName} is now in our verification queue. We will let you know as soon as our QC team has reviewed your documents.`,
      });
      return userRow;
    });

    // Limited session: lets the applicant see their status page, nothing else.
    startSession(res, user, 'application');
    res.status(201).json({ message: 'Application submitted. It is now pending review.' });
  } catch (err) {
    await discardUploads(req);
    if (err?.code === '23505') {
      throw new HttpError(409, 'An application with these details already exists.', { code: 'DUPLICATE' });
    }
    throw err;
  }
});

// ---------- Sign in ----------

router.post('/login', async (req, res) => {
  const { email, password } = validate(loginSchema, req.body);
  const user = await verifyCredentials(email, password, 'agent');

  const blocked = BLOCKED_LOGIN[user.agency_status];
  if (blocked) {
    throw new HttpError(403, blocked.message, { code: blocked.code, status: user.agency_status });
  }

  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  const expiresAt = startSession(res, user, 'full');
  res.json({ user: publicUser(user), scope: 'full', expiresAt });
});

router.post('/admin/login', async (req, res) => {
  const { email, password } = validate(loginSchema, req.body);
  const user = await verifyCredentials(email, password, 'qc_admin');
  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  const expiresAt = startSession(res, user, 'full');
  res.json({ user: publicUser(user), scope: 'full', expiresAt });
});

router.post('/logout', (req, res) => {
  endSession(res);
  res.json({ message: 'Signed out.' });
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: publicUser(req.user), scope: req.scope, expiresAt: req.sessionExpiresAt });
});

// ---------- Forgot / reset password (mock email) ----------

router.post('/forgot-password', async (req, res) => {
  const { email } = validate(forgotPasswordSchema, req.body);
  const { rows } = await query('SELECT id, name, email FROM users WHERE email = $1', [email]);
  const user = rows[0];
  let devResetLink;

  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [user.id]);
    await query(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [user.id, sha256(token), config.auth.resetTokenMinutes],
    );
    devResetLink = `${config.clientOrigin}/reset-password?token=${token}`;
    if (config.env !== 'test') {
      console.log(
        ['', '----- MOCK EMAIL -----', `To:      ${user.email}`, 'Subject: Reset your Saffron Route password', '',
          `Hi ${user.name}, use this link within ${config.auth.resetTokenMinutes} minutes to choose a new password:`,
          devResetLink, '----------------------', ''].join('\n'),
      );
    }
  }

  // Same answer whether or not the account exists, so emails cannot be enumerated.
  res.json({
    message: 'If an account exists for that email, a reset link is on its way.',
    // Development convenience only: shows the mock email link on screen for the demo.
    ...(config.isProduction ? {} : { devResetLink }),
  });
});

router.post('/reset-password', async (req, res) => {
  const { token, password } = validate(resetPasswordSchema, req.body);
  const passwordHash = await hashPassword(password);

  await withTransaction(async (db) => {
    const { rows } = await db.query(
      `UPDATE password_resets SET used_at = now()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        RETURNING user_id`,
      [sha256(token)],
    );
    if (!rows[0]) {
      throw new HttpError(400, 'This reset link has expired or was already used. Request a new one.', { code: 'RESET_INVALID' });
    }
    // Bumping token_version signs out every existing session for this user.
    await db.query(
      `UPDATE users
          SET password_hash = $2, failed_login_attempts = 0, locked_until = NULL,
              token_version = token_version + 1
        WHERE id = $1`,
      [rows[0].user_id, passwordHash],
    );
  });

  endSession(res);
  res.json({ message: 'Password updated. Sign in with your new password.' });
});

export default router;

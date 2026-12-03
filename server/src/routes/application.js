import path from 'node:path';
import { Router } from 'express';
import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import { authenticate, requireAgent } from '../middleware/auth.js';
import { HttpError, idParam, validate } from '../middleware/errors.js';
import {
  DOCUMENT_FIELDS,
  assertFileSignatures,
  discardUploads,
  documentUpload,
} from '../middleware/upload.js';
import { loadApplication, notify, recordAudit } from '../services/applications.js';
import { startSession, verifyCredentials } from '../services/authService.js';
import { companyKey, loginSchema, resubmitSchema } from '../validators.js';

// "My application": what an agent can reach before (and after) approval.
const router = Router();

/**
 * Applicants who are not approved cannot sign in to the portal, but they still
 * need to see their status. This grants an application-only session.
 */
router.post('/access', async (req, res) => {
  const { email, password } = validate(loginSchema, req.body);
  const user = await verifyCredentials(email, password, 'agent');
  startSession(res, user, 'application');
  res.json({ message: 'Application opened.' });
});

router.use(authenticate, requireAgent);

router.get('/', async (req, res) => {
  const [application, notifications] = await Promise.all([
    loadApplication(req.user.agency_id),
    query(
      'SELECT id, title, body, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 30',
      [req.user.id],
    ),
  ]);
  res.json({
    application,
    notifications: notifications.rows.map((n) => ({
      id: n.id, title: n.title, body: n.body, isRead: n.is_read, at: n.created_at,
    })),
  });
});

router.post('/notifications/read', async (req, res) => {
  await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND NOT is_read', [req.user.id]);
  res.json({ message: 'Notifications marked as read.' });
});

/** Respond to "changes requested": update details, optionally replace documents. */
router.put('/', documentUpload, async (req, res) => {
  try {
    if (req.user.agency_status !== 'changes_requested') {
      throw new HttpError(409, 'Your application can only be edited when our QC team has requested changes.', { code: 'NOT_EDITABLE' });
    }
    const data = validate(resubmitSchema, req.body);
    await assertFileSignatures(req);

    const key = companyKey(data.companyName);
    const clash = await query('SELECT 1 FROM agencies WHERE company_name_key = $1 AND id <> $2', [key, req.user.agency_id]);
    if (clash.rowCount) {
      throw new HttpError(409, 'A company with this name has already applied.', {
        code: 'DUPLICATE', errors: { companyName: 'A company with this name has already applied.' },
      });
    }

    await withTransaction(async (db) => {
      await db.query(
        `UPDATE agencies
            SET company_name=$2, company_name_key=$3, contact_person=$4, phone=$5, country=$6, city=$7,
                company_type=$8, years_in_business=$9, website=$10, tax_id=$11, iata_number=$12,
                status='pending', updated_at=now()
          WHERE id=$1`,
        [
          req.user.agency_id, data.companyName, key, data.contactPerson, data.phone, data.country, data.city,
          data.companyType, data.yearsInBusiness, data.website ?? null, data.taxId ?? null, data.iataNumber ?? null,
        ],
      );
      await db.query('UPDATE users SET name = $2 WHERE id = $1', [req.user.id, data.contactPerson]);

      for (const [field, { docType }] of Object.entries(DOCUMENT_FIELDS)) {
        const file = req.files?.[field]?.[0];
        if (!file) continue;
        // Keep the old version for the audit trail; mark the new one as current.
        await db.query('UPDATE agency_documents SET is_current = FALSE WHERE agency_id = $1 AND doc_type = $2', [req.user.agency_id, docType]);
        await db.query(
          `INSERT INTO agency_documents (agency_id, doc_type, original_name, stored_name, mime_type, size_bytes)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [req.user.agency_id, docType, file.originalname.slice(0, 200), file.filename, file.mimetype, file.size],
        );
      }

      await recordAudit(db, {
        agencyId: req.user.agency_id, actorId: req.user.id, action: 'resubmitted',
        fromStatus: 'changes_requested', toStatus: 'pending',
      });
      await notify(db, {
        userId: req.user.id, email: req.user.email,
        title: 'Your updated application is back in review',
        body: 'Thanks for the update. Our QC team will take another look and get back to you.',
      });
    });

    res.json({ message: 'Application resubmitted. It is pending review again.' });
  } catch (err) {
    await discardUploads(req);
    throw err;
  }
});

/** An agent can open only their own documents. */
router.get('/documents/:id', async (req, res) => {
  const { rows } = await query(
    'SELECT * FROM agency_documents WHERE id = $1 AND agency_id = $2',
    [idParam(req.params.id), req.user.agency_id],
  );
  if (!rows[0]) throw new HttpError(404, 'Document not found.');
  sendDocument(res, rows[0], req.query.download === '1');
});

export function sendDocument(res, doc, asDownload) {
  const safeName = doc.original_name.replace(/[^\w.\- ]+/g, '_');
  res.setHeader('Content-Type', doc.mime_type);
  res.setHeader('Content-Disposition', `${asDownload ? 'attachment' : 'inline'}; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  // stored_name is a server-generated UUID; basename() is belt and braces against path traversal.
  res.sendFile(path.basename(doc.stored_name), { root: config.uploads.dir }, (err) => {
    if (err && !res.headersSent) res.status(404).json({ message: 'The file is missing from storage.' });
  });
}

export default router;

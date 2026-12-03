import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { HttpError, idParam, validate } from '../middleware/errors.js';
import { STATUS_LABELS, loadApplication, mapAgency, notify, recordAudit } from '../services/applications.js';
import { applicationListSchema, qcActionSchema } from '../validators.js';
import { sendDocument } from './application.js';

const router = Router();
router.use(authenticate, requireAdmin);

/**
 * QC state machine: which action is allowed from which status, where it leads,
 * and what the agent is told.
 */
const ACTIONS = {
  approve: {
    from: ['pending', 'changes_requested'], to: 'approved', audit: 'approved',
    title: 'Your agency is approved',
    body: () => 'Good news: your documents are verified. You can now sign in to see net rates and place bookings.',
  },
  reject: {
    from: ['pending', 'changes_requested'], to: 'rejected', audit: 'rejected',
    title: 'Your application was not approved',
    body: (comment) => `We could not approve your application. Reason: ${comment}`,
  },
  request_info: {
    from: ['pending'], to: 'changes_requested', audit: 'info_requested',
    title: 'We need more information',
    body: (comment) => `Before we can approve your account, please update your application: ${comment}`,
  },
  suspend: {
    from: ['approved'], to: 'suspended', audit: 'suspended',
    title: 'Your account has been suspended',
    body: (comment) => `Your access to rates and bookings is paused. Reason: ${comment}`,
  },
  reactivate: {
    from: ['suspended'], to: 'approved', audit: 'reactivated',
    title: 'Your account is active again',
    body: () => 'Your access to rates and bookings has been restored. You can sign in again.',
  },
};

router.get('/applications', async (req, res) => {
  const filters = validate(applicationListSchema, req.query);
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };

  if (filters.status) add('a.status = ?', filters.status);
  if (filters.from) add('a.created_at >= ?::date', filters.from);
  if (filters.to) add("a.created_at < (?::date + INTERVAL '1 day')", filters.to);
  if (filters.q) {
    params.push(`%${filters.q.replace(/[%_\\]/g, '\\$&')}%`);
    where.push(`(a.company_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR a.contact_person ILIKE $${params.length})`);
  }

  const [list, counts] = await Promise.all([
    query(
      `SELECT a.*, u.email, r.name AS reviewed_by_name
         FROM agencies a
         JOIN users u ON u.id = a.user_id
         LEFT JOIN users r ON r.id = a.reviewed_by
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY (a.status = 'pending') DESC, a.created_at DESC
        LIMIT 200`,
      params,
    ),
    query('SELECT status, COUNT(*) AS count FROM agencies GROUP BY status'),
  ]);

  const byStatus = Object.fromEntries(Object.keys(STATUS_LABELS).map((s) => [s, 0]));
  for (const row of counts.rows) byStatus[row.status] = row.count;

  res.json({ applications: list.rows.map(mapAgency), counts: byStatus });
});

router.get('/applications/:id', async (req, res) => {
  const application = await loadApplication(idParam(req.params.id), { includeActors: true });
  if (!application) throw new HttpError(404, 'Application not found.');
  res.json({ application, allowedActions: allowedActions(application.status) });
});

const allowedActions = (status) =>
  Object.entries(ACTIONS).filter(([, a]) => a.from.includes(status)).map(([name]) => name);

router.post('/applications/:id/actions', async (req, res) => {
  const agencyId = idParam(req.params.id);
  const { action, comment } = validate(qcActionSchema, req.body);
  const rule = ACTIONS[action];

  await withTransaction(async (db) => {
    // Lock the row so two QC staff cannot act on the same application at once.
    const { rows } = await db.query(
      `SELECT a.id, a.status, a.user_id, u.email
         FROM agencies a JOIN users u ON u.id = a.user_id
        WHERE a.id = $1 FOR UPDATE OF a`,
      [agencyId],
    );
    const agency = rows[0];
    if (!agency) throw new HttpError(404, 'Application not found.');
    if (!rule.from.includes(agency.status)) {
      throw new HttpError(409, `This application is ${STATUS_LABELS[agency.status].toLowerCase()}, so it cannot be changed with "${action.replace('_', ' ')}".`, { code: 'INVALID_TRANSITION' });
    }

    await db.query(
      `UPDATE agencies
          SET status = $2, status_reason = $3, reviewed_by = $4, reviewed_at = now(), updated_at = now()
        WHERE id = $1`,
      [agencyId, rule.to, comment ?? null, req.user.id],
    );
    // Every QC action is written to the audit trail in the same transaction as the change.
    await recordAudit(db, {
      agencyId, actorId: req.user.id, action: rule.audit,
      fromStatus: agency.status, toStatus: rule.to, comment,
    });
    await notify(db, { userId: agency.user_id, email: agency.email, title: rule.title, body: rule.body(comment) });
  });

  const application = await loadApplication(agencyId, { includeActors: true });
  res.json({ application, allowedActions: allowedActions(application.status) });
});

router.get('/documents/:id', async (req, res) => {
  const { rows } = await query('SELECT * FROM agency_documents WHERE id = $1', [idParam(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, 'Document not found.');
  sendDocument(res, rows[0], req.query.download === '1');
});

router.get('/audit-log', async (req, res) => {
  const { rows } = await query(
    `SELECT l.id, l.action, l.from_status, l.to_status, l.comment, l.created_at,
            a.id AS agency_id, a.company_name,
            u.name AS actor_name, u.email AS actor_email, u.role AS actor_role
       FROM audit_log l
       JOIN agencies a ON a.id = l.agency_id
       JOIN users u ON u.id = l.actor_id
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT 300`,
  );
  res.json({
    entries: rows.map((r) => ({
      id: r.id, action: r.action, fromStatus: r.from_status, toStatus: r.to_status, comment: r.comment,
      at: r.created_at, agencyId: r.agency_id, companyName: r.company_name,
      actor: { name: r.actor_name, email: r.actor_email, role: r.actor_role },
    })),
  });
});

export default router;

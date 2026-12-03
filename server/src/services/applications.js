import { query } from '../db.js';

export const STATUS_LABELS = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  changes_requested: 'Changes requested',
  suspended: 'Suspended',
};

/** Append a row to the audit trail. `db` may be a transaction client. */
export function recordAudit(db, { agencyId, actorId, action, fromStatus, toStatus, comment }) {
  return db.query(
    `INSERT INTO audit_log (agency_id, actor_id, action, from_status, to_status, comment)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [agencyId, actorId, action, fromStatus ?? null, toStatus, comment ?? null],
  );
}

/**
 * On-screen notification + mock email. No real mail is sent: the "email" is
 * printed to the server console, which is what the assignment allows.
 */
export async function notify(db, { userId, email, title, body }) {
  await db.query('INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3)', [userId, title, body]);
  if (process.env.NODE_ENV !== 'test') {
    console.log(
      ['', '----- MOCK EMAIL -----', `To:      ${email}`, `Subject: ${title}`, '', body, '----------------------', ''].join('\n'),
    );
  }
}

const mapDocument = (d) => ({
  id: d.id,
  docType: d.doc_type,
  originalName: d.original_name,
  mimeType: d.mime_type,
  sizeBytes: d.size_bytes,
  isCurrent: d.is_current,
  uploadedAt: d.uploaded_at,
});

export const mapAgency = (a) => ({
  id: a.id,
  companyName: a.company_name,
  contactPerson: a.contact_person,
  email: a.email,
  phone: a.phone,
  country: a.country,
  city: a.city,
  companyType: a.company_type,
  yearsInBusiness: a.years_in_business,
  website: a.website,
  taxId: a.tax_id,
  iataNumber: a.iata_number,
  status: a.status,
  statusLabel: STATUS_LABELS[a.status],
  statusReason: a.status_reason,
  reviewedAt: a.reviewed_at,
  reviewedBy: a.reviewed_by_name ?? null,
  submittedAt: a.created_at,
  updatedAt: a.updated_at,
});

/** Full application: company details, documents and history. */
export async function loadApplication(agencyId, { includeActors = false } = {}) {
  const agencyResult = await query(
    `SELECT a.*, u.email, r.name AS reviewed_by_name
       FROM agencies a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN users r ON r.id = a.reviewed_by
      WHERE a.id = $1`,
    [agencyId],
  );
  if (!agencyResult.rows[0]) return null;

  const [documents, history] = await Promise.all([
    query('SELECT * FROM agency_documents WHERE agency_id = $1 ORDER BY is_current DESC, uploaded_at DESC', [agencyId]),
    query(
      `SELECT l.*, u.name AS actor_name, u.email AS actor_email, u.role AS actor_role
         FROM audit_log l JOIN users u ON u.id = l.actor_id
        WHERE l.agency_id = $1
        ORDER BY l.created_at, l.id`,
      [agencyId],
    ),
  ]);

  return {
    ...mapAgency(agencyResult.rows[0]),
    documents: documents.rows.map(mapDocument),
    history: history.rows.map((h) => ({
      id: h.id,
      action: h.action,
      fromStatus: h.from_status,
      toStatus: h.to_status,
      comment: h.comment,
      at: h.created_at,
      // Agents see "Saffron Route QC team" rather than staff names.
      actor: includeActors
        ? { name: h.actor_name, email: h.actor_email, role: h.actor_role }
        : { name: h.actor_role === 'agent' ? 'You' : 'Saffron Route QC team', role: h.actor_role },
    })),
  };
}

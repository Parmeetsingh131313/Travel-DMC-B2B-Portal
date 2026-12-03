import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fetchFileUrl } from '../api.js';
import { Alert, Field, Spinner, StatusBadge, formatDateTime } from '../components/ui.jsx';

const ACTIONS = {
  approve: { label: 'Approve', done: 'Approved. The agent can now sign in.', comment: 'optional', prompt: 'Internal note', button: 'Approve agency', tone: 'btn-primary' },
  request_info: { label: 'Request more info', done: 'Request sent to the agent.', comment: 'required', prompt: 'What do you need from the agent?', button: 'Send request', tone: 'btn-primary' },
  reject: { label: 'Reject', done: 'Rejected. The agent will see your reason.', comment: 'required', prompt: 'Reason for rejecting (the agent will see this)', button: 'Reject application', tone: 'btn-danger' },
  suspend: { label: 'Suspend', done: 'Suspended. The agent has been signed out.', comment: 'required', prompt: 'Reason for suspending (the agent will see this)', button: 'Suspend account', tone: 'btn-danger' },
  reactivate: { label: 'Reactivate', done: 'Reactivated. The agent can sign in again.', comment: 'optional', prompt: 'Internal note', button: 'Reactivate account', tone: 'btn-primary' },
};

const AUDIT_TEXT = {
  submitted: 'submitted the application',
  resubmitted: 'sent an updated application',
  approved: 'approved the application',
  rejected: 'rejected the application',
  info_requested: 'requested more information',
  suspended: 'suspended the account',
  reactivated: 'reactivated the account',
};

const DOC_LABEL = { trade_licence: 'Trade licence', id_proof: 'ID proof' };

function DocumentCard({ doc }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);

  // Documents are private, so they are fetched with the session and shown from a blob URL.
  useEffect(() => {
    let url;
    let cancelled = false;
    fetchFileUrl(`/admin/documents/${doc.id}`)
      .then((file) => { url = file.url; if (!cancelled) setPreview(file); })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [doc.id]);

  return (
    <figure className={`doc-card ${doc.isCurrent ? '' : 'doc-card-old'}`}>
      <div className="doc-preview">
        {error && <p className="muted">{error}</p>}
        {!preview && !error && <Spinner label="Loading preview" />}
        {preview && (doc.mimeType === 'application/pdf'
          ? <iframe src={preview.url} title={`${DOC_LABEL[doc.docType]} preview`} />
          : <img src={preview.url} alt={`${DOC_LABEL[doc.docType]} uploaded by the agent`} />)}
      </div>
      <figcaption>
        <div>
          <strong>{DOC_LABEL[doc.docType]}</strong>{!doc.isCurrent && <span className="muted"> (replaced)</span>}
          <div className="muted">{doc.originalName}, {(doc.sizeBytes / 1024).toFixed(0)} KB, uploaded {formatDateTime(doc.uploadedAt)}</div>
        </div>
        {preview && <a className="btn btn-outline btn-small" href={preview.url} download={doc.originalName}>Download</a>}
      </figcaption>
    </figure>
  );
}

export default function AdminApplication() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [action, setAction] = useState('');
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setData(null);
    api(`/admin/applications/${id}`).then(setData).catch((err) => setError(err.message));
  }, [id]);

  async function submitAction(event) {
    event.preventDefault();
    const rule = ACTIONS[action];
    if (rule.comment === 'required' && comment.trim().length < 5) {
      setCommentError('Write at least a short sentence. This is recorded in the audit trail.');
      return;
    }
    setBusy(true);
    setActionError(null);
    setCommentError(null);
    try {
      const result = await api(`/admin/applications/${id}/actions`, { method: 'POST', body: { action, comment: comment.trim() } });
      setData(result);
      setSuccess(rule.done);
      setAction('');
      setComment('');
    } catch (err) {
      setCommentError(err.errors?.comment ?? null);
      setActionError(err.errors?.comment ? null : err.message);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div className="page"><Alert>{error}</Alert><Link to="/admin">Back to applications</Link></div>;
  if (!data) return <Spinner label="Loading application" />;

  const { application: app, allowedActions } = data;
  const rule = ACTIONS[action];

  return (
    <div className="page">
      <p className="crumb"><Link to="/admin">Applications</Link> / {app.companyName}</p>
      <header className="page-head page-head-row">
        <div>
          <h1>{app.companyName}</h1>
          <p className="lede">{app.companyType} in {app.city}, {app.country}. Submitted {formatDateTime(app.submittedAt)}.</p>
        </div>
        <StatusBadge status={app.status} />
      </header>

      {success && <Alert tone="success" onClose={() => setSuccess(null)}>{success}</Alert>}

      <div className="review-grid">
        <div className="review-main">
          <section className="card">
            <h2>Application details</h2>
            <dl className="details">
              <div><dt>Contact person</dt><dd>{app.contactPerson}</dd></div>
              <div><dt>Email</dt><dd>{app.email}</dd></div>
              <div><dt>Phone</dt><dd>{app.phone}</dd></div>
              <div><dt>Years in business</dt><dd>{app.yearsInBusiness}</dd></div>
              <div><dt>Website</dt><dd>{app.website ?? 'Not provided'}</dd></div>
              <div><dt>GST / tax ID</dt><dd>{app.taxId ?? 'Not provided'}</dd></div>
              <div><dt>IATA / TAAI</dt><dd>{app.iataNumber ?? 'Not provided'}</dd></div>
              <div><dt>Last updated</dt><dd>{formatDateTime(app.updatedAt)}</dd></div>
            </dl>
            {app.statusReason && (
              <div className="reason reason-inline">
                <h3>Latest QC note</h3>
                <p>{app.statusReason}</p>
              </div>
            )}
          </section>

          <section className="card">
            <h2>Documents</h2>
            <div className="doc-grid">
              {app.documents.map((doc) => <DocumentCard key={doc.id} doc={doc} />)}
            </div>
          </section>
        </div>

        <aside className="review-side">
          <section className="card card-action">
            <h2>Decision</h2>
            {allowedActions.length === 0 ? (
              <p className="muted">
                {app.status === 'rejected' ? 'This application was rejected. No further action is available.' : 'No action is available for this status.'}
              </p>
            ) : (
              <form onSubmit={submitAction} noValidate>
                {app.status === 'changes_requested' && <p className="muted">Waiting for the agent to respond. You can still approve or reject.</p>}
                <div className="choice-list" role="radiogroup" aria-label="Choose an action">
                  {allowedActions.map((name) => (
                    <label key={name} className={action === name ? 'choice choice-on' : 'choice'}>
                      <input type="radio" name="action" value={name} checked={action === name}
                        onChange={() => { setAction(name); setCommentError(null); setActionError(null); }} />
                      {ACTIONS[name].label}
                    </label>
                  ))}
                </div>
                {rule && (
                  <>
                    <Field label={rule.prompt} optional={rule.comment === 'optional'} error={commentError}>
                      {(a11y) => <textarea {...a11y} rows={4} maxLength={1000} value={comment} onChange={(e) => { setComment(e.target.value); setCommentError(null); }} />}
                    </Field>
                    {actionError && <Alert>{actionError}</Alert>}
                    <button type="submit" className={`btn ${rule.tone} btn-block`} disabled={busy}>{busy ? 'Saving…' : rule.button}</button>
                  </>
                )}
              </form>
            )}
          </section>

          <section className="card">
            <h2>Audit trail</h2>
            <ol className="timeline">
              {app.history.map((entry) => (
                <li key={entry.id}>
                  <div className="timeline-head">
                    <strong>{entry.actor.name}</strong>
                    <StatusBadge status={entry.toStatus} />
                  </div>
                  <p>{AUDIT_TEXT[entry.action]}</p>
                  <p className="muted">{entry.actor.role === 'qc_admin' ? 'QC staff' : 'Agent'}, {entry.actor.email}<br />{formatDateTime(entry.at)}</p>
                  {entry.comment && <p className="timeline-comment">{entry.comment}</p>}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, fetchFileUrl } from '../api.js';
import { useAuth } from '../auth.jsx';
import { CompanyFields, DocumentFields } from '../components/CompanyFields.jsx';
import { Alert, Spinner, StatusBadge, TextField, formatDateTime } from '../components/ui.jsx';
import { validateCompany, validateEmail, validateFile } from '../validation.js';

const HEADLINES = {
  pending: { title: 'Your application is in review', text: 'Our QC desk is checking your details and documents. There is nothing you need to do right now.' },
  approved: { title: 'Your agency is approved', text: 'You can sign in to see net rates and place bookings.' },
  rejected: { title: 'Your application was not approved', text: 'Our QC desk could not verify your agency. The reason is below.' },
  changes_requested: { title: 'We need a little more from you', text: 'Read the note from our QC desk, update your application below and send it back.' },
  suspended: { title: 'Your account is suspended', text: 'Access to rates and bookings is paused. The reason is below.' },
};

const ACTION_TEXT = {
  submitted: 'Application sent',
  resubmitted: 'Updated application sent',
  approved: 'Approved',
  rejected: 'Not approved',
  info_requested: 'More information requested',
  suspended: 'Account suspended',
  reactivated: 'Account reactivated',
};

const DOC_LABEL = { trade_licence: 'Trade licence', id_proof: 'ID proof' };

/** Shown to visitors who are not signed in: open your application with email + password. */
function AccessForm({ onOpened }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    const found = {};
    const emailError = validateEmail(email);
    if (emailError) found.email = emailError;
    if (!password) found.password = 'Password is required.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setFormError(null);
    try {
      await api('/application/access', { method: 'POST', body: { email, password }, silent: true });
      await onOpened();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page page-auth">
      <form className="card form" onSubmit={onSubmit} noValidate>
        <h1>Check your application</h1>
        <p className="lede">Use the email and password you chose when you registered.</p>
        {formError && <Alert>{formError}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        <button type="submit" className="btn btn-primary btn-large btn-block" disabled={busy}>{busy ? 'Opening…' : 'Show my application'}</button>
        <p className="form-foot">Not registered yet? <Link to="/register">Register your agency</Link>. <Link to="/forgot-password">Forgot your password?</Link></p>
      </form>
    </div>
  );
}

/** Edit form shown only while the status is "changes requested". */
function ResubmitForm({ application, onDone }) {
  const [values, setValues] = useState({
    companyName: application.companyName, companyType: application.companyType, yearsInBusiness: String(application.yearsInBusiness),
    country: application.country, city: application.city, contactPerson: application.contactPerson, phone: application.phone,
    website: application.website ?? '', taxId: application.taxId ?? '', iataNumber: application.iataNumber ?? '',
  });
  const [files, setFiles] = useState({ tradeLicence: null, idProof: null });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    const found = validateCompany(values);
    for (const [name, label] of [['tradeLicence', 'Trade licence'], ['idProof', 'ID proof']]) {
      const fileError = validateFile(files[name], label, { required: false });
      if (fileError) found[name] = fileError;
    }
    setErrors(found);
    if (Object.keys(found).length) { setFormError('Fix the highlighted fields to continue.'); return; }

    const form = new FormData();
    for (const [key, value] of Object.entries(values)) form.set(key, value.trim());
    for (const [key, file] of Object.entries(files)) if (file) form.set(key, file);
    setBusy(true);
    setFormError(null);
    try {
      await api('/application', { method: 'PUT', form });
      await onDone();
    } catch (err) {
      setErrors(err.errors ?? {});
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={onSubmit} noValidate>
      <h2>Update your application</h2>
      {formError && <Alert>{formError}</Alert>}
      <CompanyFields values={values} errors={errors} onChange={(name, value) => { setValues((p) => ({ ...p, [name]: value })); setErrors((p) => ({ ...p, [name]: undefined })); }} />
      <DocumentFields optional files={files} errors={errors} onChange={(name, file) => setFiles((p) => ({ ...p, [name]: file }))} />
      <div className="form-actions">
        <button type="submit" className="btn btn-primary btn-large" disabled={busy}>{busy ? 'Sending…' : 'Send updated application'}</button>
      </div>
    </form>
  );
}

export default function ApplicationStatus() {
  const { user, scope, loading: authLoading, refresh, logout } = useAuth();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const isAgent = user?.role === 'agent';

  const load = useCallback(async () => {
    try {
      setData(await api('/application'));
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { if (isAgent) load(); }, [isAgent, load]);

  async function openDocument(doc) {
    try {
      const { url } = await fetchFileUrl(`/application/documents/${doc.id}`);
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      setError(err.message);
    }
  }

  if (authLoading) return <Spinner label="Checking your session" />;
  if (user?.role === 'qc_admin') {
    return <div className="page page-narrow"><Alert tone="info">You are signed in as QC staff. Applications are on the <Link to="/admin">QC desk</Link>.</Alert></div>;
  }
  if (!isAgent) return <AccessForm onOpened={refresh} />;
  if (error && !data) return <div className="page page-narrow"><Alert>{error}</Alert></div>;
  if (!data) return <Spinner label="Loading your application" />;

  const { application: app, notifications } = data;
  const headline = HEADLINES[app.status];
  const currentDocs = app.documents.filter((d) => d.isCurrent);

  return (
    <div className="page page-narrow">
      {location.state?.justRegistered && app.status === 'pending' && (
        <Alert tone="success" title="Application sent">We emailed a confirmation to {app.email}. Keep your password: you need it to check this page.</Alert>
      )}
      {error && <Alert>{error}</Alert>}

      <section className={`status-hero status-${app.status}`}>
        <div>
          <p className="status-company">{app.companyName}</p>
          <h1>{headline.title}</h1>
          <p className="lede">{headline.text}</p>
          {app.status === 'approved' && scope !== 'full' && (
            <button type="button" className="btn btn-primary btn-large" onClick={async () => { await logout(); window.location.assign('/login'); }}>
              Sign in to the portal
            </button>
          )}
          {app.status === 'approved' && scope === 'full' && <Link to="/dashboard" className="btn btn-primary btn-large">Go to your dashboard</Link>}
        </div>
        {/* Rubber-stamp treatment: the QC decision is a stamp on a document. */}
        <div className="stamp" aria-hidden="true"><span>{app.statusLabel}</span></div>
      </section>

      {app.statusReason && app.status !== 'approved' && app.status !== 'pending' && (
        <section className={`reason reason-${app.status}`}>
          <h2>{app.status === 'changes_requested' ? 'What we need from you' : 'Reason'}</h2>
          <p>{app.statusReason}</p>
          {app.reviewedAt && <p className="muted">Saffron Route QC desk, {formatDateTime(app.reviewedAt)}</p>}
        </section>
      )}

      {app.status === 'changes_requested' && <ResubmitForm application={app} onDone={async () => { await refresh(); await load(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}

      <div className="two-col">
        <section className="card">
          <h2>What has happened so far</h2>
          <ol className="timeline">
            {app.history.map((entry) => (
              <li key={entry.id}>
                <div className="timeline-head">
                  <strong>{ACTION_TEXT[entry.action]}</strong>
                  <StatusBadge status={entry.toStatus} />
                </div>
                <p className="muted">{entry.actor.name}, {formatDateTime(entry.at)}</p>
                {entry.comment && <p className="timeline-comment">{entry.comment}</p>}
              </li>
            ))}
          </ol>
        </section>

        <section className="card">
          <h2>Messages from us</h2>
          {notifications.length === 0 && <p className="muted">No messages yet.</p>}
          <ul className="messages">
            {notifications.map((note) => (
              <li key={note.id}>
                <strong>{note.title}</strong>
                <p>{note.body}</p>
                <p className="muted">{formatDateTime(note.at)}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card">
        <h2>What you sent us</h2>
        <dl className="details">
          <div><dt>Company</dt><dd>{app.companyName}</dd></div>
          <div><dt>Type</dt><dd>{app.companyType}</dd></div>
          <div><dt>Location</dt><dd>{app.city}, {app.country}</dd></div>
          <div><dt>Years in business</dt><dd>{app.yearsInBusiness}</dd></div>
          <div><dt>Contact</dt><dd>{app.contactPerson}</dd></div>
          <div><dt>Email</dt><dd>{app.email}</dd></div>
          <div><dt>Phone</dt><dd>{app.phone}</dd></div>
          <div><dt>Website</dt><dd>{app.website ?? 'Not provided'}</dd></div>
          <div><dt>GST / tax ID</dt><dd>{app.taxId ?? 'Not provided'}</dd></div>
          <div><dt>IATA / TAAI</dt><dd>{app.iataNumber ?? 'Not provided'}</dd></div>
        </dl>
        <h3>Documents</h3>
        <ul className="doc-list">
          {currentDocs.map((doc) => (
            <li key={doc.id}>
              <span><strong>{DOC_LABEL[doc.docType]}</strong> <span className="muted">{doc.originalName}</span></span>
              <button type="button" className="btn btn-outline btn-small" onClick={() => openDocument(doc)}>Open</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

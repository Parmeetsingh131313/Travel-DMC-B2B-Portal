import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, Spinner, StatusBadge, formatDateTime } from '../components/ui.jsx';

const ACTION_TEXT = {
  submitted: 'Submitted',
  resubmitted: 'Resubmitted',
  approved: 'Approved',
  rejected: 'Rejected',
  info_requested: 'Requested info',
  suspended: 'Suspended',
  reactivated: 'Reactivated',
};

export default function AdminAudit() {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState(null);
  const [staffOnly, setStaffOnly] = useState(true);

  useEffect(() => {
    api('/admin/audit-log').then((data) => setEntries(data.entries)).catch((err) => setError(err.message));
  }, []);

  const shown = entries?.filter((e) => !staffOnly || e.actor.role === 'qc_admin') ?? [];

  return (
    <div className="page">
      <header className="page-head page-head-row">
        <div>
          <h1>Audit trail</h1>
          <p className="lede">Every action on every application: who did it, what changed and when. Entries cannot be edited or deleted.</p>
        </div>
        <label className="check">
          <input type="checkbox" checked={staffOnly} onChange={(e) => setStaffOnly(e.target.checked)} />
          QC staff actions only
        </label>
      </header>

      {error && <Alert>{error}</Alert>}
      {!entries && !error && <Spinner label="Loading audit trail" />}

      {entries && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>When</th><th>Who</th><th>Action</th><th>Application</th><th>Status change</th><th>Comment</th></tr>
            </thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id}>
                  <td className="nowrap">{formatDateTime(e.at)}</td>
                  <td>{e.actor.name}<div className="muted">{e.actor.role === 'qc_admin' ? 'QC staff' : 'Agent'}, {e.actor.email}</div></td>
                  <td>{ACTION_TEXT[e.action]}</td>
                  <td><Link to={`/admin/applications/${e.agencyId}`}>{e.companyName}</Link></td>
                  <td className="nowrap">
                    {e.fromStatus && <><StatusBadge status={e.fromStatus} /> to </>}
                    <StatusBadge status={e.toStatus} />
                  </td>
                  <td className="table-comment">{e.comment ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

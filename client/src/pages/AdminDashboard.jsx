import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, toQuery } from '../api.js';
import { Alert, EmptyState, Spinner, StatusBadge, formatDateTime } from '../components/ui.jsx';

const STATUSES = [
  { key: '', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'changes_requested', label: 'Changes requested' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'suspended', label: 'Suspended' },
];

export default function AdminDashboard() {
  // Filters live in the URL so a filtered view can be bookmarked or shared.
  const [params, setParams] = useSearchParams();
  const filters = { status: params.get('status') ?? '', from: params.get('from') ?? '', to: params.get('to') ?? '', q: params.get('q') ?? '' };
  const [search, setSearch] = useState(filters.q);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const queryString = toQuery(filters);

  useEffect(() => {
    let cancelled = false;
    if (filters.from && filters.to && filters.from > filters.to) {
      setError('The "from" date must be on or before the "to" date.');
      return undefined;
    }
    api(`/admin/applications?${queryString}`)
      .then((result) => { if (!cancelled) { setData(result); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryString]);

  const setFilter = (name, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value); else next.delete(name);
    setParams(next, { replace: true });
  };

  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;
  const hasFilters = filters.status || filters.from || filters.to || filters.q;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Agent applications</h1>
        <p className="lede">{data ? `${data.counts.pending} waiting for review, ${total} in total.` : 'Loading the queue.'}</p>
      </header>

      <div className="filter-bar">
        <div className="tabs" role="group" aria-label="Filter by status">
          {STATUSES.map((s) => (
            <button key={s.key} type="button" className={filters.status === s.key ? 'tab tab-active' : 'tab'}
              aria-pressed={filters.status === s.key} onClick={() => setFilter('status', s.key)}>
              {s.label}
              {data && <span className="tab-count">{s.key ? data.counts[s.key] : total}</span>}
            </button>
          ))}
        </div>
        <form className="filter-fields" onSubmit={(e) => { e.preventDefault(); setFilter('q', search.trim()); }}>
          <label>Submitted from<input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => setFilter('from', e.target.value)} /></label>
          <label>to<input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => setFilter('to', e.target.value)} /></label>
          <label className="filter-search">Search<input type="search" placeholder="Company, contact or email" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          <button type="submit" className="btn btn-outline">Search</button>
          {hasFilters && <button type="button" className="btn btn-quiet" onClick={() => { setSearch(''); setParams({}, { replace: true }); }}>Clear filters</button>}
        </form>
      </div>

      {error && <Alert>{error}</Alert>}
      {!data && !error && <Spinner label="Loading applications" />}

      {data && data.applications.length === 0 && (
        <EmptyState title="No applications match these filters">Try another status or a wider date range.</EmptyState>
      )}

      {data && data.applications.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Company</th><th>Contact</th><th>Location</th><th>Submitted</th><th>Status</th><th><span className="sr-only">Open</span></th></tr>
            </thead>
            <tbody>
              {data.applications.map((app) => (
                <tr key={app.id}>
                  <td><Link to={`/admin/applications/${app.id}`} className="table-main">{app.companyName}</Link><div className="muted">{app.companyType}</div></td>
                  <td>{app.contactPerson}<div className="muted">{app.email}</div></td>
                  <td>{app.city}, {app.country}</td>
                  <td>{formatDateTime(app.submittedAt)}</td>
                  <td><StatusBadge status={app.status} /></td>
                  <td className="table-action"><Link to={`/admin/applications/${app.id}`} className="btn btn-outline btn-small">Review</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

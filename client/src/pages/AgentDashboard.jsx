import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Alert, StatusBadge, formatDate, formatDateTime, formatMoney, plural } from '../components/ui.jsx';

export default function AgentDashboard() {
  const { user, expiresAt } = useAuth();
  const [bookings, setBookings] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api('/bookings'), api('/application')])
      .then(([b, a]) => {
        setBookings(b.bookings);
        setNotifications(a.notifications);
        if (a.notifications.some((n) => !n.isRead)) api('/application/notifications/read', { method: 'POST' }).catch(() => {});
      })
      .catch((err) => setError(err.message));
  }, []);

  const confirmed = bookings?.filter((b) => b.status === 'confirmed') ?? [];
  const upcoming = confirmed.filter((b) => b.canCancel).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const unread = notifications.filter((n) => !n.isRead);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Welcome back, {user.name.split(' ')[0]}</h1>
        <p className="lede">{user.company}. Approved trade partner.</p>
      </header>

      {error && <Alert>{error}</Alert>}
      {unread.map((note) => <Alert key={note.id} tone="success" title={note.title}>{note.body}</Alert>)}

      <div className="quick-links">
        <Link to="/hotels" className="quick quick-primary">
          <h2>Find hotels</h2>
          <p>Search net rates in Dubai, Bali, Bangkok and Singapore.</p>
        </Link>
        <Link to="/bookings" className="quick">
          <h2>My bookings</h2>
          <p>{bookings ? `${plural(confirmed.length, 'confirmed booking')}, ${bookings.length - confirmed.length} cancelled.` : 'Loading your bookings.'}</p>
        </Link>
        <Link to="/application" className="quick">
          <h2>Agency profile</h2>
          <p>Your company details, documents and verification history.</p>
        </Link>
      </div>

      <div className="two-col">
        <section className="card">
          <h2>Next arrivals</h2>
          {bookings && upcoming.length === 0 && <p className="muted">No upcoming stays. <Link to="/hotels">Search hotels</Link> to place your first booking.</p>}
          <ul className="mini-list">
            {upcoming.slice(0, 4).map((b) => (
              <li key={b.id}>
                <div>
                  <Link to={`/bookings/${b.id}`}><strong>{b.hotel.name}</strong></Link>
                  <div className="muted">{b.leadGuestName}, {formatDate(b.checkIn)} for {plural(b.price.nights, 'night')}</div>
                </div>
                <div className="mini-right">
                  <span>{formatMoney(b.price.netTotal, b.currency)}</span>
                  <StatusBadge status={b.status} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>Your session</h2>
          <dl className="details details-single">
            <div><dt>Signed in as</dt><dd>{user.name} ({user.email})</dd></div>
            <div><dt>Company</dt><dd>{user.company}</dd></div>
            <div><dt>Signs out automatically</dt><dd>{formatDateTime(expiresAt)}</dd></div>
          </dl>
        </section>
      </div>
    </div>
  );
}

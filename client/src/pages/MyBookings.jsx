import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, EmptyState, Spinner, StatusBadge, formatDate, formatMoney, plural } from '../components/ui.jsx';

/** Two-step cancel button: the second click confirms, so no blocking browser dialog is needed. */
export function CancelButton({ booking, onCancelled, onError }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!booking.canCancel) return null;

  async function cancel() {
    setBusy(true);
    try {
      const { booking: updated } = await api(`/bookings/${booking.id}/cancel`, { method: 'POST' });
      onCancelled(updated);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  if (!confirming) {
    return <button type="button" className="btn btn-outline-danger btn-small" onClick={() => setConfirming(true)}>Cancel booking</button>;
  }
  return (
    <span className="confirm-inline" role="group" aria-label={`Cancel booking ${booking.reference}?`}>
      <span>Cancel {booking.reference}?</span>
      <button type="button" className="btn btn-danger btn-small" onClick={cancel} disabled={busy}>{busy ? 'Cancelling…' : 'Yes, cancel it'}</button>
      <button type="button" className="btn btn-quiet btn-small" onClick={() => setConfirming(false)} disabled={busy}>Keep booking</button>
    </span>
  );
}

export default function MyBookings() {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    api('/bookings').then((data) => setBookings(data.bookings)).catch((err) => setError(err.message));
  }, []);

  const replace = (updated) => {
    setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setMessage(`Booking ${updated.reference} is cancelled. It stays in your list for your records.`);
  };

  const shown = bookings?.filter((b) => filter === 'all' || b.status === filter) ?? [];
  const count = (status) => bookings?.filter((b) => b.status === status).length ?? 0;

  return (
    <div className="page">
      <header className="page-head page-head-row">
        <div>
          <h1>My bookings</h1>
          <p className="lede">Only bookings made by your agency appear here.</p>
        </div>
        <Link to="/hotels" className="btn btn-primary">Make a booking</Link>
      </header>

      {error && <Alert onClose={() => setError(null)}>{error}</Alert>}
      {message && <Alert tone="success" onClose={() => setMessage(null)}>{message}</Alert>}
      {!bookings && !error && <Spinner label="Loading your bookings" />}

      {bookings && bookings.length === 0 && (
        <EmptyState title="You have not made any bookings yet">
          <Link to="/hotels" className="btn btn-primary">Find hotels</Link>
        </EmptyState>
      )}

      {bookings && bookings.length > 0 && (
        <>
          <div className="tabs" role="group" aria-label="Filter by status">
            {[['all', 'All', bookings.length], ['confirmed', 'Confirmed', count('confirmed')], ['cancelled', 'Cancelled', count('cancelled')]].map(([key, label, n]) => (
              <button key={key} type="button" className={filter === key ? 'tab tab-active' : 'tab'} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}<span className="tab-count">{n}</span>
              </button>
            ))}
          </div>

          {shown.length === 0 && <p className="muted">No {filter} bookings.</p>}

          <ul className="booking-list">
            {shown.map((b) => (
              <li key={b.id} className={`booking-row ${b.status === 'cancelled' ? 'booking-row-cancelled' : ''}`}>
                <img src={b.hotel.imageUrl} alt="" loading="lazy" />
                <div className="booking-row-main">
                  <div className="booking-row-title">
                    <Link to={`/bookings/${b.id}`}><strong>{b.hotel.name}</strong></Link>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="muted">{b.room.name}, {b.hotel.destination}</p>
                  <p>{formatDate(b.checkIn)} to {formatDate(b.checkOut)} ({plural(b.price.nights, 'night')}, {plural(b.rooms, 'room')})</p>
                  <p className="muted">Lead guest {b.leadGuestName}. Reference <span className="ref">{b.reference}</span></p>
                </div>
                <div className="booking-row-side">
                  <span className="muted">Net total</span>
                  <strong>{formatMoney(b.price.netTotal, b.currency)}</strong>
                  <Link to={`/bookings/${b.id}`} className="btn btn-outline btn-small">View voucher</Link>
                  <CancelButton booking={b} onCancelled={replace} onError={setError} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, PriceSummary, Spinner, Stars, formatDate, formatDateTime, plural } from '../components/ui.jsx';
import { CancelButton } from './MyBookings.jsx';

/** Booking confirmation and voucher. Also the "view" page from My bookings. */
export default function BookingDetail() {
  const { bookingId } = useParams();
  const location = useLocation();
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setBooking(null);
    api(`/bookings/${bookingId}`).then((data) => setBooking(data.booking)).catch((err) => setError(err.message));
  }, [bookingId]);

  if (error && !booking) {
    return <div className="page page-narrow"><Alert title="Booking not available">{error}</Alert><Link to="/bookings" className="btn btn-outline">Back to my bookings</Link></div>;
  }
  if (!booking) return <Spinner label="Loading booking" />;

  const cancelled = booking.status === 'cancelled';
  const copy = async () => {
    try { await navigator.clipboard.writeText(booking.reference); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="page page-narrow">
      <p className="crumb"><Link to="/bookings">My bookings</Link> / {booking.reference}</p>

      {location.state?.justBooked && !cancelled && (
        <Alert tone="success" title="Booking confirmed">Quote reference {booking.reference} in any message to our reservations desk.</Alert>
      )}
      {cancelled && <Alert tone="warning" title="This booking is cancelled">Cancelled on {formatDateTime(booking.cancelledAt)}. The record is kept for your accounts.</Alert>}
      {error && <Alert onClose={() => setError(null)}>{error}</Alert>}

      <article className={`voucher ${cancelled ? 'voucher-cancelled' : ''}`}>
        <div className="voucher-main">
          <p className="voucher-kicker">Hotel voucher</p>
          <h1 className="voucher-hotel">{booking.hotel.name}</h1>
          <p className="voucher-sub"><Stars count={booking.hotel.starRating} /> {booking.hotel.location}, {booking.hotel.destination}</p>
          <div className="voucher-dates">
            <div><span>Check-in</span><strong>{formatDate(booking.checkIn)}</strong></div>
            <div className="voucher-nights">{plural(booking.price.nights, 'night')}</div>
            <div><span>Check-out</span><strong>{formatDate(booking.checkOut)}</strong></div>
          </div>
        </div>
        <div className="voucher-stub">
          <span>Reference</span>
          <strong>{booking.reference}</strong>
          <span className="voucher-status">{cancelled ? 'Cancelled' : 'Confirmed'}</span>
          <button type="button" className="btn btn-small voucher-copy" onClick={copy}>{copied ? 'Copied' : 'Copy reference'}</button>
        </div>
      </article>

      <div className="two-col">
        <section className="card">
          <h2>Stay details</h2>
          <dl className="details details-single">
            <div><dt>Room</dt><dd>{plural(booking.rooms, 'room')}: {booking.room.name}</dd></div>
            <div><dt>Includes</dt><dd>{booking.room.inclusions.join(', ')}</dd></div>
            <div><dt>Party</dt><dd>{plural(booking.adults, 'adult')}{booking.children > 0 && `, ${plural(booking.children, 'child', 'children')}`}</dd></div>
            <div><dt>Lead guest</dt><dd>{booking.leadGuestName}</dd></div>
            <div><dt>Other guests</dt><dd>{booking.otherGuests.length ? booking.otherGuests.join(', ') : 'None listed'}</dd></div>
            <div><dt>Special requests</dt><dd>{booking.specialRequests || 'None'}</dd></div>
            <div><dt>Booked on</dt><dd>{formatDateTime(booking.createdAt)}</dd></div>
          </dl>
        </section>

        <section className="card">
          <h2>Price summary</h2>
          <PriceSummary price={booking.price} currency={booking.currency} />
        </section>
      </div>

      <div className="page-actions">
        <Link to="/bookings" className="btn btn-outline">All bookings</Link>
        <button type="button" className="btn btn-outline" onClick={() => window.print()}>Print voucher</button>
        <CancelButton booking={booking} onCancelled={setBooking} onError={setError} />
      </div>
    </div>
  );
}

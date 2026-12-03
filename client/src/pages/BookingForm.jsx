import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, Field, PriceSummary, Spinner, Stars, TextField, formatDate, plural } from '../components/ui.jsx';
import { readStay, stayQuery } from '../stay.js';
import { validatePersonName } from '../validation.js';

export default function BookingForm() {
  const { roomTypeId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const stay = readStay(params);
  const travellers = Number(stay.adults) + Number(stay.children);

  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);
  const [leadGuestName, setLeadGuestName] = useState('');
  const [otherGuests, setOtherGuests] = useState([]);
  const [specialRequests, setSpecialRequests] = useState('');
  const [markup, setMarkup] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  const markupNumber = markup === '' ? 0 : Number(markup);
  const markupValid = Number.isFinite(markupNumber) && markupNumber >= 0 && markupNumber <= 100000;
  const stayKey = stayQuery(stay);

  // The price always comes from the server. Changing the markup asks for a fresh
  // quote (after a short pause) instead of doing the maths in the browser.
  useEffect(() => {
    if (!markupValid) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      api('/bookings/quote', {
        method: 'POST',
        body: { roomTypeId, checkIn: stay.checkIn, checkOut: stay.checkOut, rooms: stay.rooms, adults: stay.adults, children: stay.children, markup: markupNumber },
      })
        .then((result) => { if (!cancelled) { setQuote(result); setQuoteError(null); } })
        .catch((err) => { if (!cancelled) setQuoteError(Object.values(err.errors ?? {})[0] ?? err.message); });
    }, quote ? 300 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomTypeId, stayKey, markupNumber, markupValid]);

  const setGuest = (index, value) => {
    setOtherGuests((prev) => prev.map((g, i) => (i === index ? value : g)));
    setErrors((prev) => ({ ...prev, [`otherGuests.${index}`]: undefined }));
  };

  async function onSubmit(event) {
    event.preventDefault();
    const found = {};
    const lead = validatePersonName(leadGuestName, 'Lead guest name');
    if (lead) found.leadGuestName = lead;
    otherGuests.forEach((guest, index) => {
      const guestError = validatePersonName(guest, 'Guest name');
      if (guestError) found[`otherGuests.${index}`] = guestError;
    });
    if (!markupValid) found.markup = 'Markup must be an amount from 0 to 100,000.';
    if (specialRequests.length > 500) found.specialRequests = 'Keep special requests under 500 characters.';
    setErrors(found);
    if (Object.keys(found).length) { setFormError('Fix the highlighted fields to continue.'); return; }

    setBusy(true);
    setFormError(null);
    try {
      const { booking } = await api('/bookings', {
        method: 'POST',
        body: {
          roomTypeId, checkIn: stay.checkIn, checkOut: stay.checkOut, rooms: stay.rooms, adults: stay.adults, children: stay.children,
          leadGuestName: leadGuestName.trim(), otherGuests: otherGuests.map((g) => g.trim()), specialRequests: specialRequests.trim(), markup: markupNumber,
        },
      });
      navigate(`/bookings/${booking.id}`, { replace: true, state: { justBooked: true } });
    } catch (err) {
      setErrors(err.errors ?? {});
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (quoteError && !quote) {
    return <div className="page page-narrow"><Alert title="This room cannot be booked for these dates">{quoteError}</Alert><Link to="/hotels" className="btn btn-outline">Back to search</Link></div>;
  }
  if (!quote) return <Spinner label="Getting the latest rate" />;

  const { hotel, room, price, currency } = quote;

  return (
    <div className="page">
      <p className="crumb"><Link to={`/hotels/${hotel.id}?${stayKey}`}>{hotel.name}</Link> / Booking request</p>
      <header className="page-head">
        <h1>Booking request</h1>
        <p className="lede">No payment is taken here. Your booking is confirmed instantly and invoiced to your agency account.</p>
      </header>

      {formError && <Alert>{formError}</Alert>}

      <div className="booking-grid">
        <form className="card form" onSubmit={onSubmit} noValidate>
          <fieldset className="form-section">
            <legend>Guests</legend>
            <TextField label="Lead guest name" value={leadGuestName} maxLength={80} autoComplete="off"
              onChange={(e) => { setLeadGuestName(e.target.value); setErrors((p) => ({ ...p, leadGuestName: undefined })); setFormError(null); }}
              error={errors.leadGuestName} hint="As written on the passport. The voucher is issued in this name." />

            {otherGuests.map((guest, index) => (
              <div className="guest-row" key={index}>
                <TextField label={`Guest ${index + 2}`} value={guest} maxLength={80} autoComplete="off"
                  onChange={(e) => setGuest(index, e.target.value)} error={errors[`otherGuests.${index}`]} />
                <button type="button" className="btn btn-quiet btn-small" onClick={() => setOtherGuests((prev) => prev.filter((_, i) => i !== index))}>Remove</button>
              </div>
            ))}
            {errors.otherGuests && <p className="field-error">{errors.otherGuests}</p>}
            {otherGuests.length < travellers - 1 && (
              <button type="button" className="btn btn-outline btn-small" onClick={() => setOtherGuests((prev) => [...prev, ''])}>
                Add another guest name
              </button>
            )}
          </fieldset>

          <fieldset className="form-section">
            <legend>Requests and pricing</legend>
            <Field label="Special requests" optional error={errors.specialRequests} hint={`${specialRequests.length} of 500 characters. Requests are passed to the hotel but cannot be guaranteed.`}>
              {(a11y) => <textarea {...a11y} rows={3} maxLength={500} value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} />}
            </Field>
            <TextField label={`Your markup (${currency})`} optional type="number" min="0" step="0.01" inputMode="decimal" value={markup} placeholder="0.00"
              onChange={(e) => { setMarkup(e.target.value); setErrors((p) => ({ ...p, markup: undefined })); }}
              error={errors.markup ?? (!markupValid ? 'Markup must be an amount from 0 to 100,000.' : undefined)}
              hint="A flat amount added on top of the net total. It only changes the price you quote your client." className="field-short" />
          </fieldset>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary btn-large" disabled={busy}>{busy ? 'Confirming…' : 'Confirm booking'}</button>
            <Link to={`/hotels/${hotel.id}?${stayKey}`} className="btn btn-quiet">Back to rooms</Link>
          </div>
        </form>

        <aside className="card summary">
          <img src={hotel.imageUrl} alt="" />
          <Stars count={hotel.starRating} />
          <h2>{hotel.name}</h2>
          <p className="muted">{hotel.location}, {hotel.destination}</p>
          <dl className="details details-single">
            <div><dt>Room</dt><dd>{room.name} ({room.bedType})</dd></div>
            <div><dt>Includes</dt><dd>{room.inclusions.join(', ')}</dd></div>
            <div><dt>Check-in</dt><dd>{formatDate(stay.checkIn)}</dd></div>
            <div><dt>Check-out</dt><dd>{formatDate(stay.checkOut)}</dd></div>
            <div><dt>Party</dt><dd>{plural(Number(stay.rooms), 'room')}, {plural(Number(stay.adults), 'adult')}{Number(stay.children) > 0 && `, ${plural(Number(stay.children), 'child', 'children')}`}</dd></div>
          </dl>
          <h3>Price summary</h3>
          <PriceSummary price={price} currency={currency} />
          {quoteError && <Alert>{quoteError}</Alert>}
        </aside>
      </div>
    </div>
  );
}

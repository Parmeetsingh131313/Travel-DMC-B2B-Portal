import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, Spinner, Stars, formatDate, formatMoney, plural } from '../components/ui.jsx';
import { readStay, stayQuery } from '../stay.js';
import { SearchForm } from './HotelSearch.jsx';

export default function HotelDetail() {
  const { hotelId } = useParams();
  const [params, setParams] = useSearchParams();
  const stay = readStay(params);
  const query = stayQuery({ ...stay, destinationId: '' });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api(`/hotels/${hotelId}?${query}`)
      .then((result) => { if (!cancelled) { setData(result); setError(null); } })
      .catch((err) => { if (!cancelled) setError(Object.values(err.errors ?? {})[0] ?? err.message); });
    return () => { cancelled = true; };
  }, [hotelId, query]);

  if (error && !data) {
    return <div className="page"><Alert>{error}</Alert><Link to="/hotels" className="btn btn-outline">Back to search</Link></div>;
  }
  if (!data) return <Spinner label="Loading hotel" />;

  const { hotel, roomTypes, nights } = data;
  const backQuery = stayQuery(stay);

  return (
    <div className="page">
      <p className="crumb"><Link to={stay.destinationId ? `/hotels?${backQuery}` : '/hotels'}>Search results</Link> / {hotel.name}</p>

      <div className="hotel-hero">
        <img src={hotel.imageUrl} alt={`Illustrated view near ${hotel.name}`} />
        <div className="hotel-hero-text">
          <Stars count={hotel.starRating} />
          <h1>{hotel.name}</h1>
          <p className="hotel-location">{hotel.location}, {hotel.destination}, {hotel.country}</p>
          <p>{hotel.description}</p>
          <ul className="chips">{hotel.amenities.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      </div>

      <section className="card search-card">
        <h2>Your stay</h2>
        <SearchForm key={backQuery} initial={stay} destinations={[]} showDestination={false} submitLabel="Update rates"
          onSearch={(next) => setParams(new URLSearchParams(stayQuery({ ...next, destinationId: stay.destinationId })), { replace: true })} />
      </section>

      {error && <Alert>{error}</Alert>}

      <section>
        <h2>Rooms and rates</h2>
        <p className="muted">
          {formatDate(stay.checkIn)} to {formatDate(stay.checkOut)}, {plural(nights, 'night')}, {plural(Number(stay.rooms), 'room')},{' '}
          {plural(Number(stay.adults), 'adult')}{Number(stay.children) > 0 && ` and ${plural(Number(stay.children), 'child', 'children')}`}
        </p>
        <ul className="room-list">
          {roomTypes.map((room) => (
            <li key={room.id} className={`room ${room.fits ? '' : 'room-unfit'}`}>
              <div className="room-info">
                <h3>{room.name}</h3>
                <p className="muted">{room.bedType}. Sleeps {plural(room.maxAdults, 'adult')}{room.maxChildren > 0 && ` and ${plural(room.maxChildren, 'child', 'children')}`} per room.</p>
                <ul className="chips chips-include">{room.inclusions.map((i) => <li key={i}>{i}</li>)}</ul>
              </div>
              <div className="room-rate">
                <span className="muted">Per room per night</span>
                <strong>{formatMoney(room.price.ratePerNight, hotel.currency)}</strong>
              </div>
              <div className="room-total">
                <span className="muted">Net total incl. {room.price.taxPercent}% tax</span>
                <strong>{formatMoney(room.price.netTotal, hotel.currency)}</strong>
                {room.fits
                  ? <Link to={`/book/${room.id}?${backQuery}`} className="btn btn-primary">Book this room</Link>
                  : <span className="room-note">Too small for this party. Add rooms or pick a larger room.</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

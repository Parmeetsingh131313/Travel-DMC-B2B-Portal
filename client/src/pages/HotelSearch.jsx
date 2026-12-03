import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, toQuery } from '../api.js';
import { Alert, EmptyState, Field, Spinner, Stars, TextField, formatDate, formatMoney, plural } from '../components/ui.jsx';
import { readStay, stayQuery } from '../stay.js';
import { MAX_NIGHTS, addDays, isoDate, validateStay } from '../validation.js';

const SORTS = [
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating_desc', label: 'Star rating: high to low' },
  { value: 'rating_asc', label: 'Star rating: low to high' },
];

const csv = (params, key) => (params.get(key) ? params.get(key).split(',') : []);

export function SearchForm({ initial, destinations, onSearch, submitLabel = 'Search hotels', showDestination = true }) {
  const [stay, setStay] = useState(initial);
  const [errors, setErrors] = useState({});
  const today = isoDate();

  const set = (name, value) => {
    setStay((prev) => {
      const next = { ...prev, [name]: value };
      // Moving check-in past check-out pushes check-out forward, keeping the stay valid.
      if (name === 'checkIn' && value && value >= prev.checkOut) next.checkOut = addDays(value, 1);
      return next;
    });
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  function onSubmit(event) {
    event.preventDefault();
    const found = validateStay(stay);
    if (!showDestination) delete found.destinationId;
    setErrors(found);
    if (!Object.keys(found).length) onSearch(stay);
  }

  return (
    <form className="search-form" onSubmit={onSubmit} noValidate>
      {showDestination && (
        <Field label="Destination" error={errors.destinationId} className="search-destination">
          {(a11y) => (
            <select {...a11y} value={stay.destinationId} onChange={(e) => set('destinationId', e.target.value)}>
              <option value="">Where to?</option>
              {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}, {d.country}</option>)}
            </select>
          )}
        </Field>
      )}
      <TextField label="Check-in" type="date" min={today} value={stay.checkIn} onChange={(e) => set('checkIn', e.target.value)} error={errors.checkIn} />
      <TextField label="Check-out" type="date" min={stay.checkIn ? addDays(stay.checkIn, 1) : today}
        max={stay.checkIn ? addDays(stay.checkIn, MAX_NIGHTS) : undefined}
        value={stay.checkOut} onChange={(e) => set('checkOut', e.target.value)} error={errors.checkOut} />
      <TextField label="Rooms" type="number" min="1" max="9" value={stay.rooms} onChange={(e) => set('rooms', e.target.value)} error={errors.rooms} className="search-small" />
      <TextField label="Adults" type="number" min="1" max="27" value={stay.adults} onChange={(e) => set('adults', e.target.value)} error={errors.adults} className="search-small" />
      <TextField label="Children" type="number" min="0" max="18" value={stay.children} onChange={(e) => set('children', e.target.value)} error={errors.children} className="search-small" />
      <button type="submit" className="btn btn-primary search-submit">{submitLabel}</button>
    </form>
  );
}

export default function HotelSearch() {
  const [params, setParams] = useSearchParams();
  const [destinations, setDestinations] = useState([]);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const stay = readStay(params);
  const hasSearch = Boolean(params.get('destinationId'));
  const filters = {
    minPrice: params.get('minPrice') ?? '', maxPrice: params.get('maxPrice') ?? '',
    stars: csv(params, 'stars'), amenities: csv(params, 'amenities'), sort: params.get('sort') ?? 'price_asc',
  };
  const [priceDraft, setPriceDraft] = useState({ min: filters.minPrice, max: filters.maxPrice });
  // Always send a complete, explicit query (defaults included), whatever the URL holds.
  const queryString = toQuery({ ...stay, minPrice: filters.minPrice, maxPrice: filters.maxPrice, stars: filters.stars.join(','), amenities: filters.amenities.join(','), sort: filters.sort });

  useEffect(() => {
    api('/hotels/destinations').then((d) => setDestinations(d.destinations)).catch((err) => setError(err.message));
  }, []);

  // The URL is the single source of truth: any change to it re-runs the search.
  useEffect(() => {
    if (!hasSearch) { setResults(null); return undefined; }
    let cancelled = false;
    setLoading(true);
    api(`/hotels/search?${queryString}`)
      .then((data) => { if (!cancelled) { setResults(data); setError(null); } })
      .catch((err) => { if (!cancelled) { setResults(null); setError(Object.values(err.errors ?? {})[0] ?? err.message); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [queryString, hasSearch]);

  const setFilter = (name, value) => {
    const next = new URLSearchParams(params);
    const text = Array.isArray(value) ? value.join(',') : value;
    if (text) next.set(name, text); else next.delete(name);
    setParams(next, { replace: true });
  };
  const toggle = (name, item) => {
    const current = filters[name];
    setFilter(name, current.includes(item) ? current.filter((v) => v !== item) : [...current, item]);
  };
  const applyPrice = (event) => {
    event.preventDefault();
    const next = new URLSearchParams(params);
    for (const [key, value] of [['minPrice', priceDraft.min], ['maxPrice', priceDraft.max]]) {
      if (value !== '' && Number(value) >= 0) next.set(key, value); else next.delete(key);
    }
    setParams(next, { replace: true });
  };
  const clearFilters = () => {
    setPriceDraft({ min: '', max: '' });
    setParams(new URLSearchParams(`${stayQuery(stay)}&sort=${filters.sort}`), { replace: true });
  };

  const destination = destinations.find((d) => String(d.id) === stay.destinationId);
  const activeFilters = filters.minPrice || filters.maxPrice || filters.stars.length || filters.amenities.length;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Find hotels</h1>
        <p className="lede">Rates shown are net B2B rates in US dollars, before taxes.</p>
      </header>

      <div className="card search-card">
        <SearchForm key={stayQuery(stay)} initial={stay} destinations={destinations}
          onSearch={(next) => { setPriceDraft({ min: '', max: '' }); setParams(new URLSearchParams(stayQuery(next))); }} />
      </div>

      {error && <Alert>{error}</Alert>}

      {!hasSearch && !error && (
        <div className="destination-grid">
          {destinations.map((d) => (
            <button key={d.id} type="button" className="destination" onClick={() => setParams(new URLSearchParams(stayQuery({ ...stay, destinationId: String(d.id) })))}>
              <strong>{d.name}</strong>
              <span>{d.country}</span>
              <span className="muted">{plural(d.hotelCount, 'hotel')}</span>
            </button>
          ))}
        </div>
      )}

      {hasSearch && loading && !results && <Spinner label="Searching hotels" />}

      {results && (
        <div className="results-layout">
          <aside className="filters" aria-label="Filter results">
            <div className="filters-head">
              <h2>Filters</h2>
              {activeFilters ? <button type="button" className="btn btn-quiet btn-small" onClick={clearFilters}>Clear</button> : null}
            </div>

            <form className="filter-group" onSubmit={applyPrice}>
              <h3>Price for the stay</h3>
              <p className="muted">From {formatMoney(results.facets.minPrice)} to {formatMoney(results.facets.maxPrice)}</p>
              <div className="price-range">
                <label>Min<input type="number" min="0" inputMode="numeric" value={priceDraft.min} placeholder={String(results.facets.minPrice)} onChange={(e) => setPriceDraft((p) => ({ ...p, min: e.target.value }))} /></label>
                <label>Max<input type="number" min="0" inputMode="numeric" value={priceDraft.max} placeholder={String(results.facets.maxPrice)} onChange={(e) => setPriceDraft((p) => ({ ...p, max: e.target.value }))} /></label>
              </div>
              <button type="submit" className="btn btn-outline btn-small">Apply price</button>
            </form>

            <fieldset className="filter-group">
              <legend>Star rating</legend>
              {results.facets.stars.map((s) => (
                <label key={s} className="check">
                  <input type="checkbox" checked={filters.stars.includes(String(s))} onChange={() => toggle('stars', String(s))} />
                  <Stars count={s} />
                </label>
              ))}
            </fieldset>

            <fieldset className="filter-group">
              <legend>Amenities</legend>
              {results.facets.amenities.map((a) => (
                <label key={a} className="check">
                  <input type="checkbox" checked={filters.amenities.includes(a)} onChange={() => toggle('amenities', a)} />
                  {a}
                </label>
              ))}
            </fieldset>
          </aside>

          <section className="results" aria-live="polite">
            <div className="results-head">
              <p>
                <strong>{plural(results.hotels.length, 'hotel')}</strong>
                {results.hotels.length !== results.totalBeforeFilters && ` of ${results.totalBeforeFilters}`}
                {destination && ` in ${destination.name}`}, {formatDate(stay.checkIn, { day: 'numeric', month: 'short' })} to {formatDate(stay.checkOut, { day: 'numeric', month: 'short' })} ({plural(results.nights, 'night')})
              </p>
              <label className="sort">Sort by
                <select value={filters.sort} onChange={(e) => setFilter('sort', e.target.value)}>
                  {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
            </div>

            {results.hotels.length === 0 && (
              <EmptyState title={results.totalBeforeFilters ? 'No hotels match these filters' : 'No hotel can take this party'}>
                {results.totalBeforeFilters
                  ? <button type="button" className="btn btn-outline" onClick={clearFilters}>Clear filters</button>
                  : 'Add another room or reduce the number of guests per room, then search again.'}
              </EmptyState>
            )}

            <ul className="hotel-list">
              {results.hotels.map((hotel) => (
                <li key={hotel.id} className="hotel-card">
                  <img src={hotel.imageUrl} alt="" loading="lazy" />
                  <div className="hotel-body">
                    <div className="hotel-title">
                      <h3><Link to={`/hotels/${hotel.id}?${stayQuery(stay)}`}>{hotel.name}</Link></h3>
                      <Stars count={hotel.starRating} />
                    </div>
                    <p className="hotel-location">{hotel.location}</p>
                    <ul className="chips">
                      {hotel.amenities.slice(0, 6).map((a) => <li key={a}>{a}</li>)}
                      {hotel.amenities.length > 6 && <li>+{hotel.amenities.length - 6} more</li>}
                    </ul>
                  </div>
                  <div className="hotel-price">
                    <span className="muted">Net rate for {plural(results.nights, 'night')}, {plural(Number(stay.rooms), 'room')}</span>
                    <strong>{formatMoney(hotel.stayRate, hotel.currency)}</strong>
                    <span className="muted">{formatMoney(hotel.ratePerNight, hotel.currency)} per room per night, in {hotel.fromRoom}</span>
                    <Link to={`/hotels/${hotel.id}?${stayQuery(stay)}`} className="btn btn-primary">See rooms</Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

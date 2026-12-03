import { Router } from 'express';
import { query } from '../db.js';
import { authenticate, requireApprovedAgent } from '../middleware/auth.js';
import { HttpError, idParam, validate } from '../middleware/errors.js';
import { fitsOccupancy, money, nightsBetween, priceStay } from '../services/pricing.js';
import { searchSchema, staySchema } from '../validators.js';

const router = Router();
// Rates are visible to approved, signed-in agents only.
router.use(authenticate, requireApprovedAgent);

export const mapHotel = (h) => ({
  id: h.id,
  name: h.name,
  starRating: h.star_rating,
  location: h.location,
  destination: h.destination_name,
  country: h.country,
  description: h.description,
  imageUrl: h.image_url,
  amenities: h.amenities,
  taxPercent: h.tax_percent,
  currency: h.currency,
});

router.get('/destinations', async (req, res) => {
  const { rows } = await query(
    `SELECT d.id, d.name, d.country, COUNT(h.id) AS hotel_count
       FROM destinations d LEFT JOIN hotels h ON h.destination_id = d.id
      GROUP BY d.id ORDER BY d.name`,
  );
  res.json({ destinations: rows.map((d) => ({ id: d.id, name: d.name, country: d.country, hotelCount: d.hotel_count })) });
});

router.get('/search', async (req, res) => {
  const search = validate(searchSchema, req.query);
  const nights = nightsBetween(search.checkIn, search.checkOut);

  // For each hotel, the cheapest room type that can hold the party.
  const { rows } = await query(
    `SELECT h.*, d.name AS destination_name, d.country, best.rate_per_night AS from_rate, best.name AS from_room
       FROM hotels h
       JOIN destinations d ON d.id = h.destination_id
       JOIN LATERAL (
              SELECT rt.rate_per_night, rt.name
                FROM room_types rt
               WHERE rt.hotel_id = h.id
                 AND rt.max_adults * $2 >= $3
                 AND rt.max_children * $2 >= $4
               ORDER BY rt.rate_per_night
               LIMIT 1
            ) best ON TRUE
      WHERE h.destination_id = $1`,
    [search.destinationId, search.rooms, search.adults, search.children],
  );

  const all = rows.map((h) => ({
    ...mapHotel(h),
    fromRoom: h.from_room,
    ratePerNight: h.from_rate,
    // Net rate for the whole stay (before taxes), calculated from the stored rate.
    stayRate: money(h.from_rate * nights * search.rooms),
  }));

  // Facets describe the unfiltered result set so the filter panel stays stable.
  const prices = all.map((h) => h.stayRate);
  const facets = {
    minPrice: prices.length ? Math.floor(Math.min(...prices)) : 0,
    maxPrice: prices.length ? Math.ceil(Math.max(...prices)) : 0,
    stars: [...new Set(all.map((h) => h.starRating))].sort((a, b) => b - a),
    amenities: [...new Set(all.flatMap((h) => h.amenities))].sort(),
  };

  let hotels = all;
  if (search.minPrice !== undefined) hotels = hotels.filter((h) => h.stayRate >= search.minPrice);
  if (search.maxPrice !== undefined) hotels = hotels.filter((h) => h.stayRate <= search.maxPrice);
  if (search.stars?.length) hotels = hotels.filter((h) => search.stars.includes(String(h.starRating)));
  if (search.amenities?.length) hotels = hotels.filter((h) => search.amenities.every((a) => h.amenities.includes(a)));

  const sorters = {
    price_asc: (a, b) => a.stayRate - b.stayRate,
    price_desc: (a, b) => b.stayRate - a.stayRate,
    rating_desc: (a, b) => b.starRating - a.starRating || a.stayRate - b.stayRate,
    rating_asc: (a, b) => a.starRating - b.starRating || a.stayRate - b.stayRate,
  };
  hotels = [...hotels].sort((a, b) => sorters[search.sort ?? 'price_asc'](a, b) || a.name.localeCompare(b.name));

  res.json({ nights, totalBeforeFilters: all.length, facets, hotels });
});

router.get('/:id', async (req, res) => {
  const hotelId = idParam(req.params.id);
  const stay = validate(staySchema, req.query);
  const nights = nightsBetween(stay.checkIn, stay.checkOut);

  const [hotelResult, rooms] = await Promise.all([
    query(
      `SELECT h.*, d.name AS destination_name, d.country
         FROM hotels h JOIN destinations d ON d.id = h.destination_id WHERE h.id = $1`,
      [hotelId],
    ),
    query('SELECT * FROM room_types WHERE hotel_id = $1 ORDER BY rate_per_night', [hotelId]),
  ]);
  const hotel = hotelResult.rows[0];
  if (!hotel) throw new HttpError(404, 'Hotel not found.');

  res.json({
    hotel: mapHotel(hotel),
    nights,
    roomTypes: rooms.rows.map((rt) => ({
      id: rt.id,
      name: rt.name,
      bedType: rt.bed_type,
      maxAdults: rt.max_adults,
      maxChildren: rt.max_children,
      inclusions: rt.inclusions,
      fits: fitsOccupancy(rt, stay),
      price: priceStay({ ratePerNight: rt.rate_per_night, nights, rooms: stay.rooms, taxPercent: hotel.tax_percent }),
    })),
  });
});

export default router;

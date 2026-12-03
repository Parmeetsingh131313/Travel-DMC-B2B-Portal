import crypto from 'node:crypto';
import { Router } from 'express';
import { query } from '../db.js';
import { authenticate, requireApprovedAgent } from '../middleware/auth.js';
import { HttpError, idParam, validate } from '../middleware/errors.js';
import { fitsOccupancy, nightsBetween, priceStay, todayISO } from '../services/pricing.js';
import { bookingSchema, quoteSchema } from '../validators.js';

const router = Router();
router.use(authenticate, requireApprovedAgent);

const BOOKING_SELECT = `
  SELECT b.*, h.name AS hotel_name, h.location AS hotel_location, h.star_rating, h.image_url,
         d.name AS destination_name, rt.name AS room_name, rt.inclusions
    FROM bookings b
    JOIN hotels h ON h.id = b.hotel_id
    JOIN destinations d ON d.id = h.destination_id
    JOIN room_types rt ON rt.id = b.room_type_id`;

const mapBooking = (b) => ({
  id: b.id,
  reference: b.reference,
  status: b.status,
  hotel: { id: b.hotel_id, name: b.hotel_name, location: b.hotel_location, starRating: b.star_rating, imageUrl: b.image_url, destination: b.destination_name },
  room: { id: b.room_type_id, name: b.room_name, inclusions: b.inclusions },
  checkIn: b.check_in,
  checkOut: b.check_out,
  rooms: b.rooms,
  adults: b.adults,
  children: b.children,
  leadGuestName: b.lead_guest_name,
  otherGuests: b.other_guests,
  specialRequests: b.special_requests,
  price: {
    ratePerNight: b.rate_per_night, nights: b.nights, rooms: b.rooms, subtotal: b.subtotal,
    taxPercent: b.tax_percent, taxAmount: b.tax_amount, netTotal: b.net_total,
    markupAmount: b.markup_amount, sellingTotal: b.selling_total,
  },
  currency: b.currency,
  canCancel: b.status === 'confirmed' && b.check_in >= todayISO(),
  cancelledAt: b.cancelled_at,
  createdAt: b.created_at,
});

/** Look up the room's current rate in the database and price the stay. */
async function buildQuote(input) {
  const { rows } = await query(
    `SELECT rt.*, h.name AS hotel_name, h.tax_percent, h.currency, h.location, h.star_rating, h.image_url,
            d.name AS destination_name
       FROM room_types rt
       JOIN hotels h ON h.id = rt.hotel_id
       JOIN destinations d ON d.id = h.destination_id
      WHERE rt.id = $1`,
    [input.roomTypeId],
  );
  const room = rows[0];
  if (!room) throw new HttpError(404, 'Room type not found.');
  if (!fitsOccupancy(room, input)) {
    const message = `${room.name} sleeps up to ${room.max_adults} adult${room.max_adults === 1 ? '' : 's'} and ${room.max_children} child${room.max_children === 1 ? '' : 'ren'} per room. Add rooms or choose a larger room type.`;
    throw new HttpError(400, message, { code: 'OCCUPANCY', errors: { adults: message } });
  }
  const nights = nightsBetween(input.checkIn, input.checkOut);
  return {
    room,
    price: priceStay({ ratePerNight: room.rate_per_night, nights, rooms: input.rooms, taxPercent: room.tax_percent, markup: input.markup }),
  };
}

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I look-alikes
function newReference() {
  const stamp = todayISO().slice(2).replaceAll('-', '');
  let code = '';
  for (const byte of crypto.randomBytes(6)) code += REF_ALPHABET[byte % REF_ALPHABET.length];
  return `SRD-${stamp}-${code}`;
}

/** Price preview for the booking form. Nothing is saved. */
router.post('/quote', async (req, res) => {
  const input = validate(quoteSchema, req.body);
  const { room, price } = await buildQuote(input);
  res.json({
    hotel: { id: room.hotel_id, name: room.hotel_name, location: room.location, starRating: room.star_rating, imageUrl: room.image_url, destination: room.destination_name },
    room: { id: room.id, name: room.name, bedType: room.bed_type, inclusions: room.inclusions, maxAdults: room.max_adults, maxChildren: room.max_children },
    currency: room.currency,
    price,
  });
});

router.post('/', async (req, res) => {
  const input = validate(bookingSchema, req.body);
  // The client never sends a price: it is recalculated here from the database.
  const { room, price } = await buildQuote(input);

  let saved;
  for (let attempt = 0; attempt < 5 && !saved; attempt += 1) {
    try {
      saved = await query(
        `INSERT INTO bookings
           (reference, agency_id, booked_by, hotel_id, room_type_id, check_in, check_out, nights, rooms,
            adults, children, lead_guest_name, other_guests, special_requests, rate_per_night, subtotal,
            tax_percent, tax_amount, net_total, markup_amount, selling_total, currency)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
         RETURNING id`,
        [
          newReference(), req.user.agency_id, req.user.id, room.hotel_id, room.id, input.checkIn, input.checkOut,
          price.nights, input.rooms, input.adults, input.children, input.leadGuestName, input.otherGuests,
          input.specialRequests ?? null, price.ratePerNight, price.subtotal, price.taxPercent, price.taxAmount,
          price.netTotal, price.markupAmount, price.sellingTotal, room.currency,
        ],
      );
    } catch (err) {
      if (err.code !== '23505') throw err; // retry only on a booking-reference collision
    }
  }
  if (!saved) throw new Error('Could not generate a unique booking reference.');

  const { rows } = await query(`${BOOKING_SELECT} WHERE b.id = $1`, [saved.rows[0].id]);
  res.status(201).json({ booking: mapBooking(rows[0]) });
});

// Every query below is scoped to the signed-in agent's agency, so one agent
// can never read or cancel another agent's booking - even by guessing an id.

router.get('/', async (req, res) => {
  const { rows } = await query(`${BOOKING_SELECT} WHERE b.agency_id = $1 ORDER BY b.created_at DESC, b.id DESC`, [req.user.agency_id]);
  res.json({ bookings: rows.map(mapBooking) });
});

router.get('/:id', async (req, res) => {
  const { rows } = await query(`${BOOKING_SELECT} WHERE b.id = $1 AND b.agency_id = $2`, [idParam(req.params.id), req.user.agency_id]);
  if (!rows[0]) throw new HttpError(404, 'Booking not found.');
  res.json({ booking: mapBooking(rows[0]) });
});

/** Cancelling changes the status; the record is never deleted. */
router.post('/:id/cancel', async (req, res) => {
  const id = idParam(req.params.id);
  const updated = await query(
    `UPDATE bookings SET status = 'cancelled', cancelled_at = now()
      WHERE id = $1 AND agency_id = $2 AND status = 'confirmed' AND check_in >= $3
      RETURNING id`,
    [id, req.user.agency_id, todayISO()],
  );
  if (!updated.rowCount) {
    const existing = await query('SELECT status FROM bookings WHERE id = $1 AND agency_id = $2', [id, req.user.agency_id]);
    if (!existing.rows[0]) throw new HttpError(404, 'Booking not found.');
    throw new HttpError(
      409,
      existing.rows[0].status === 'cancelled'
        ? 'This booking is already cancelled.'
        : 'This booking can no longer be cancelled because the stay has started.',
      { code: 'NOT_CANCELLABLE' },
    );
  }
  const { rows } = await query(`${BOOKING_SELECT} WHERE b.id = $1`, [id]);
  res.json({ booking: mapBooking(rows[0]) });
});

export default router;

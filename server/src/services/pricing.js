// All money maths lives here so search results, quotes and saved bookings
// can never disagree. Rates always come from the database, never the client.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date on the server as 'YYYY-MM-DD' (local time). */
export function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

/** Whole nights between two 'YYYY-MM-DD' dates (UTC maths, so no DST surprises). */
export function nightsBetween(checkIn, checkOut) {
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  return Math.round((end - start) / DAY_MS);
}

/** Round to 2 decimals, working in cents to avoid floating-point drift. */
export const money = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Can this party be accommodated in `rooms` rooms of this type? */
export function fitsOccupancy(roomType, { rooms, adults, children }) {
  return adults <= roomType.max_adults * rooms && children <= roomType.max_children * rooms;
}

/**
 * subtotal     = rate per night x nights x rooms
 * taxAmount    = subtotal x hotel tax %
 * netTotal     = subtotal + taxAmount          (what the agent owes the DMC)
 * sellingTotal = netTotal + agent markup       (what the agent charges their client)
 */
export function priceStay({ ratePerNight, nights, rooms, taxPercent, markup = 0 }) {
  const subtotal = money(ratePerNight * nights * rooms);
  const taxAmount = money((subtotal * taxPercent) / 100);
  const netTotal = money(subtotal + taxAmount);
  const markupAmount = money(markup);
  return {
    ratePerNight,
    nights,
    rooms,
    subtotal,
    taxPercent,
    taxAmount,
    netTotal,
    markupAmount,
    sellingTotal: money(netTotal + markupAmount),
  };
}

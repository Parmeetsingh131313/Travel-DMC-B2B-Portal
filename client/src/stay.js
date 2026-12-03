import { addDays, isoDate } from './validation.js';

// The stay (dates + party) travels in the URL from search -> hotel -> booking,
// so every step can be refreshed, bookmarked or opened in a new tab.

export function readStay(params) {
  const checkIn = params.get('checkIn') || isoDate(14);
  return {
    destinationId: params.get('destinationId') ?? '',
    checkIn,
    checkOut: params.get('checkOut') || addDays(checkIn, 3),
    rooms: params.get('rooms') ?? '1',
    adults: params.get('adults') ?? '2',
    children: params.get('children') ?? '0',
  };
}

export const stayQuery = (stay) =>
  new URLSearchParams({
    ...(stay.destinationId ? { destinationId: stay.destinationId } : {}),
    checkIn: stay.checkIn, checkOut: stay.checkOut, rooms: stay.rooms, adults: stay.adults, children: stay.children,
  }).toString();

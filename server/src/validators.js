import { z } from 'zod';
import { nightsBetween, todayISO } from './services/pricing.js';

export const COMPANY_TYPES = [
  'Travel Agency',
  'Tour Operator',
  'Online Travel Agency',
  'Corporate Travel',
  'MICE / Events',
  'Other',
];

export const MAX_NIGHTS = 30;

/** Treat '' / null as "not provided" for optional fields. */
const optional = (schema) =>
  z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : v), schema.optional());

const text = (label, min, max) =>
  z
    .string({ required_error: `${label} is required.` })
    .trim()
    .min(min, min === 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

const email = z
  .string({ required_error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required.')
  .max(254, 'Email is too long.')
  .email('Enter a valid email address, like name@agency.com.');

const password = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be 72 characters or fewer.')
  .regex(/[A-Za-z]/, 'Password must include a letter.')
  .regex(/\d/, 'Password must include a number.');

// Accepts "+91 98765 43210" or "022-5550-1234"; stored without spaces or dashes.
const phone = z
  .string({ required_error: 'Phone number is required.' })
  .trim()
  .min(1, 'Phone number is required.')
  .transform((v) => v.replace(/[\s\-().]/g, ''))
  .refine((v) => /^\+?[0-9]{8,15}$/.test(v), 'Enter a valid phone number with 8 to 15 digits, like +91 98765 43210.');

const companyFields = {
  companyName: text('Company name', 2, 120),
  contactPerson: text('Contact person', 2, 80).regex(/^[\p{L}][\p{L} .'-]*$/u, 'Contact person can only contain letters, spaces, dots, apostrophes and hyphens.'),
  phone,
  country: text('Country', 2, 60),
  city: text('City', 2, 60),
  companyType: z.enum(COMPANY_TYPES, {
    errorMap: () => ({ message: 'Choose a company type.' }),
  }),
  yearsInBusiness: z.coerce
    .number({ invalid_type_error: 'Years in business must be a number.' })
    .int('Years in business must be a whole number.')
    .min(0, 'Years in business cannot be negative.')
    .max(150, 'Years in business looks too high.'),
  website: optional(
    z.string().trim().max(200).url('Enter a full web address, like https://agency.com.')
      .refine((v) => /^https?:\/\//i.test(v), 'Website must start with http:// or https://.'),
  ),
  taxId: optional(
    z.string().trim().regex(/^[A-Za-z0-9-]{5,20}$/, 'GST / tax ID must be 5 to 20 letters, numbers or hyphens.'),
  ),
  iataNumber: optional(
    z.string().trim().regex(/^[A-Za-z0-9-]{4,15}$/, 'IATA / TAAI number must be 4 to 15 letters, numbers or hyphens.'),
  ),
};

export const registerSchema = z.object({ ...companyFields, email, password });
export const resubmitSchema = z.object(companyFields);

export const loginSchema = z.object({
  email,
  password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.').max(200),
});

export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'This reset link is not valid.').max(200),
  password,
});

/** Used to detect "Sunrise Travels Pvt. Ltd." vs "sunrise travels pvt ltd". */
export const companyKey = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// ---------- QC ----------

export const QC_ACTIONS = ['approve', 'reject', 'request_info', 'suspend', 'reactivate'];

export const qcActionSchema = z
  .object({
    action: z.enum(QC_ACTIONS, { errorMap: () => ({ message: 'Unknown action.' }) }),
    comment: optional(z.string().trim().max(1000, 'Keep the comment under 1000 characters.')),
  })
  .superRefine((data, ctx) => {
    const needsComment = { reject: 'A reason is required to reject an application.', request_info: 'Tell the agent what information you need.', suspend: 'A reason is required to suspend an account.' };
    if (needsComment[data.action] && (!data.comment || data.comment.length < 5)) {
      ctx.addIssue({ code: 'custom', path: ['comment'], message: needsComment[data.action] });
    }
  });

const isoDate = (label) =>
  z
    .string({ required_error: `${label} is required.` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must be a date.`)
    .refine((v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
    }, `${label} is not a real date.`);

export const applicationListSchema = z.object({
  status: optional(z.enum(['pending', 'approved', 'rejected', 'changes_requested', 'suspended'])),
  from: optional(isoDate('From date')),
  to: optional(isoDate('To date')),
  q: optional(z.string().trim().max(100)),
});

// ---------- Hotels & bookings ----------

const stayFields = {
  checkIn: isoDate('Check-in'),
  checkOut: isoDate('Check-out'),
  rooms: z.coerce.number({ invalid_type_error: 'Rooms must be a number.' }).int().min(1, 'Book at least 1 room.').max(9, 'Book up to 9 rooms at a time.'),
  adults: z.coerce.number({ invalid_type_error: 'Adults must be a number.' }).int().min(1, 'At least 1 adult is required.').max(27, 'Up to 27 adults per booking.'),
  children: z.coerce.number({ invalid_type_error: 'Children must be a number.' }).int().min(0, 'Children cannot be negative.').max(18, 'Up to 18 children per booking.').default(0),
};

function checkStay(data, ctx) {
  if (data.checkIn < todayISO()) {
    ctx.addIssue({ code: 'custom', path: ['checkIn'], message: 'Check-in cannot be in the past.' });
  }
  const nights = nightsBetween(data.checkIn, data.checkOut);
  if (nights < 1) {
    ctx.addIssue({ code: 'custom', path: ['checkOut'], message: 'Check-out must be after check-in.' });
  } else if (nights > MAX_NIGHTS) {
    ctx.addIssue({ code: 'custom', path: ['checkOut'], message: `Stays are limited to ${MAX_NIGHTS} nights.` });
  }
  if (data.adults < data.rooms) {
    ctx.addIssue({ code: 'custom', path: ['adults'], message: 'Each room needs at least one adult.' });
  }
}

const csv = (allowed) =>
  optional(
    z.string().transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean))
      .refine((list) => !allowed || list.every((item) => allowed.includes(item)), 'Unknown filter value.'),
  );

export const SORTS = ['price_asc', 'price_desc', 'rating_desc', 'rating_asc'];

export const searchSchema = z
  .object({
    destinationId: z.coerce.number({ invalid_type_error: 'Choose a destination.' }).int().positive('Choose a destination.'),
    ...stayFields,
    minPrice: optional(z.coerce.number().min(0)),
    maxPrice: optional(z.coerce.number().min(0)),
    stars: csv(['1', '2', '3', '4', '5']),
    amenities: csv(),
    sort: optional(z.enum(SORTS)),
  })
  .superRefine(checkStay);

export const staySchema = z.object(stayFields).superRefine(checkStay);

const guestName = (label) =>
  text(label, 2, 80).regex(/^[\p{L}][\p{L} .'-]*$/u, `${label} can only contain letters, spaces, dots, apostrophes and hyphens.`);

export const quoteSchema = z
  .object({
    roomTypeId: z.coerce.number().int().positive(),
    ...stayFields,
    markup: z.coerce.number({ invalid_type_error: 'Markup must be a number.' }).min(0, 'Markup cannot be negative.').max(100000, 'Markup is too high.').default(0),
  })
  .superRefine(checkStay);

export const bookingSchema = z
  .object({
    roomTypeId: z.coerce.number().int().positive(),
    ...stayFields,
    markup: z.coerce.number({ invalid_type_error: 'Markup must be a number.' }).min(0, 'Markup cannot be negative.').max(100000, 'Markup is too high.').default(0),
    leadGuestName: guestName('Lead guest name'),
    otherGuests: z.array(guestName('Guest name')).max(44).default([]),
    specialRequests: optional(z.string().trim().max(500, 'Keep special requests under 500 characters.')),
  })
  .superRefine((data, ctx) => {
    checkStay(data, ctx);
    if (data.otherGuests.length > data.adults + data.children - 1) {
      ctx.addIssue({ code: 'custom', path: ['otherGuests'], message: 'There are more guest names than travellers in this booking.' });
    }
  });

// Client-side checks give instant feedback. The server repeats every one of
// them (server/src/validators.js) because browser checks can be bypassed.

export const COMPANY_TYPES = ['Travel Agency', 'Tour Operator', 'Online Travel Agency', 'Corporate Travel', 'MICE / Events', 'Other'];
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const MAX_NIGHTS = 30;

const NAME = /^[\p{L}][\p{L} .'-]*$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(value) {
  if (!value?.trim()) return 'Email is required.';
  if (!EMAIL.test(value.trim())) return 'Enter a valid email address, like name@agency.com.';
  return null;
}

export function validatePassword(value) {
  if (!value) return 'Password is required.';
  if (value.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Password must include a letter and a number.';
  return null;
}

export function validatePersonName(value, label) {
  const v = value?.trim() ?? '';
  if (!v) return `${label} is required.`;
  if (v.length < 2) return `${label} must be at least 2 characters.`;
  if (!NAME.test(v)) return `${label} can only contain letters, spaces, dots, apostrophes and hyphens.`;
  return null;
}

export function validateCompany(values) {
  const errors = {};
  const need = (field, label, min = 2) => {
    const v = values[field]?.trim() ?? '';
    if (!v) errors[field] = `${label} is required.`;
    else if (v.length < min) errors[field] = `${label} must be at least ${min} characters.`;
  };
  need('companyName', 'Company name');
  need('country', 'Country');
  need('city', 'City');
  const person = validatePersonName(values.contactPerson, 'Contact person');
  if (person) errors.contactPerson = person;

  const digits = (values.phone ?? '').replace(/[\s\-().]/g, '');
  if (!digits) errors.phone = 'Phone number is required.';
  else if (!/^\+?[0-9]{8,15}$/.test(digits)) errors.phone = 'Enter a valid phone number with 8 to 15 digits, like +91 98765 43210.';

  if (!COMPANY_TYPES.includes(values.companyType)) errors.companyType = 'Choose a company type.';

  const years = values.yearsInBusiness;
  if (years === '' || years === undefined) errors.yearsInBusiness = 'Years in business is required.';
  else if (!/^\d{1,3}$/.test(String(years)) || Number(years) > 150) errors.yearsInBusiness = 'Enter a whole number between 0 and 150.';

  if (values.website?.trim() && !/^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(values.website.trim())) {
    errors.website = 'Enter a full web address, like https://agency.com.';
  }
  if (values.taxId?.trim() && !/^[A-Za-z0-9-]{5,20}$/.test(values.taxId.trim())) {
    errors.taxId = 'GST / tax ID must be 5 to 20 letters, numbers or hyphens.';
  }
  if (values.iataNumber?.trim() && !/^[A-Za-z0-9-]{4,15}$/.test(values.iataNumber.trim())) {
    errors.iataNumber = 'IATA / TAAI number must be 4 to 15 letters, numbers or hyphens.';
  }
  return errors;
}

export function validateFile(file, label, { required = true } = {}) {
  if (!file) return required ? `${label} is required (PDF, JPG or PNG, up to 5 MB).` : null;
  if (!ALLOWED_FILE_TYPES.includes(file.type)) return 'Only PDF, JPG or PNG files are accepted.';
  if (file.size > MAX_FILE_BYTES) return `This file is ${(file.size / 1048576).toFixed(1)} MB. The limit is 5 MB.`;
  return null;
}

// ---------- dates ----------

export function isoDate(offsetDays = 0) {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000 + offsetDays * 86400000);
  return local.toISOString().slice(0, 10);
}

export const nightsBetween = (checkIn, checkOut) =>
  Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);

export function addDays(iso, days) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

export function validateStay(stay) {
  const errors = {};
  if (!stay.destinationId) errors.destinationId = 'Choose a destination.';
  if (!stay.checkIn) errors.checkIn = 'Choose a check-in date.';
  else if (stay.checkIn < isoDate()) errors.checkIn = 'Check-in cannot be in the past.';
  if (!stay.checkOut) errors.checkOut = 'Choose a check-out date.';
  else if (stay.checkIn) {
    const nights = nightsBetween(stay.checkIn, stay.checkOut);
    if (nights < 1) errors.checkOut = 'Check-out must be after check-in.';
    else if (nights > MAX_NIGHTS) errors.checkOut = `Stays are limited to ${MAX_NIGHTS} nights.`;
  }
  const rooms = Number(stay.rooms);
  const adults = Number(stay.adults);
  const children = Number(stay.children);
  if (!Number.isInteger(rooms) || rooms < 1 || rooms > 9) errors.rooms = 'Choose 1 to 9 rooms.';
  if (!Number.isInteger(adults) || adults < 1 || adults > 27) errors.adults = 'Choose 1 to 27 adults.';
  else if (adults < rooms) errors.adults = 'Each room needs at least one adult.';
  if (!Number.isInteger(children) || children < 0 || children > 18) errors.children = 'Choose 0 to 18 children.';
  return errors;
}

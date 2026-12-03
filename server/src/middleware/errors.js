import multer from 'multer';
import { config } from '../config.js';

/** An error that is safe to show to the client. */
export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra; // e.g. { code, errors: { field: message } }
  }
}

/** Validate `data` with a zod schema; throws a 400 with per-field messages. */
export function validate(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const errors = {};
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'form';
    if (!errors[field]) errors[field] = issue.message;
  }
  throw new HttpError(400, 'Some fields need your attention.', { code: 'VALIDATION_ERROR', errors });
}

/** Parse a positive integer route parameter or respond 404. */
export function idParam(value) {
  if (!/^\d{1,9}$/.test(String(value))) throw new HttpError(404, 'Not found.');
  return Number(value);
}

export function notFoundHandler(req, res) {
  res.status(404).json({ message: 'Route not found.' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, ...err.extra });
  }
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Each document must be 5 MB or smaller.'
        : 'Upload failed. Attach one trade licence and one ID proof.';
    return res.status(400).json({
      message,
      code: 'UPLOAD_ERROR',
      errors: err.field ? { [err.field]: message } : undefined,
    });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Request body is not valid JSON.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request is too large.' });
  }
  // Unknown error: log the detail on the server, never leak it to the client.
  console.error('[error]', err);
  res.status(500).json({
    message: 'Something went wrong on our side. Please try again.',
    ...(config.isProduction ? {} : { detail: err?.message }),
  });
}

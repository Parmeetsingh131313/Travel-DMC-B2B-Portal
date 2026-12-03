// Thin fetch wrapper. The session lives in an httpOnly cookie, so there is no
// token handling here: the browser sends the cookie on same-origin requests.

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message ?? 'The server could not be reached. Check that the API is running.');
    this.status = status;
    this.code = body?.code;
    this.errors = body?.errors ?? {};
    this.body = body ?? {};
  }
}

const SESSION_CODES = new Set(['UNAUTHENTICATED', 'SESSION_EXPIRED', 'NOT_APPROVED']);

export async function api(path, { method = 'GET', body, form, silent = false } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: form ?? (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0);
  }

  const isJson = (response.headers.get('content-type') ?? '').includes('application/json');
  const data = isJson ? await response.json() : null;

  if (!response.ok) {
    const error = new ApiError(response.status, data);
    // Tell the auth provider when the server says the session is gone or blocked.
    if (!silent && SESSION_CODES.has(error.code)) {
      window.dispatchEvent(new CustomEvent('session-ended', { detail: error }));
    }
    throw error;
  }
  return data;
}

/** Fetch a protected file (uploaded document) and return a temporary object URL. */
export async function fetchFileUrl(path) {
  const response = await fetch(`/api${path}`, { credentials: 'same-origin' });
  if (!response.ok) throw new ApiError(response.status, { message: 'The document could not be loaded.' });
  const blob = await response.blob();
  return { url: URL.createObjectURL(blob), type: blob.type };
}

export const toQuery = (params) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  }
  return search.toString();
};

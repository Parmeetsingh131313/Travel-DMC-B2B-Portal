import { useId } from 'react';

export const formatMoney = (amount, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount ?? 0);

/** 'YYYY-MM-DD' -> 'Tue, 12 Jan 2027' (no timezone shifting). */
export const formatDate = (iso, options = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) =>
  iso ? new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)) : '';

export const formatDateTime = (value) =>
  value ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '';

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="spinner" role="status">
      <span className="spinner-dot" aria-hidden="true" />
      {label}
    </div>
  );
}

export function Alert({ tone = 'error', title, children, onClose }) {
  return (
    <div className={`alert alert-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <div>
        {title && <strong>{title}</strong>}
        <div>{children}</div>
      </div>
      {onClose && <button type="button" className="alert-close" onClick={onClose} aria-label="Dismiss">×</button>}
    </div>
  );
}

/** Label + control + hint + error, wired together for screen readers. */
export function Field({ label, error, hint, optional, children, className = '' }) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field ${error ? 'field-invalid' : ''} ${className}`}>
      <label htmlFor={id}>
        {label}
        {optional && <span className="field-optional"> (optional)</span>}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {hint && !error && <p className="field-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export function TextField({ label, error, hint, optional, className, ...input }) {
  return (
    <Field label={label} error={error} hint={hint} optional={optional} className={className}>
      {(a11y) => <input {...a11y} {...input} />}
    </Field>
  );
}

const STATUS_TEXT = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  changes_requested: 'Changes requested',
  suspended: 'Suspended',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
};

export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{STATUS_TEXT[status] ?? status}</span>;
}

export function Stars({ count }) {
  return (
    <span className="stars" role="img" aria-label={`${count} star hotel`}>
      {'★'.repeat(count)}
      <span className="stars-off">{'★'.repeat(5 - count)}</span>
    </span>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <div>{children}</div>
    </div>
  );
}

/** The price breakdown used on the hotel page, booking form and voucher. */
export function PriceSummary({ price, currency = 'USD', showMarkup = true }) {
  return (
    <dl className="price-summary">
      <div>
        <dt>{formatMoney(price.ratePerNight, currency)} × {plural(price.nights, 'night')} × {plural(price.rooms, 'room')}</dt>
        <dd>{formatMoney(price.subtotal, currency)}</dd>
      </div>
      <div>
        <dt>Taxes and fees ({price.taxPercent}%)</dt>
        <dd>{formatMoney(price.taxAmount, currency)}</dd>
      </div>
      <div className="price-net">
        <dt>Net payable to Saffron Route</dt>
        <dd>{formatMoney(price.netTotal, currency)}</dd>
      </div>
      {showMarkup && (
        <>
          <div>
            <dt>Your markup</dt>
            <dd>{formatMoney(price.markupAmount, currency)}</dd>
          </div>
          <div className="price-total">
            <dt>Price for your client</dt>
            <dd>{formatMoney(price.sellingTotal, currency)}</dd>
          </div>
        </>
      )}
    </dl>
  );
}

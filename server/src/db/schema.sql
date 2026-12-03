-- Saffron Route DMC - B2B portal schema (PostgreSQL)
-- Idempotent: safe to run more than once.

CREATE TABLE IF NOT EXISTS users (
  id                    SERIAL PRIMARY KEY,
  role                  TEXT NOT NULL CHECK (role IN ('agent', 'qc_admin')),
  name                  TEXT NOT NULL,
  email                 TEXT NOT NULL,
  password_hash         TEXT NOT NULL,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until          TIMESTAMPTZ,
  token_version         INTEGER NOT NULL DEFAULT 0,
  last_login_at         TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_email_lowercase CHECK (email = lower(email))
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (email);

-- One agency (application + company profile) per agent user.
CREATE TABLE IF NOT EXISTS agencies (
  id                 SERIAL PRIMARY KEY,
  user_id            INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company_name       TEXT NOT NULL,
  company_name_key   TEXT NOT NULL,            -- normalised name used for the duplicate check
  contact_person     TEXT NOT NULL,
  phone              TEXT NOT NULL,
  country            TEXT NOT NULL,
  city               TEXT NOT NULL,
  company_type       TEXT NOT NULL,
  years_in_business  INTEGER NOT NULL CHECK (years_in_business BETWEEN 0 AND 150),
  website            TEXT,
  tax_id             TEXT,
  iata_number        TEXT,
  status             TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'rejected', 'changes_requested', 'suspended')),
  status_reason      TEXT,                     -- latest reject reason / info request / suspension note
  reviewed_by        INTEGER REFERENCES users(id),
  reviewed_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS agencies_company_name_key ON agencies (company_name_key);
CREATE INDEX IF NOT EXISTS agencies_status_created_idx ON agencies (status, created_at DESC);

CREATE TABLE IF NOT EXISTS agency_documents (
  id            SERIAL PRIMARY KEY,
  agency_id     INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  doc_type      TEXT NOT NULL CHECK (doc_type IN ('trade_licence', 'id_proof')),
  original_name TEXT NOT NULL,
  stored_name   TEXT NOT NULL UNIQUE,          -- random file name on disk, never user supplied
  mime_type     TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes    INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  is_current    BOOLEAN NOT NULL DEFAULT TRUE, -- older versions are kept when an agent re-uploads
  uploaded_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agency_documents_agency_idx ON agency_documents (agency_id);

-- Append-only audit trail: who did what to which application, and when.
CREATE TABLE IF NOT EXISTS audit_log (
  id          SERIAL PRIMARY KEY,
  agency_id   INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  actor_id    INTEGER NOT NULL REFERENCES users(id),
  action      TEXT NOT NULL CHECK (action IN
              ('submitted', 'resubmitted', 'approved', 'rejected', 'info_requested', 'suspended', 'reactivated')),
  from_status TEXT,
  to_status   TEXT NOT NULL,
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_log_agency_idx ON audit_log (agency_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS password_resets (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,             -- SHA-256 of the emailed token
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS destinations (
  id      SERIAL PRIMARY KEY,
  name    TEXT NOT NULL UNIQUE,
  country TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hotels (
  id             SERIAL PRIMARY KEY,
  destination_id INTEGER NOT NULL REFERENCES destinations(id),
  name           TEXT NOT NULL,
  slug           TEXT NOT NULL UNIQUE,
  star_rating    SMALLINT NOT NULL CHECK (star_rating BETWEEN 1 AND 5),
  location       TEXT NOT NULL,
  description    TEXT NOT NULL,
  image_url      TEXT NOT NULL,
  amenities      TEXT[] NOT NULL DEFAULT '{}',
  tax_percent    NUMERIC(5,2) NOT NULL CHECK (tax_percent >= 0),
  currency       CHAR(3) NOT NULL DEFAULT 'USD'
);
CREATE INDEX IF NOT EXISTS hotels_destination_idx ON hotels (destination_id);

CREATE TABLE IF NOT EXISTS room_types (
  id             SERIAL PRIMARY KEY,
  hotel_id       INTEGER NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  bed_type       TEXT NOT NULL,
  max_adults     SMALLINT NOT NULL CHECK (max_adults >= 1),
  max_children   SMALLINT NOT NULL DEFAULT 0 CHECK (max_children >= 0),
  rate_per_night NUMERIC(10,2) NOT NULL CHECK (rate_per_night > 0),  -- net B2B rate, per room
  inclusions     TEXT[] NOT NULL DEFAULT '{}',
  UNIQUE (hotel_id, name)
);

-- Prices are snapshotted on the booking so later rate changes never alter history.
CREATE TABLE IF NOT EXISTS bookings (
  id               SERIAL PRIMARY KEY,
  reference        TEXT NOT NULL UNIQUE,
  agency_id        INTEGER NOT NULL REFERENCES agencies(id),
  booked_by        INTEGER NOT NULL REFERENCES users(id),
  hotel_id         INTEGER NOT NULL REFERENCES hotels(id),
  room_type_id     INTEGER NOT NULL REFERENCES room_types(id),
  check_in         DATE NOT NULL,
  check_out        DATE NOT NULL,
  nights           INTEGER NOT NULL CHECK (nights >= 1),
  rooms            SMALLINT NOT NULL CHECK (rooms >= 1),
  adults           SMALLINT NOT NULL CHECK (adults >= 1),
  children         SMALLINT NOT NULL DEFAULT 0 CHECK (children >= 0),
  lead_guest_name  TEXT NOT NULL,
  other_guests     TEXT[] NOT NULL DEFAULT '{}',
  special_requests TEXT,
  rate_per_night   NUMERIC(10,2) NOT NULL,
  subtotal         NUMERIC(12,2) NOT NULL,     -- nights x rooms x rate
  tax_percent      NUMERIC(5,2) NOT NULL,
  tax_amount       NUMERIC(12,2) NOT NULL,
  net_total        NUMERIC(12,2) NOT NULL,     -- payable to the DMC
  markup_amount    NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (markup_amount >= 0),
  selling_total    NUMERIC(12,2) NOT NULL,     -- net_total + agent markup
  currency         CHAR(3) NOT NULL DEFAULT 'USD',
  status           TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  cancelled_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT bookings_dates_valid CHECK (check_out > check_in AND nights = check_out - check_in)
);
CREATE INDEX IF NOT EXISTS bookings_agency_idx ON bookings (agency_id, created_at DESC);

# Saffron Route DMC: B2B agent portal

A working prototype of a Destination Management Company portal for travel agents.

1. **Agent registration and QC**: an agency applies with its documents, DMC staff approve, reject or ask for changes, and every action is logged.
2. **Agent login**: hashed passwords, expiring sessions, lock-out, password reset and role-based access.
3. **Hotel booking**: approved agents search hotels, see net rates, place booking requests and manage their own bookings.

Everything is synthetic. Saffron Route DMC, the agencies, people, hotels and rates are invented, and the `.test` email domains never resolve.

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19 + Vite + React Router | Component model suits the three modules; fast dev server; plain CSS, no UI kit |
| Backend | Node.js + Express 5 | One language across the stack; small, readable REST API |
| Database | PostgreSQL | Strong constraints (CHECK, FK, UNIQUE), arrays for amenities, transactions for QC actions |
| Auth | JWT in an httpOnly, SameSite=Strict cookie + bcrypt | Token is not readable by JavaScript; no token handling in the frontend |
| Validation | zod (server) + mirrored rules (client) | Every rule is enforced on the server; the client only gives faster feedback |

## Run it locally

You need **Node.js 20 or newer** and **PostgreSQL 13 or newer** running on your machine.

```bash
# 1. Install dependencies (root, server and client)
npm run install:all

# 2. Create your environment file
#    Windows:      copy server\.env.example server\.env
#    macOS/Linux:  cp server/.env.example server/.env
#    Then open server/.env and set DB_PASSWORD (your PostgreSQL password) and JWT_SECRET.

# 3. Create the database, tables and seed data
npm run db:setup

# 4. Start the API (port 4000) and the web app (port 5173)
npm run dev
```

Open **http://localhost:5173**.

`npm run db:setup` creates the `dmc_portal` database for you if it does not exist, so you do not need `psql` or pgAdmin. Run `npm run db:reset` at any time to wipe the data and start the demo again.

To generate a `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

If you prefer two terminals instead of `npm run dev`: run `npm run dev` inside `server/` and again inside `client/`.

### Seeded accounts

Passwords come from `SEED_ADMIN_PASSWORD` and `SEED_AGENT_PASSWORD` in `server/.env`. The defaults are below.

| Role | Email | Password | What it shows |
|---|---|---|---|
| QC admin | `qc@saffronroute.test` | `Admin@12345` | QC desk at `/admin/login` |
| QC admin | `qc2@saffronroute.test` | `Admin@12345` | Second reviewer, for the audit trail |
| Agent, approved | `agent@coralcompass.test` | `Agent@12345` | Full booking portal, one sample booking |
| Agent, approved | `agent@bluelantern.test` | `Agent@12345` | Second agent, to show bookings are private |
| Agent, pending | `pending@harbourline.test` | `Agent@12345` | Login blocked; ready for a QC decision |
| Agent, changes requested | `changes@paperkite.test` | `Agent@12345` | Status page with an edit-and-resubmit form |
| Agent, rejected | `rejected@northfield.test` | `Agent@12345` | Login blocked; status page shows the reason |
| Agent, suspended | `suspended@sandpiper.test` | `Agent@12345` | Login blocked with a suspension message |

Catalogue: 4 destinations (Dubai, Bali, Bangkok, Singapore), 12 hotels, 35 room types.

### Mock emails

No mail is sent. Status-change and password-reset "emails" are printed in the API terminal. Status changes also appear on screen on the agent's status page and dashboard, and in development the forgot-password page shows the reset link so the flow can be demonstrated.

## Tests

```bash
npm test
```

18 end-to-end API tests run against a separate `dmc_portal_test` database that is rebuilt on each run. They cover the acceptance criteria directly: unapproved agents cannot log in or reach rates, rejection reasons are shown, every QC action is audited, lock-out after 5 failures, prices are calculated from database rates and client-sent prices are ignored, agents cannot read or cancel each other's bookings, and cancelling keeps the record.

## Suggested demo script (3 to 5 minutes)

1. Open `/register`. Submit it empty to show client validation, then register a new agency with two documents.
2. You land on the status page: **Pending**. Try `/hotels` in the address bar: you are sent to sign-in. Try signing in: blocked with a clear message.
3. Open `/admin/login` in a private window as `qc@saffronroute.test`. Filter by status, open the new application, preview the documents.
4. Try **Reject** without a reason (blocked), then **Request more info** with a comment. Show the audit trail.
5. Back as the agent: the status page shows the request. Edit and resubmit. As QC, **Approve**.
6. Sign in as the agent. Dashboard, then **Find hotels**: pick a destination, use filters and sorting, open a hotel.
7. Book a room: add guests and a markup, watch the price summary, confirm. Show the voucher and its reference.
8. **My bookings**: cancel the booking and show it stays in the list as Cancelled.
9. Sign in as `agent@bluelantern.test` and show the other agent's bookings are not there. Open `/bookings/<id of the first agent's booking>`: not found.

## How the requirements are met

### Module 1: registration and QC

| Requirement | Where |
|---|---|
| Registration form, optional fields | `client/src/pages/Register.jsx`, `components/CompanyFields.jsx` |
| Upload PDF/JPG/PNG, max 5 MB | `server/src/middleware/upload.js`: checks extension, MIME type, size and the file's real signature bytes |
| Client and server validation | `client/src/validation.js` and `server/src/validators.js` |
| Duplicate email or company | `routes/auth.js` plus unique indexes; company names are compared ignoring case, spaces and punctuation |
| Status page | `/application` (`pages/ApplicationStatus.jsx`) |
| Notification on status change | `services/applications.js` `notify()`: on-screen message and console mock email |
| Separate admin login | `/admin/login`, `POST /api/auth/admin/login` |
| Dashboard with status and date filters | `pages/AdminDashboard.jsx`, `GET /api/admin/applications` |
| Detail view, document preview and download | `pages/AdminApplication.jsx`, `GET /api/admin/documents/:id` |
| Approve, Reject (reason), Request info (comment) | `POST /api/admin/applications/:id/actions`; allowed transitions are a small state machine in `routes/admin.js` |
| Audit trail | `audit_log` table, written in the same transaction as the status change; view at `/admin/audit` |

### Module 2: login

| Requirement | Where |
|---|---|
| Approved agents only | `routes/auth.js` login, and `requireApprovedAgent` on every rates and bookings route |
| Hashed passwords | bcrypt, cost 12 (`services/authService.js`) |
| Session with logout and expiry | JWT cookie, 60 minutes by default (`SESSION_MINUTES`); the UI signs out at expiry |
| Forgot / reset password | Single-use, 30-minute token stored only as a SHA-256 hash; resetting signs out all sessions |
| Blocked states with clear messages | `BLOCKED_LOGIN` in `services/authService.js` |
| Lock after 5 failed attempts | `verifyCredentials()`: 15-minute lock (`MAX_LOGIN_ATTEMPTS`, `LOCK_MINUTES`) |
| Protected routes | `RequireAgent` and `RequireAdmin` in `client/src/auth.jsx`, backed by server middleware |
| Dashboard | `pages/AgentDashboard.jsx` |
| Bonus: role-based access | `requireAdmin`, `requireAgent`, `requireApprovedAgent` in `middleware/auth.js` |

### Module 3: hotel booking

| Requirement | Where |
|---|---|
| Search inputs and date validation | `pages/HotelSearch.jsx`, `searchSchema` in `validators.js` |
| Hotel cards, filters, sorting | `GET /api/hotels/search` |
| Room types with rate, occupancy, inclusions | `pages/HotelDetail.jsx`, `GET /api/hotels/:id` |
| Booking form | `pages/BookingForm.jsx` |
| Price summary | `services/pricing.js`: `subtotal = rate x nights x rooms`, `tax = subtotal x hotel tax %`, `net = subtotal + tax`, `selling = net + markup` |
| Confirmation with unique reference | `SRD-YYMMDD-XXXXXX`, unique index, voucher at `/bookings/:id` |
| My bookings, view, cancel | `pages/MyBookings.jsx`; cancel sets `status = 'cancelled'` and `cancelled_at`, never deletes |
| Own bookings only | Every bookings query filters by the signed-in agent's `agency_id` |

## Security notes

- Both servers bind to `127.0.0.1` only (`server/src/index.js`, `client/vite.config.js`).
- Secrets live in `server/.env`, which is git-ignored. `server/.env.example` holds placeholders only. The server refuses to start without a `JWT_SECRET` of at least 32 characters.
- All SQL is parameterised. All input is validated on the server with zod.
- The session cookie is `httpOnly` and `SameSite=Strict`; CORS allows only the frontend origin. `helmet` sets security headers and auth routes are rate limited.
- The user, role and agency status are re-read from the database on every request, so a suspension or password reset takes effect immediately.
- Uploaded files get random names, are stored outside any web root, and are served only through authenticated routes.
- Prices are never accepted from the browser. The booking endpoint recalculates from database rates.

## Project structure

```
dmc-portal/
  server/
    src/
      index.js, app.js, config.js, db.js
      db/           schema.sql, setup.js (create + seed), seedData.js
      middleware/   auth.js, upload.js, errors.js
      routes/       auth, application, admin, hotels, bookings, images
      services/     authService, applications (audit + notify), pricing
      validators.js
    tests/api.test.js
    .env.example
  client/
    src/
      App.jsx (routes), auth.jsx (session + guards), api.js, validation.js, stay.js
      components/   Layout, ui, CompanyFields
      pages/        Landing, Register, ApplicationStatus, Login, PasswordReset,
                    AdminDashboard, AdminApplication, AdminAudit,
                    AgentDashboard, HotelSearch, HotelDetail, BookingForm,
                    MyBookings, BookingDetail
      styles.css
  docs/
    ER-diagram.md, er-diagram.png
    ASSUMPTIONS.md
```

## Other documents

- [ER diagram](docs/ER-diagram.md)
- [Assumptions and improvements](docs/ASSUMPTIONS.md)

## Troubleshooting

| Message | Fix |
|---|---|
| `Missing environment variable ...` | Create `server/.env` from `server/.env.example` |
| `PostgreSQL rejected the password` | Set `DB_USER` and `DB_PASSWORD` in `server/.env` to your local PostgreSQL login |
| `PostgreSQL is not reachable` | Start the PostgreSQL service; check `DB_HOST` and `DB_PORT` |
| `Port 5173 is already in use` | Stop the other Vite process; the port is fixed so the cookie origin stays the same |
| The page says the server could not be reached | The API is not running; start it with `npm run dev` |

## Putting it in Git

```bash
git init
git add .
git commit -m "Travel DMC B2B portal"
```

`.gitignore` already excludes `node_modules`, `.env` and uploaded documents.

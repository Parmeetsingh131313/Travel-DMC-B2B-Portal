// End-to-end API tests for the assignment's acceptance criteria.
// Runs against a separate database (<DB_NAME>_test) that is rebuilt on every run.
//   npm test

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';

process.env.NODE_ENV = 'test';
await import('dotenv/config');
process.env.DB_NAME = `${process.env.DB_NAME ?? 'dmc_portal'}_test`;
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dmc-uploads-'));

const { setupDatabase } = await import('../src/db/setup.js');
const { createApp } = await import('../src/app.js');
const { pool } = await import('../src/db.js');
const { config } = await import('../src/config.js');

let server;
let base;

before(async () => {
  await setupDatabase({ reset: true, quiet: true });
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server.close();
  await pool.end();
});

/** A tiny browser stand-in that remembers the session cookie. */
function client() {
  let cookie = '';
  return async function call(method, path, body) {
    const isForm = body instanceof FormData;
    const res = await fetch(base + path, {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
    const setCookie = res.headers.getSetCookie?.()[0];
    if (setCookie) cookie = setCookie.split(';')[0];
    const type = res.headers.get('content-type') ?? '';
    return { status: res.status, body: type.includes('json') ? await res.json() : await res.arrayBuffer(), headers: res.headers };
  };
}

const AGENT_PW = config.seed.agentPassword;
const ADMIN_PW = config.seed.adminPassword;
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const PDF = new Blob(['%PDF-1.4\n% synthetic test document\n%%EOF\n'], { type: 'application/pdf' });

function registrationForm(overrides = {}) {
  const form = new FormData();
  const fields = {
    companyName: 'Test Tide Travel', contactPerson: 'Jo Example', email: 'jo@testtide.test', phone: '+44 7700 900200',
    country: 'India', city: 'Pune', companyType: 'Travel Agency', yearsInBusiness: '4', password: 'Secret123',
    ...overrides,
  };
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  form.set('tradeLicence', PDF, 'licence.pdf');
  form.set('idProof', PDF, 'id.pdf');
  return form;
}

async function signedIn(email, password = AGENT_PW, path = '/auth/login') {
  const call = client();
  const res = await call('POST', path, { email, password });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return call;
}

describe('Module 1 - registration and QC', () => {
  test('rejects invalid input on the server with per-field messages', async () => {
    const res = await client()('POST', '/auth/register', registrationForm({ email: 'not-an-email', phone: '12ab', companyName: '' }));
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.email && res.body.errors.phone && res.body.errors.companyName);
  });

  test('rejects wrong file types, fake files and missing documents', async () => {
    const exe = registrationForm();
    exe.set('tradeLicence', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'virus.exe');
    assert.equal((await client()('POST', '/auth/register', exe)).status, 400);

    const fake = registrationForm();
    fake.set('idProof', new Blob(['this is not a pdf'], { type: 'application/pdf' }), 'fake.pdf');
    const fakeRes = await client()('POST', '/auth/register', fake);
    assert.equal(fakeRes.status, 400);
    assert.ok(fakeRes.body.errors.idProof);

    const missing = registrationForm();
    missing.delete('idProof');
    assert.equal((await client()('POST', '/auth/register', missing)).status, 400);
  });

  test('rejects files over 5 MB', async () => {
    const big = registrationForm();
    big.set('tradeLicence', new Blob(['%PDF-1.4\n', new Uint8Array(5 * 1024 * 1024 + 10)], { type: 'application/pdf' }), 'big.pdf');
    const res = await client()('POST', '/auth/register', big);
    assert.equal(res.status, 400);
    assert.match(res.body.message, /5 MB/);
  });

  test('blocks duplicate email and duplicate company name', async () => {
    const dupEmail = await client()('POST', '/auth/register', registrationForm({ email: 'agent@coralcompass.test' }));
    assert.equal(dupEmail.status, 409);
    assert.ok(dupEmail.body.errors.email);
    const dupCompany = await client()('POST', '/auth/register', registrationForm({ companyName: 'CORAL  compass travels.' }));
    assert.equal(dupCompany.status, 409);
    assert.ok(dupCompany.body.errors.companyName);
  });

  test('full flow: register -> pending -> request info -> resubmit -> approve -> login', async () => {
    const applicant = client();
    const reg = await applicant('POST', '/auth/register', registrationForm());
    assert.equal(reg.status, 201, JSON.stringify(reg.body));

    // Status page works, but the applicant cannot sign in or see rates.
    const status = await applicant('GET', '/application');
    assert.equal(status.body.application.status, 'pending');
    assert.equal((await applicant('GET', '/hotels/destinations')).status, 403);
    assert.equal((await applicant('GET', '/bookings')).status, 403);
    const blocked = await client()('POST', '/auth/login', { email: 'jo@testtide.test', password: 'Secret123' });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'ACCOUNT_PENDING');

    const admin = await signedIn('qc@saffronroute.test', ADMIN_PW, '/auth/admin/login');
    const list = await admin('GET', '/admin/applications?status=pending');
    const row = list.body.applications.find((a) => a.email === 'jo@testtide.test');
    assert.ok(row);

    // Reason / comment is mandatory.
    assert.equal((await admin('POST', `/admin/applications/${row.id}/actions`, { action: 'reject' })).status, 400);
    assert.equal((await admin('POST', `/admin/applications/${row.id}/actions`, { action: 'request_info', comment: '' })).status, 400);

    const info = await admin('POST', `/admin/applications/${row.id}/actions`, { action: 'request_info', comment: 'Please add your GST number.' });
    assert.equal(info.body.application.status, 'changes_requested');

    const edit = registrationForm({ taxId: 'GST-12345' });
    edit.delete('email'); edit.delete('password'); edit.delete('tradeLicence'); edit.delete('idProof');
    assert.equal((await applicant('PUT', '/application', edit)).status, 200);
    assert.equal((await applicant('GET', '/application')).body.application.status, 'pending');

    // Admin can open the uploaded document.
    const detail = await admin('GET', `/admin/applications/${row.id}`);
    const doc = await admin('GET', `/admin/documents/${detail.body.application.documents[0].id}`);
    assert.equal(doc.status, 200);
    assert.equal(doc.headers.get('content-type'), 'application/pdf');

    const approved = await admin('POST', `/admin/applications/${row.id}/actions`, { action: 'approve' });
    assert.equal(approved.body.application.status, 'approved');

    // Every action is in the audit trail with the actor.
    const actions = approved.body.application.history.map((h) => h.action);
    assert.deepEqual(actions, ['submitted', 'info_requested', 'resubmitted', 'approved']);
    assert.equal(approved.body.application.history[3].actor.email, 'qc@saffronroute.test');

    const agent = await signedIn('jo@testtide.test', 'Secret123');
    assert.equal((await agent('GET', '/hotels/destinations')).status, 200);
    const notes = (await agent('GET', '/application')).body.notifications.map((n) => n.title);
    assert.ok(notes.includes('Your agency is approved'));
  });

  test('a rejected agent sees the reason and cannot sign in', async () => {
    const login = await client()('POST', '/auth/login', { email: 'rejected@northfield.test', password: AGENT_PW });
    assert.equal(login.status, 403);
    assert.equal(login.body.code, 'ACCOUNT_REJECTED');
    const applicant = client();
    await applicant('POST', '/application/access', { email: 'rejected@northfield.test', password: AGENT_PW });
    const status = await applicant('GET', '/application');
    assert.equal(status.body.application.status, 'rejected');
    assert.match(status.body.application.statusReason, /expired/);
  });

  test('role separation: agents cannot use QC endpoints and QC cannot book', async () => {
    const agent = await signedIn('agent@coralcompass.test');
    assert.equal((await agent('GET', '/admin/applications')).status, 403);
    assert.equal((await agent('POST', '/admin/applications/1/actions', { action: 'approve' })).status, 403);
    const admin = await signedIn('qc@saffronroute.test', ADMIN_PW, '/auth/admin/login');
    assert.equal((await admin('GET', '/bookings')).status, 403);
    // An agent's password does not work on the staff sign-in, and vice versa.
    assert.equal((await client()('POST', '/auth/admin/login', { email: 'agent@coralcompass.test', password: AGENT_PW })).status, 401);
    assert.equal((await client()('POST', '/auth/login', { email: 'qc2@saffronroute.test', password: ADMIN_PW })).status, 401);
  });

  test('suspending an agent cuts off an active session immediately', async () => {
    const agent = await signedIn('agent@bluelantern.test');
    const admin = await signedIn('qc@saffronroute.test', ADMIN_PW, '/auth/admin/login');
    const id = (await admin('GET', '/admin/applications?q=Blue Lantern')).body.applications[0].id;
    await admin('POST', `/admin/applications/${id}/actions`, { action: 'suspend', comment: 'Test suspension.' });
    assert.equal((await agent('GET', '/bookings')).status, 403);
    await admin('POST', `/admin/applications/${id}/actions`, { action: 'reactivate' });
    assert.equal((await agent('GET', '/bookings')).status, 200);
  });
});

describe('Module 2 - login', () => {
  test('passwords are stored as bcrypt hashes', async () => {
    const { rows } = await pool.query('SELECT password_hash FROM users');
    for (const row of rows) assert.match(row.password_hash, /^\$2[aby]\$12\$/);
  });

  test('unauthenticated requests are refused; logout ends the session', async () => {
    assert.equal((await client()('GET', '/auth/me')).status, 401);
    assert.equal((await client()('GET', '/hotels/destinations')).status, 401);
    const agent = await signedIn('agent@coralcompass.test');
    const me = await agent('GET', '/auth/me');
    assert.equal(me.body.user.company, 'Coral Compass Travels');
    assert.ok(new Date(me.body.expiresAt) > new Date());
    await agent('POST', '/auth/logout');
    assert.equal((await agent('GET', '/auth/me')).status, 401);
  });

  test('clear messages for pending, changes requested and suspended accounts', async () => {
    const cases = { 'pending@harbourline.test': 'ACCOUNT_PENDING', 'changes@paperkite.test': 'ACCOUNT_CHANGES_REQUESTED', 'suspended@sandpiper.test': 'ACCOUNT_SUSPENDED' };
    for (const [email, code] of Object.entries(cases)) {
      const res = await client()('POST', '/auth/login', { email, password: AGENT_PW });
      assert.equal(res.status, 403);
      assert.equal(res.body.code, code);
      assert.ok(res.body.message.length > 20);
    }
  });

  test('locks the account after 5 failed attempts, even for the right password', async () => {
    const email = 'pending@harbourline.test';
    for (let i = 0; i < 4; i += 1) {
      assert.equal((await client()('POST', '/auth/login', { email, password: 'wrong-password' })).status, 401);
    }
    assert.equal((await client()('POST', '/auth/login', { email, password: 'wrong-password' })).status, 423);
    const locked = await client()('POST', '/auth/login', { email, password: AGENT_PW });
    assert.equal(locked.status, 423);
    assert.equal(locked.body.code, 'ACCOUNT_LOCKED');
  });

  test('forgot / reset password: single-use token, old sessions are signed out', async () => {
    const email = 'agent@coralcompass.test';
    const oldSession = await signedIn(email);
    const unknown = await client()('POST', '/auth/forgot-password', { email: 'nobody@nowhere.test' });
    assert.equal(unknown.status, 200);
    assert.equal(unknown.body.devResetLink, undefined);

    const forgot = await client()('POST', '/auth/forgot-password', { email });
    const token = new URL(forgot.body.devResetLink).searchParams.get('token');
    assert.equal((await client()('POST', '/auth/reset-password', { token, password: 'short' })).status, 400);
    assert.equal((await client()('POST', '/auth/reset-password', { token, password: 'NewSecret456' })).status, 200);
    assert.equal((await client()('POST', '/auth/reset-password', { token, password: 'Another789x' })).status, 400);

    assert.equal((await oldSession('GET', '/auth/me')).status, 401);
    assert.equal((await client()('POST', '/auth/login', { email, password: AGENT_PW })).status, 401);
    await signedIn(email, 'NewSecret456');
    // restore for the remaining tests
    const again = await client()('POST', '/auth/forgot-password', { email });
    await client()('POST', '/auth/reset-password', { token: new URL(again.body.devResetLink).searchParams.get('token'), password: AGENT_PW });
  });
});

describe('Module 3 - hotel booking', () => {
  const stay = (extra = '') => `checkIn=${day(10)}&checkOut=${day(13)}&rooms=1&adults=2&children=0${extra}`;

  test('search validates dates', async () => {
    const agent = await signedIn('agent@coralcompass.test');
    const past = await agent('GET', `/hotels/search?destinationId=1&checkIn=${day(-2)}&checkOut=${day(2)}&rooms=1&adults=2`);
    assert.equal(past.status, 400);
    assert.ok(past.body.errors.checkIn);
    const reversed = await agent('GET', `/hotels/search?destinationId=1&checkIn=${day(5)}&checkOut=${day(5)}&rooms=1&adults=2`);
    assert.equal(reversed.status, 400);
    assert.ok(reversed.body.errors.checkOut);
  });

  test('search prices the stay from database rates; filters and sorting work', async () => {
    const agent = await signedIn('agent@coralcompass.test');
    const dests = (await agent('GET', '/hotels/destinations')).body.destinations;
    assert.ok(dests.length >= 3);
    const dubai = dests.find((d) => d.name === 'Dubai').id;

    const res = await agent('GET', `/hotels/search?destinationId=${dubai}&${stay()}`);
    assert.equal(res.body.nights, 3);
    assert.equal(res.body.hotels.length, 3);
    const creek = res.body.hotels.find((h) => h.name === 'Al Noor Creekside Hotel');
    assert.equal(creek.stayRate, 68 * 3);
    const prices = res.body.hotels.map((h) => h.stayRate);
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));

    const fiveStar = await agent('GET', `/hotels/search?destinationId=${dubai}&${stay('&stars=5&amenities=Spa,Beach access')}`);
    assert.deepEqual(fiveStar.body.hotels.map((h) => h.name), ['The Saffron Pearl Palm']);
    const cheap = await agent('GET', `/hotels/search?destinationId=${dubai}&${stay('&maxPrice=400&sort=rating_desc')}`);
    assert.deepEqual(cheap.body.hotels.map((h) => h.starRating), [4, 3]);

    // Two rooms doubles the price; a family of 2+2 needs a room type that fits.
    const two = await agent('GET', `/hotels/search?destinationId=${dubai}&checkIn=${day(10)}&checkOut=${day(13)}&rooms=2&adults=2&children=0`);
    assert.equal(two.body.hotels.find((h) => h.name === 'Al Noor Creekside Hotel').stayRate, 68 * 3 * 2);
    const family = await agent('GET', `/hotels/search?destinationId=${dubai}&checkIn=${day(10)}&checkOut=${day(13)}&rooms=1&adults=2&children=2`);
    assert.equal(family.body.hotels.find((h) => h.name === 'Al Noor Creekside Hotel').fromRoom, 'Family Room');
  });

  test('booking: server calculates the price, ignores client prices, gives a unique reference', async () => {
    const agent = await signedIn('agent@coralcompass.test');
    const dubai = (await agent('GET', '/hotels/destinations')).body.destinations.find((d) => d.name === 'Dubai').id;
    const hotel = (await agent('GET', `/hotels/search?destinationId=${dubai}&${stay()}`)).body.hotels.find((h) => h.name === 'Marina Dune Residences');
    const detail = await agent('GET', `/hotels/${hotel.id}?${stay()}`);
    const studio = detail.body.roomTypes.find((r) => r.name === 'Studio');
    assert.equal(detail.body.roomTypes.length, 3);

    const payload = {
      roomTypeId: studio.id, checkIn: day(10), checkOut: day(13), rooms: 2, adults: 3, children: 1,
      leadGuestName: 'Meera Iyer', otherGuests: ['Arun Iyer'], specialRequests: 'High floor', markup: 45.5,
      price: { netTotal: 1 }, subtotal: 1, ratePerNight: 1, // tampering attempt, must be ignored
    };
    const res = await agent('POST', '/bookings', payload);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { booking } = res.body;
    // 132 x 3 nights x 2 rooms = 792; tax 10% = 79.20; net 871.20; + markup 45.50 = 916.70
    assert.deepEqual(
      [booking.price.subtotal, booking.price.taxAmount, booking.price.netTotal, booking.price.sellingTotal],
      [792, 79.2, 871.2, 916.7],
    );
    assert.match(booking.reference, /^SRD-\d{6}-[A-Z2-9]{6}$/);
    assert.equal(booking.status, 'confirmed');

    const second = await agent('POST', '/bookings', payload);
    assert.notEqual(second.body.booking.reference, booking.reference);

    // Too many people for the room type is refused.
    const over = await agent('POST', '/bookings', { ...payload, rooms: 1, adults: 4 });
    assert.equal(over.status, 400);
    assert.equal(over.body.code, 'OCCUPANCY');
    assert.equal((await agent('POST', '/bookings', { ...payload, leadGuestName: '' })).status, 400);
  });

  test('two agents cannot see or cancel each other\'s bookings', async () => {
    const coral = await signedIn('agent@coralcompass.test');
    const blue = await signedIn('agent@bluelantern.test');
    const coralBookings = (await coral('GET', '/bookings')).body.bookings;
    const blueBookings = (await blue('GET', '/bookings')).body.bookings;
    assert.ok(coralBookings.length >= 1 && blueBookings.length >= 1);
    const coralIds = new Set(coralBookings.map((b) => b.id));
    assert.ok(blueBookings.every((b) => !coralIds.has(b.id)));

    const target = coralBookings[0].id;
    assert.equal((await blue('GET', `/bookings/${target}`)).status, 404);
    assert.equal((await blue('POST', `/bookings/${target}/cancel`)).status, 404);
    assert.equal((await coral('GET', `/bookings/${target}`)).status, 200);
  });

  test('cancelling updates the status and keeps the record', async () => {
    const agent = await signedIn('agent@coralcompass.test');
    const before = (await agent('GET', '/bookings')).body.bookings;
    const target = before.find((b) => b.status === 'confirmed');
    const res = await agent('POST', `/bookings/${target.id}/cancel`);
    assert.equal(res.body.booking.status, 'cancelled');
    assert.ok(res.body.booking.cancelledAt);
    assert.equal((await agent('POST', `/bookings/${target.id}/cancel`)).status, 409);

    const afterList = (await agent('GET', '/bookings')).body.bookings;
    assert.equal(afterList.length, before.length);
    const { rows } = await pool.query('SELECT status FROM bookings WHERE id = $1', [target.id]);
    assert.equal(rows[0].status, 'cancelled');
  });
});

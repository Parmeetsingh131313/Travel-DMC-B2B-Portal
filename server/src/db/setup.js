// Creates the database (if needed), applies schema.sql and loads synthetic seed data.
//   npm run db:setup   -> safe to re-run, seeds only an empty database
//   npm run db:reset   -> drops every table first, then rebuilds and reseeds

import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';
import { config } from '../config.js';
import { nightsBetween, priceStay } from '../services/pricing.js';
import { companyKey } from '../validators.js';
import { ADMINS, AGENCIES, DESTINATIONS } from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TABLES = ['bookings', 'room_types', 'hotels', 'destinations', 'password_resets', 'notifications', 'audit_log', 'agency_documents', 'agencies', 'users'];

const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** A tiny but valid one-page PDF, used as a placeholder business document. */
function placeholderPdf(lines) {
  const text = lines.map((line, i) => `BT /F1 ${i === 0 ? 18 : 12} Tf 60 ${740 - i * 26} Td (${line.replace(/[()\\]/g, '')}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

async function ensureDatabase(log) {
  const admin = new pg.Client({ ...config.db, database: 'postgres' });
  await admin.connect();
  try {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [config.db.database]);
    if (!exists.rowCount) {
      // Identifier comes from our own .env, and is quoted.
      await admin.query(`CREATE DATABASE "${config.db.database.replaceAll('"', '""')}"`);
      log(`Created database "${config.db.database}".`);
    }
  } finally {
    await admin.end();
  }
}

async function seed(db, log) {
  const adminHash = await bcrypt.hash(config.seed.adminPassword, 12);
  const agentHash = await bcrypt.hash(config.seed.agentPassword, 12);
  await fs.mkdir(config.uploads.dir, { recursive: true });

  // --- QC staff ---
  const adminIds = [];
  for (const admin of ADMINS) {
    const { rows } = await db.query(
      `INSERT INTO users (role, name, email, password_hash) VALUES ('qc_admin', $1, $2, $3) RETURNING id`,
      [admin.name, admin.email, adminHash],
    );
    adminIds.push(rows[0].id);
  }

  // --- Agencies in every status, each with documents and an audit history ---
  const agencyIds = {};
  for (const [index, a] of AGENCIES.entries()) {
    const daysAgo = 12 - index * 2;
    const user = (await db.query(
      `INSERT INTO users (role, name, email, password_hash, created_at)
       VALUES ('agent', $1, $2, $3, now() - make_interval(days => $4)) RETURNING id`,
      [a.contactPerson, a.email, agentHash, daysAgo],
    )).rows[0];

    const reviewed = a.status !== 'pending';
    const agency = (await db.query(
      `INSERT INTO agencies
         (user_id, company_name, company_name_key, contact_person, phone, country, city, company_type,
          years_in_business, website, tax_id, iata_number, status, status_reason, reviewed_by, reviewed_at,
          created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,
               CASE WHEN $15::int IS NULL THEN NULL ELSE now() - make_interval(days => $16 - 1) END,
               now() - make_interval(days => $16), now() - make_interval(days => $16 - 1))
       RETURNING id`,
      [
        user.id, a.companyName, companyKey(a.companyName), a.contactPerson, a.phone, a.country, a.city,
        a.companyType, a.years, a.website, a.taxId, a.iata, a.status, a.reason ?? null,
        reviewed ? adminIds[index % adminIds.length] : null, daysAgo,
      ],
    )).rows[0];
    agencyIds[a.email] = { agencyId: agency.id, userId: user.id };

    for (const [docType, title] of [['trade_licence', 'Trade licence'], ['id_proof', 'ID proof']]) {
      const storedName = `${crypto.randomUUID()}.pdf`;
      const pdf = placeholderPdf([`${title} (SAMPLE)`, a.companyName, `${a.city}, ${a.country}`, 'Synthetic document generated for the demo. Not a real record.']);
      await fs.writeFile(path.join(config.uploads.dir, storedName), pdf);
      await db.query(
        `INSERT INTO agency_documents (agency_id, doc_type, original_name, stored_name, mime_type, size_bytes, uploaded_at)
         VALUES ($1,$2,$3,$4,'application/pdf',$5, now() - make_interval(days => $6))`,
        [agency.id, docType, `${slugify(a.companyName)}-${docType.replace('_', '-')}.pdf`, storedName, pdf.length, daysAgo],
      );
    }

    const audit = (actorId, action, from, to, comment, ago) =>
      db.query(
        `INSERT INTO audit_log (agency_id, actor_id, action, from_status, to_status, comment, created_at)
         VALUES ($1,$2,$3,$4,$5,$6, now() - make_interval(days => $7))`,
        [agency.id, actorId, action, from, to, comment, ago],
      );
    const adminId = adminIds[index % adminIds.length];
    await audit(user.id, 'submitted', null, 'pending', null, daysAgo);
    if (a.status === 'approved') await audit(adminId, 'approved', 'pending', 'approved', null, daysAgo - 1);
    if (a.status === 'rejected') await audit(adminId, 'rejected', 'pending', 'rejected', a.reason, daysAgo - 1);
    if (a.status === 'changes_requested') await audit(adminId, 'info_requested', 'pending', 'changes_requested', a.reason, daysAgo - 1);
    if (a.status === 'suspended') {
      await audit(adminId, 'approved', 'pending', 'approved', null, daysAgo - 1);
      await audit(adminId, 'suspended', 'approved', 'suspended', a.reason, 0);
    }

    await db.query(
      `INSERT INTO notifications (user_id, title, body, created_at) VALUES ($1, $2, $3, now() - make_interval(days => $4))`,
      [user.id, 'We received your application', `${a.companyName} is in our verification queue.`, daysAgo],
    );
  }

  // --- Destinations, hotels, room types ---
  const roomIndex = {};
  for (const dest of DESTINATIONS) {
    const destId = (await db.query('INSERT INTO destinations (name, country) VALUES ($1, $2) RETURNING id', [dest.name, dest.country])).rows[0].id;
    for (const h of dest.hotels) {
      const slug = `${slugify(dest.name)}-${slugify(h.name)}`;
      const hotelId = (await db.query(
        `INSERT INTO hotels (destination_id, name, slug, star_rating, location, description, image_url, amenities, tax_percent)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [destId, h.name, slug, h.stars, h.location, h.description, `/api/hotel-images/${slug}.svg`, h.amenities, dest.tax],
      )).rows[0].id;
      for (const r of h.rooms) {
        const roomId = (await db.query(
          `INSERT INTO room_types (hotel_id, name, bed_type, max_adults, max_children, rate_per_night, inclusions)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
          [hotelId, r.name, r.bedType, r.maxAdults, r.maxChildren, r.rate, r.inclusions],
        )).rows[0].id;
        roomIndex[`${h.name}/${r.name}`] = { roomId, hotelId, rate: r.rate, tax: dest.tax };
      }
    }
  }

  // --- One sample booking for each approved agent (shows that bookings are private) ---
  const iso = (offsetDays) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
  const samples = [
    { email: 'agent@coralcompass.test', key: 'Seminyak Tide House/Pool Access Room', in: 21, out: 25, rooms: 1, adults: 2, children: 1, lead: 'Rohan Pillai', others: ['Neha Pillai', 'Kabir Pillai'], markup: 60, ref: 'SRD-DEMO01-CORAL7' },
    { email: 'agent@bluelantern.test', key: 'Sukhumvit Orchid Tower/Executive Room', in: 30, out: 33, rooms: 2, adults: 4, children: 0, lead: 'Ngozi Adeyemi', others: ['Tunde Adeyemi', 'Ife Bello', 'Kemi Bello'], markup: 0, ref: 'SRD-DEMO02-BLUE4K' },
  ];
  for (const s of samples) {
    const r = roomIndex[s.key];
    const checkIn = iso(s.in);
    const checkOut = iso(s.out);
    const p = priceStay({ ratePerNight: r.rate, nights: nightsBetween(checkIn, checkOut), rooms: s.rooms, taxPercent: r.tax, markup: s.markup });
    const { agencyId, userId } = agencyIds[s.email];
    await db.query(
      `INSERT INTO bookings
         (reference, agency_id, booked_by, hotel_id, room_type_id, check_in, check_out, nights, rooms, adults, children,
          lead_guest_name, other_guests, special_requests, rate_per_night, subtotal, tax_percent, tax_amount, net_total,
          markup_amount, selling_total)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [s.ref, agencyId, userId, r.hotelId, r.roomId, checkIn, checkOut, p.nights, s.rooms, s.adults, s.children,
        s.lead, s.others, 'Late arrival, around 11 pm.', p.ratePerNight, p.subtotal, p.taxPercent, p.taxAmount, p.netTotal,
        p.markupAmount, p.sellingTotal],
    );
  }

  log(`Seeded ${ADMINS.length} QC staff, ${AGENCIES.length} agencies, ${DESTINATIONS.length} destinations, ${DESTINATIONS.reduce((n, d) => n + d.hotels.length, 0)} hotels.`);
}

export async function setupDatabase({ reset = false, quiet = false } = {}) {
  const log = quiet ? () => {} : (msg) => console.log(msg);
  await ensureDatabase(log);

  const db = new pg.Client(config.db);
  await db.connect();
  try {
    if (reset) {
      await db.query(`DROP TABLE IF EXISTS ${TABLES.join(', ')} CASCADE`);
      log('Dropped existing tables.');
    }
    await db.query(await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8'));
    log('Schema is up to date.');

    const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM users');
    if (rows[0].n === 0) {
      await db.query('BEGIN');
      try {
        await seed(db, log);
        await db.query('COMMIT');
      } catch (err) {
        await db.query('ROLLBACK');
        throw err;
      }
    } else {
      log('Database already has data, so seeding was skipped. Use "npm run db:reset" to start again.');
    }
  } finally {
    await db.end();
  }
}

// Run when called directly: node src/db/setup.js [--reset]
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await setupDatabase({ reset: process.argv.includes('--reset') });
    console.log('\nDone. Sign-in details for the seeded accounts are in the README.\n');
  } catch (err) {
    console.error(`\nDatabase setup failed: ${err.message}`);
    if (err.code === '28P01') console.error('PostgreSQL rejected the password. Check DB_USER and DB_PASSWORD in server/.env.');
    if (err.code === 'ECONNREFUSED') console.error('PostgreSQL is not reachable. Check that the service is running and DB_HOST / DB_PORT are right.');
    process.exit(1);
  }
}

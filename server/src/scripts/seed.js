#!/usr/bin/env node
/**
 * Development seed.
 *
 *   npm run db:seed
 *
 * Behaviour
 * ---------
 * 1. Runs every `.sql` file in database/seeds in filename order. Those files are
 *    idempotent (see database/seeds/001_categories.sql).
 * 2. Creates clearly-fictional demo accounts. Passwords are real bcrypt hashes of
 *    the documented demo password, never plaintext.
 * 3. Creates demo reports around a fictional campus location, with private
 *    verification hints stored separately from public data.
 * 4. Uses the **real matching service** and the **real claims service** to
 *    populate matches and one pending claim, so the seeded state is exactly the
 *    state those code paths produce — no hand-written fixture that could drift
 *    from the implementation.
 *
 * Idempotency: demo accounts are upserted and each demo report is added only
 * when that reporter does not already have a report with the same title. Existing
 * user activity is preserved.
 *
 * Demo credentials are for local development only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, SEEDS_DIR, databaseUrlFor, describeConnection } from '../../../database/scripts/lib/env.js';
import { query, withTransaction, closePool } from '../config/db.js';
import { hashPassword } from '../utils/password.js';
import * as matchingService from '../services/matching.service.js';
import * as claimsService from '../modules/claims/claims.service.js';
import config from '../config/env.js';

const DEMO_PASSWORD = 'Password123';

const DEMO_USERS = [
  { fullName: 'Amara Okafor', email: 'admin@campus.test', role: 'admin' },
  { fullName: 'Aaradhya Saxena', email: 'aaradhyasaxena0606@gmail.com', role: 'admin' },
  { fullName: 'Ada Lovelace', email: 'ada@campus.test', role: 'student' },
  { fullName: 'Alan Turing', email: 'alan@campus.test', role: 'student' },
  { fullName: 'Grace Hopper', email: 'grace@campus.test', role: 'student' },
  { fullName: 'Linus Pauling', email: 'linus@campus.test', role: 'student' },
];

/** Fictional campus: "Example University", coordinates are invented. */
const LOCATIONS = {
  library: { name: 'Main Library, Level 2', latitude: 51.5007, longitude: -0.1246 },
  cafeteria: { name: 'North Campus Cafeteria', latitude: 51.5021, longitude: -0.1231 },
  gym: { name: 'Sports Centre Reception', latitude: 51.4993, longitude: -0.1272 },
  engineering: { name: 'Engineering Building Foyer', latitude: 51.5015, longitude: -0.1258 },
  busStop: { name: 'West Gate Bus Stop', latitude: 51.5042, longitude: -0.1219 },
  auditorium: { name: 'Lecture Hall A', latitude: 51.5001, longitude: -0.1252 },
};

const DEMO_ITEMS = [
  {
    reporter: 'ada@campus.test',
    category: 'Mobile Phone',
    reportType: 'lost',
    title: 'Lost black iPhone 15 with cracked screen',
    description:
      'Black iPhone 15 with a cracked screen protector and a small sticker of a cat on the back case.',
    colour: 'black',
    brand: 'Apple',
    daysAgo: 2,
    location: LOCATIONS.library,
    verificationHint: 'Screen protector cracked in the top-left corner; cat sticker on the back.',
  },
  {
    reporter: 'alan@campus.test',
    category: 'Mobile Phone',
    reportType: 'found',
    title: 'Found smartphone on a bench outside the library',
    description:
      'Found a black smartphone left on a bench outside the main library. Screen protector is cracked.',
    colour: 'black',
    brand: 'Apple',
    daysAgo: 1,
    location: LOCATIONS.library,
    verificationHint: 'Lock screen shows a photo of a golden retriever; cat sticker on the back.',
  },
  {
    reporter: 'grace@campus.test',
    category: 'Laptop & Tablet',
    reportType: 'lost',
    title: 'Lost silver MacBook Air in a grey sleeve',
    description:
      'Left a silver MacBook Air inside a grey felt sleeve in the engineering foyer, with a charger in the side pocket.',
    colour: 'grey',
    brand: 'Apple',
    daysAgo: 4,
    location: LOCATIONS.engineering,
    verificationHint: 'A blue sticker of a rocket on the bottom of the sleeve.',
  },
  {
    reporter: 'linus@campus.test',
    category: 'Laptop & Tablet',
    reportType: 'found',
    title: 'Silver laptop in a grey sleeve found in the foyer',
    description:
      'Found a silver laptop inside a grey felt sleeve at the Engineering Building foyer. It has a small sticker on the sleeve.',
    colour: 'grey',
    brand: 'Apple',
    daysAgo: 3,
    location: LOCATIONS.engineering,
    verificationHint: 'Blue rocket sticker on the underside of the sleeve.',
  },
  {
    reporter: 'grace@campus.test',
    category: 'Water Bottle',
    reportType: 'lost',
    title: 'Lost blue insulated water bottle',
    description: 'A blue insulated water bottle with a dented base, lost somewhere between the lab and the cafeteria.',
    colour: 'blue',
    brand: 'Hydro Flask',
    daysAgo: 6,
    location: LOCATIONS.cafeteria,
    verificationHint: 'Dent on the base and faded initials written in marker.',
  },
  {
    reporter: 'alan@campus.test',
    category: 'Umbrella',
    reportType: 'lost',
    title: 'Lost navy umbrella with wooden handle',
    description: 'Navy blue umbrella with a curved wooden handle, left at the West Gate bus stop.',
    colour: 'navy',
    brand: 'Umbrella Co',
    daysAgo: 9,
    location: LOCATIONS.busStop,
    verificationHint: 'Small tear near the third panel and a wooden handle.',
  },
  {
    reporter: 'linus@campus.test',
    category: 'ID Card & Documents',
    reportType: 'found',
    title: 'Found student ID card near the sports centre',
    description: 'Found a student ID card on the path outside the sports centre reception.',
    colour: 'white',
    brand: null,
    daysAgo: 5,
    location: LOCATIONS.gym,
    verificationHint: 'Card belongs to a second-year student; photo shows short dark hair.',
  },
  {
    reporter: 'ada@campus.test',
    category: 'Books & Stationery',
    reportType: 'lost',
    title: 'Lost calculus textbook with handwritten notes',
    description:
      'A calculus textbook with handwritten notes in the margins, left in Lecture Hall A after the morning lecture.',
    colour: 'green',
    brand: 'Campus Press',
    daysAgo: 12,
    location: LOCATIONS.auditorium,
    verificationHint: 'Name written inside the front cover and green sticky tabs on two chapters.',
  },
  {
    reporter: 'ada@campus.test',
    category: 'Books & Stationery',
    reportType: 'lost',
    title: 'Blue Casio Scientific Calculator',
    description:
      'Blue Casio scientific calculator misplaced after class, with a scratched lower-right corner and a faded name label on the back.',
    colour: 'blue',
    brand: 'Casio',
    daysAgo: 1,
    location: LOCATIONS.engineering,
    verificationHint: 'The faded name label is partly covered by a small strip of clear tape.',
  },
  {
    reporter: 'alan@campus.test',
    category: 'Books & Stationery',
    reportType: 'found',
    title: 'Blue Casio Scientific Calculator found near the engineering block',
    description:
      'Blue Casio scientific calculator found after class near the engineering block, with a scratched lower-right corner.',
    colour: 'blue',
    brand: 'Casio',
    daysAgo: 1,
    location: LOCATIONS.engineering,
    verificationHint: 'A faded name label is on the back, partly covered by clear tape.',
  },
  {
    reporter: 'alan@campus.test',
    category: 'Laptop & Tablet',
    reportType: 'lost',
    title: 'Black Laptop Charger',
    description:
      'Black 65W laptop charger with a short braided cable, left beside a study desk in the main library.',
    colour: 'black',
    brand: 'Dell',
    daysAgo: 2,
    location: LOCATIONS.library,
    verificationHint: 'There is a small white paint mark beside the cable strain relief.',
  },
  {
    reporter: 'ada@campus.test',
    category: 'Laptop & Tablet',
    reportType: 'found',
    title: 'Black laptop charger found in the main library',
    description:
      'Black 65W Dell laptop charger with a short braided cable found beside a study desk in the main library.',
    colour: 'black',
    brand: 'Dell',
    daysAgo: 2,
    location: LOCATIONS.library,
    verificationHint: 'A small white paint mark is beside the cable strain relief.',
  },
  {
    reporter: 'ada@campus.test',
    category: 'ID Card & Documents',
    reportType: 'lost',
    title: 'RVCE ID Card Lanyard',
    description:
      'RVCE student ID card on a blue lanyard, last seen near the north campus cafeteria after lunch.',
    colour: 'blue',
    brand: null,
    daysAgo: 3,
    location: LOCATIONS.cafeteria,
    verificationHint: 'The card holder has a small white star sticker on the back.',
  },
  {
    reporter: 'grace@campus.test',
    category: 'ID Card & Documents',
    reportType: 'found',
    title: 'RVCE student ID card and blue lanyard found near the cafeteria',
    description:
      'RVCE student ID card attached to a blue lanyard found near the north campus cafeteria after lunch.',
    colour: 'blue',
    brand: null,
    daysAgo: 3,
    location: LOCATIONS.cafeteria,
    verificationHint: 'There is a small white star sticker on the back of the card holder.',
  },
];

async function runSqlSeeds() {
  if (!fs.existsSync(SEEDS_DIR)) return;
  const files = fs.readdirSync(SEEDS_DIR).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(SEEDS_DIR, file), 'utf8');
    await query(sql);
    console.log(`  [sql] ${file}`);
  }
}

async function seedUsers() {
  const map = new Map();
  for (const user of DEMO_USERS) {
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const { rows } = await query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         password_hash = EXCLUDED.password_hash,
         role = EXCLUDED.role,
         is_active = TRUE
       RETURNING user_id, email, role`,
      [user.fullName, user.email, passwordHash, user.role]
    );
    map.set(rows[0].email, rows[0]);
    console.log(`  [user] ${user.email} (${user.role})`);
  }
  return map;
}

async function seedItems(users) {
  const categories = await query('SELECT category_id, name FROM categories');
  const categoryByName = new Map(categories.rows.map((row) => [row.name, row.category_id]));

  const createdIds = [];
  let existingCount = 0;
  await withTransaction(async (client) => {
    for (const item of DEMO_ITEMS) {
      const categoryId = categoryByName.get(item.category);
      if (!categoryId) throw new Error(`Seed category missing: ${item.category}`);
      const reporter = users.get(item.reporter);
      if (!reporter) throw new Error(`Seed user missing: ${item.reporter}`);

      const existing = await client.query(
        `SELECT item_id FROM items
          WHERE reporter_id = $1 AND report_type = $2 AND title = $3 AND deleted_at IS NULL
          ORDER BY item_id LIMIT 1`,
        [reporter.user_id, item.reportType, item.title]
      );
      if (existing.rows.length > 0) {
        createdIds.push(existing.rows[0].item_id);
        existingCount += 1;
        continue;
      }

      const { rows } = await client.query(
        `INSERT INTO items
           (reporter_id, category_id, report_type, title, description, colour, brand,
            event_time, location_name, location)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now() - ($8 || ' days')::interval, $9, $10::geography)
         RETURNING item_id`,
        [
          reporter.user_id,
          categoryId,
          item.reportType,
          item.title,
          item.description,
          item.colour,
          item.brand,
          String(item.daysAgo),
          item.location.name,
          `SRID=4326;POINT(${item.location.longitude} ${item.location.latitude})`,
        ]
      );
      const itemId = rows[0].item_id;
      createdIds.push(itemId);

      if (item.verificationHint) {
        await client.query(
          `INSERT INTO item_private_details (item_id, verification_hint) VALUES ($1, $2)`,
          [itemId, item.verificationHint]
        );
      }
    }
  });

  const createdCount = createdIds.length - existingCount;
  console.log(`  [items] added ${createdCount} demo reports; reused ${existingCount} existing demo reports.`);
  return createdIds;
}

async function seedMatches() {
  const { rows } = await query(
    `SELECT item_id FROM items WHERE deleted_at IS NULL AND status IN ('open','matched') ORDER BY item_id`
  );

  let created = 0;
  for (const row of rows) {
    const summary = await matchingService.recalculateForItem(row.item_id, { notify: false });
    created += summary.created;
  }
  console.log(`  [matches] ${created} candidate matches generated by the real matching service.`);
}

async function seedClaim(users) {
  const { rows } = await query(`SELECT COUNT(*)::int AS total FROM claims`);
  if (rows[0].total > 0) {
    console.log('  [skip] claims already exist; demo claim was not created.');
    return;
  }

  // Ada lost her phone; Alan found it. Ada submits a claim so the administrator
  // queue is not empty on a fresh install.
  const { rows: itemRows } = await query(
    `SELECT item_id FROM items WHERE title = 'Found smartphone on a bench outside the library'`
  );
  if (itemRows.length === 0) return;
  const foundItemId = itemRows[0].item_id;
  const ada = users.get('ada@campus.test');

  try {
    const claim = await claimsService.submitClaim(
      foundItemId,
      {
        claimMessage:
          'This is my phone. The screen protector is cracked in the top-left corner and there is a cat sticker on the back case.',
        privateEvidence: 'IMEI ends 4471; demo evidence text only.',
      },
      { userId: ada.user_id, role: ada.role }
    );
    console.log(`  [claims] demo pending claim #${claim.claimId} submitted (no decisions applied).`);
  } catch (error) {
    console.log(`  [claims] skipped demo claim: ${error.message}`);
  }
}

async function main() {
  // `--reference-only` loads just the version-controlled reference data
  // (categories) and never creates demo users, reports or claims. This is what a
  // real deployment uses; the full seed is for local development only.
  const referenceOnly = process.argv.includes('--reference-only');

  console.log(`Seeding ${describeConnection(databaseUrlFor(config.isTest ? 'test' : 'dev'))}`);
  if (referenceOnly) {
    console.log('Mode: reference data only (no demo accounts, reports or claims).');
  } else {
    console.log(`Demo account password for every seeded user: ${DEMO_PASSWORD} (development only)`);
  }

  console.log('\n1. SQL seed files');
  await runSqlSeeds();

  if (referenceOnly) {
    const counts = await query(
      `SELECT (SELECT COUNT(*)::int FROM categories) AS categories`
    );
    console.log(`\nReference data loaded: ${counts.rows[0].categories} categories.`);
    console.log('Demo accounts, reports and claims were NOT created.');
    return;
  }

  console.log('\n2. Demo accounts');
  const users = await seedUsers();

  console.log('\n3. Demo reports');
  await seedItems(users);

  console.log('\n4. Candidate matches');
  await seedMatches();

  console.log('\n5. Demo claim');
  await seedClaim(users);

  const summary = await query(`
    SELECT (SELECT COUNT(*)::int FROM users)     AS users,
           (SELECT COUNT(*)::int FROM items)      AS items,
           (SELECT COUNT(*)::int FROM matches)    AS matches,
           (SELECT COUNT(*)::int FROM claims)     AS claims,
           (SELECT COUNT(*)::int FROM notifications) AS notifications
  `);
  const counts = summary.rows[0];
  console.log(
    `\nSeed complete: ${counts.users} users, ${counts.items} reports, ${counts.matches} matches, ` +
      `${counts.claims} claims, ${counts.notifications} notifications.`
  );
  console.log(`Repository root: ${ROOT_DIR}`);
}

main()
  .catch((error) => {
    console.error('\nSeeding failed:', error.message);
    if (error.detail) console.error('detail:', error.detail);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });

import { tables } from '../../constants';
import { DatabaseService } from '../../repository/database.service';

/**
 * The tests' own rows: ten movements in April and May 2026, in one account with three envelopes, and
 * two periodic movements. Tests look for them by name and amount, so changing one breaks tests; the
 * app's example data (services/example-data.service.ts) is separate and can change freely.
 *
 * Raw SQL, into a database that already has its schema: no summaries are created.
 */
export function insertFixture(): void {
  const db = DatabaseService.getInstance().db;
  const insertCat = db.prepare(
    `INSERT OR IGNORE INTO ${tables.categories} (name, color, emoji) VALUES (:name, :color, :emoji)`,
  );
  for (const cat of [
    { name: 'Salary', color: '#22c55e', emoji: '💼' },
    { name: 'Food', color: '#ef4444', emoji: '🍕' },
    { name: 'Transport', color: '#3b82f6', emoji: '🚗' },
    { name: 'Housing', color: '#22c55e', emoji: '🏠' },
    { name: 'Entertainment', color: '#8b5cf6', emoji: '🎬' },
    { name: 'Health', color: '#f97316', emoji: '💊' },
  ])
    insertCat.run(cat);

  const insertTag = db.prepare(
    `INSERT OR IGNORE INTO ${tables.tags} (type, name, color) VALUES (:type, :name, :color)`,
  );
  for (const tag of [
    { type: 'frequency', name: 'Recurring', color: '#22c55e' },
    { type: 'frequency', name: 'One-time', color: '#3b82f6' },
    { type: 'priority', name: 'Urgent', color: '#ef4444' },
    { type: 'priority', name: 'Low', color: '#94a3b8' },
  ])
    insertTag.run(tag);

  const defaultAccountId = (
    db.prepare(`SELECT account_id AS id FROM ${tables.defaults}`).get() as { id: number }
  ).id;

  // The data starts in April 2026: the default account (created today on a fresh database) and
  // its envelopes start then. Moving a creation date earlier is always allowed, the account first.
  const seedStart = '2026-04-01';
  db.prepare(
    `UPDATE ${tables.accounts} SET creation_date = min(creation_date, ?) WHERE id = ?`,
  ).run(seedStart, defaultAccountId);
  db.prepare(
    `UPDATE ${tables.envelopes} SET creation_date = min(creation_date, ?) WHERE account_id = ?`,
  ).run(seedStart, defaultAccountId);
  const insertEnv = db.prepare(
    `INSERT OR IGNORE INTO ${tables.envelopes} (name, account_id, creation_date) VALUES (?, ?, ?)`,
  );
  insertEnv.run('Monthly Expenses', defaultAccountId, seedStart);
  insertEnv.run('Savings', defaultAccountId, seedStart);

  const catId = (name: string) =>
    (
      db.prepare(`SELECT id FROM ${tables.categories} WHERE name = ?`).get(name) as {
        id: number;
      }
    ).id;
  const envId = (name: string) =>
    (
      db.prepare(`SELECT id FROM ${tables.envelopes} WHERE name = ?`).get(name) as {
        id: number;
      }
    ).id;
  const tagId = (name: string) =>
    (
      db.prepare(`SELECT id FROM ${tables.tags} WHERE name = ?`).get(name) as {
        id: number;
      }
    ).id;

  const monthly = envId('Monthly Expenses');
  const savings = envId('Savings');
  const unassigned = envId('Unassigned');
  const recurring = tagId('Recurring');
  const oneTime = tagId('One-time');
  const urgent = tagId('Urgent');

  const insertMov = db.prepare(
    `INSERT INTO ${tables.movements} (account_id, name, concept, quantity_cents, isPositive, date, category_id, additional_notes)
     VALUES (:accountId, :name, :concept, :quantityCents, :isPositive, :date, :categoryId, :notes)`,
  );
  const insertMovEnv = db.prepare(
    `INSERT INTO ${tables.movementEnvelopes} (movement_id, envelope_id, amount_cents) VALUES (?, ?, ?)`,
  );
  const insertMovTag = db.prepare(
    `INSERT OR IGNORE INTO ${tables.movementTags} (movement_id, tag_id) VALUES (?, ?)`,
  );

  const addMov = (
    m: Parameters<typeof insertMov.run>[0],
    envelopes: Map<number, number>,
    tags: number[] = [],
  ) => {
    const id = Number(insertMov.run(m).lastInsertRowid);
    for (const [envId, amount] of envelopes) insertMovEnv.run(id, envId, amount);
    for (const t of tags) insertMovTag.run(id, t);
  };

  addMov(
    {
      accountId: defaultAccountId,
      name: 'April salary',
      concept: 'NOMINA ABRIL',
      quantityCents: 220000,
      isPositive: 1,
      date: '2026-04-28',
      categoryId: catId('Salary'),
      notes: null,
    },
    new Map([[savings, 220000]]),
    [recurring],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'April rent',
      concept: 'ALQUILER ABR',
      quantityCents: 80000,
      isPositive: 0,
      date: '2026-04-01',
      categoryId: catId('Housing'),
      notes: null,
    },
    new Map([[monthly, 80000]]),
    [recurring, urgent],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'Grocery run',
      concept: 'MERCADONA',
      quantityCents: 6700,
      isPositive: 0,
      date: '2026-04-04',
      categoryId: catId('Food'),
      notes: null,
    },
    new Map([[monthly, 6700]]),
    [recurring],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'Bus monthly pass',
      concept: null,
      quantityCents: 4000,
      isPositive: 0,
      date: '2026-04-02',
      categoryId: catId('Transport'),
      notes: null,
    },
    new Map([[monthly, 4000]]),
    [recurring],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'Cinema tickets',
      concept: 'CINESA',
      quantityCents: 2200,
      isPositive: 0,
      date: '2026-04-12',
      categoryId: catId('Entertainment'),
      notes: null,
    },
    new Map([[monthly, 2200]]),
    [oneTime],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'Pharmacy',
      concept: null,
      quantityCents: 1800,
      isPositive: 0,
      date: '2026-04-15',
      categoryId: catId('Health'),
      notes: 'Ibuprofen and vitamins',
    },
    new Map([[monthly, 1800]]),
    [oneTime],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'May salary',
      concept: 'NOMINA MAYO',
      quantityCents: 220000,
      isPositive: 1,
      date: '2026-05-28',
      categoryId: catId('Salary'),
      notes: null,
    },
    new Map([[savings, 220000]]),
    [recurring],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'May rent',
      concept: 'ALQUILER MAY',
      quantityCents: 80000,
      isPositive: 0,
      date: '2026-05-01',
      categoryId: catId('Housing'),
      notes: null,
    },
    new Map([[monthly, 80000]]),
    [recurring, urgent],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'Grocery run',
      concept: 'MERCADONA',
      quantityCents: 5400,
      isPositive: 0,
      date: '2026-05-06',
      categoryId: catId('Food'),
      notes: null,
    },
    new Map([[monthly, 5400]]),
    [recurring],
  );
  addMov(
    {
      accountId: defaultAccountId,
      name: 'Freelance payment',
      concept: null,
      quantityCents: 35000,
      isPositive: 1,
      date: '2026-05-10',
      categoryId: catId('Salary'),
      notes: 'Logo design project',
    },
    new Map([[unassigned, 35000]]),
    [oneTime],
  );

  // Seed periodic-movement templates. Cursor is left null and the start period is recent, so the
  // first frontend-triggered runDue generates a couple of tentative instances for the current month.
  const insertPeriodic = db.prepare(
    `INSERT OR IGNORE INTO ${tables.periodicMovements}
       (account_id, name, concept, quantity_cents, isPositive, day_of_month, category_id,
        additional_notes, active, start_year, start_month, last_created_year, last_created_month)
     VALUES (:accountId, :name, :concept, :quantityCents, :isPositive, :dayOfMonth, :categoryId,
        :notes, 1, :startYear, :startMonth, NULL, NULL)`,
  );
  const insertPeriodicEnv = db.prepare(
    `INSERT OR IGNORE INTO ${tables.periodicMovementEnvelopes} (periodic_movement_id, envelope_id, amount_cents) VALUES (?, ?, ?)`,
  );
  const insertPeriodicTag = db.prepare(
    `INSERT OR IGNORE INTO ${tables.periodicMovementTags} (periodic_movement_id, tag_id) VALUES (?, ?)`,
  );
  // The flagship split template: salary divided across savings + monthly on each generated instance.
  const salaryTemplateId = Number(
    insertPeriodic.run({
      accountId: defaultAccountId,
      name: 'Monthly salary',
      concept: 'NOMINA',
      quantityCents: 220000,
      isPositive: 1,
      dayOfMonth: 28,
      categoryId: catId('Salary'),
      notes: null,
      startYear: 2026,
      startMonth: 5,
    }).lastInsertRowid,
  );
  insertPeriodicEnv.run(salaryTemplateId, savings, 170000);
  insertPeriodicEnv.run(salaryTemplateId, monthly, 50000);
  insertPeriodicTag.run(salaryTemplateId, recurring);
  const karateTemplateId = Number(
    insertPeriodic.run({
      accountId: defaultAccountId,
      name: 'Karate fee',
      concept: null,
      quantityCents: 4500,
      isPositive: 0,
      dayOfMonth: 5,
      categoryId: catId('Health'),
      notes: 'Dojo monthly fee',
      startYear: 2026,
      startMonth: 5,
    }).lastInsertRowid,
  );
  insertPeriodicEnv.run(karateTemplateId, monthly, 4500);
  insertPeriodicTag.run(karateTemplateId, recurring);
}

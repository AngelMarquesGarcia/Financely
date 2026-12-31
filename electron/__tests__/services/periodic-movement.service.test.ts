import { describe, it, expect, afterEach, beforeAll, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-periodic');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { periodicMovementService } from '../../services/periodic-movement.service';
import { periodicMovementRepository } from '../../repository/periodic-movement-repository.service';
import { movementService } from '../../services/movement.service';
import { periodSummaryService } from '../../services/period-summary.service';
import { movementRepository } from '../../repository/movement-repository.service';
import { tagRepository } from '../../repository/tag-repository.service';
import { PeriodicMovement } from '@shared/domain';
import { AppErrorCode } from '@shared/error-codes';
import type { YearMonth } from '@shared/types';
import { yearMonthOf } from '@shared/year-month';
import { refusal, run } from '../helpers/refusal';
import { createAccount } from '../helpers/create';

function ids() {
  const db = DatabaseService.getInstance().db;
  const accountId = Number(
    (db.prepare('SELECT id FROM accounts LIMIT 1').get() as { id: number }).id,
  );
  const categoryId = Number(
    (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
  );
  const envelopeId = Number(
    (db.prepare('SELECT id FROM envelopes LIMIT 1').get() as { id: number }).id,
  );
  const tagId = Number((db.prepare('SELECT id FROM tags LIMIT 1').get() as { id: number }).id);
  return { accountId, categoryId, envelopeId, tagId };
}

function baseFields(over: Partial<ReturnType<typeof ids>> & { day?: number; name?: string } = {}) {
  const { accountId, categoryId, envelopeId } = ids();
  return {
    accountId: over.accountId ?? accountId,
    name: over.name ?? 'Gym membership',
    concept: null,
    quantityCents: 5000,
    isPositive: false,
    dayOfMonth: over.day ?? 10,
    categoryId: over.categoryId ?? categoryId,
    envelopeIdMap: new Map([[over.envelopeId ?? envelopeId, 5000]]),
    additionalNotes: null,
  };
}

/** Two distinct envelope ids from the seed, for split-template tests. */
function twoEnvelopes(): [number, number] {
  const db = DatabaseService.getInstance().db;
  const envs = db.prepare('SELECT id FROM envelopes ORDER BY id LIMIT 2').all() as { id: number }[];
  return [envs[0].id, envs[1].id];
}

/** A period n months before the current one. */
function monthsAgo(n: number): { year: number; month: number } {
  const d = new Date();
  const idx = d.getFullYear() * 12 + d.getMonth() - n;
  return { year: Math.floor(idx / 12), month: idx % 12 };
}

describe('PeriodicMovementService', () => {
  beforeAll(() => resetTestDb());
  beforeEach(() => resetTestDb());

  // ── CRUD + validation ──────────────────────────────────────────────────────

  it('creates a template and reads it back', () => {
    const id = Number(periodicMovementService.create(baseFields(), []));
    expect(id).toBeGreaterThan(0);
    const t = periodicMovementService.getById(id);
    expect(t?.name).toBe('Gym membership');
    expect(t?.active).toBe(true);
    expect(t?.lastCreatedMonth).toBeNull();
  });

  it('rejects a duplicate name', () => {
    periodicMovementService.create(baseFields({ name: 'Rent' }), []);
    expect(() => periodicMovementService.create(baseFields({ name: 'Rent' }), [])).toThrow(
      'DUPLICATE PeriodicMovement.name="Rent"',
    );
  });

  it('rejects an out-of-range day', () => {
    expect(() => periodicMovementService.create(baseFields({ day: 0 }), [])).toThrow(
      'FIELD_INVALID PeriodicMovement.dayOfMonth=0 (a whole number from 1 to 31)',
    );
    expect(() => periodicMovementService.create(baseFields({ day: 32 }), [])).toThrow(
      'FIELD_INVALID PeriodicMovement.dayOfMonth=32',
    );
  });

  it('rejects a non-positive amount', () => {
    expect(() => periodicMovementService.create({ ...baseFields(), quantityCents: 0 }, [])).toThrow(
      'FIELD_INVALID PeriodicMovement.quantityCents=0 (a whole number of cents, at least 1)',
    );
  });

  it('rejects a non-existent account', () => {
    expect(() => periodicMovementService.create(baseFields({ accountId: 999999 }), [])).toThrow(
      'REFERENCE_INVALID PeriodicMovement.accountId=999999, Account',
    );
  });

  it('rejects a non-existent category', () => {
    expect(() => periodicMovementService.create(baseFields({ categoryId: 999999 }), [])).toThrow(
      'REFERENCE_INVALID PeriodicMovement.categoryId=999999, Category',
    );
  });

  it('rejects a non-existent envelope', () => {
    expect(() => periodicMovementService.create(baseFields({ envelopeId: 999999 }), [])).toThrow(
      'REFERENCE_INVALID PeriodicMovement.envelopeIdMap=999999, Envelope',
    );
  });

  it("rejects another account's envelope, a blank name and an empty split", () => {
    const { accountId } = ids();
    const other = Number(createAccount('Bank B'));
    const foreign = (
      DatabaseService.getInstance()
        .db.prepare('SELECT id FROM envelopes WHERE account_id = ?')
        .get(other) as { id: number }
    ).id;
    expect(() =>
      periodicMovementService.create(baseFields({ envelopeId: foreign, accountId }), []),
    ).toThrow(
      `REFERENCE_CROSS_ACCOUNT PeriodicMovement.accountId=${accountId}, ` +
        `Envelope.accountId=${other}: envelope ${foreign}`,
    );
    expect(() => periodicMovementService.create(baseFields({ name: '  ' }), [])).toThrow(
      'FIELD_REQUIRED PeriodicMovement.name',
    );
    expect(() =>
      periodicMovementService.create({ ...baseFields(), envelopeIdMap: new Map() }, []),
    ).toThrow('FIELD_REQUIRED PeriodicMovement.envelopeIdMap');
  });

  it('update checks the account (FINAL), the start month and the cursor', () => {
    const id = Number(periodicMovementService.create(baseFields(), []));
    const t = periodicMovementService.getById(id)!;
    const other = Number(createAccount('Bank B'));
    expect(() => periodicMovementService.update({ ...t, accountId: other })).toThrow(
      `FIELD_FINAL PeriodicMovement.accountId=${other}`,
    );
    expect(() =>
      periodicMovementService.update({ ...t, startMonth: { year: 1969, month: 0 } }),
    ).toThrow(
      'FIELD_INVALID PeriodicMovement.startMonth="{\\"year\\":1969,\\"month\\":0}" (a year from 1970 and a month from 0 to 11)',
    );
    expect(() =>
      periodicMovementService.update({ ...t, lastCreatedMonth: { year: 2026, month: 12 } }),
    ).toThrow('FIELD_INVALID PeriodicMovement.lastCreatedMonth=');
    expect(() =>
      periodicMovementService.update({ ...t, startMonth: null as unknown as YearMonth }),
    ).toThrow('FIELD_REQUIRED PeriodicMovement.startMonth');
    expect(() => periodicMovementService.update({ ...t, name: 'Renamed' })).not.toThrow();
    expect(periodicMovementService.getById(id)?.name).toBe('Renamed');
  });

  it('refuses a missing template on every call that names one', () => {
    const t = periodicMovementService.getById(
      Number(periodicMovementService.create(baseFields(), [])),
    )!;
    const missing = 'NOT_FOUND PeriodicMovement.id=999999';
    expect(() => periodicMovementService.update({ ...t, id: 999999 })).toThrow(missing);
    expect(() => periodicMovementService.delete(999999)).toThrow(missing);
    expect(() => periodicMovementService.setActive(999999, true)).toThrow(missing);
    expect(() => periodicMovementService.skipCurrentMonth(999999)).toThrow(missing);
    expect(() => periodicMovementService.instantiateCurrentMonthEarly(999999)).toThrow(missing);
    expect(() =>
      periodicMovementService.createAdditionalInstance(999999, new Date('2020-01-01')),
    ).toThrow(missing);
  });

  it('stores and returns tags', () => {
    const { tagId } = ids();
    const id = Number(periodicMovementService.create(baseFields(), [tagId]));
    const tags = periodicMovementService.getTagsForPeriodicMovement(id);
    expect(tags.map((t) => t.id)).toContain(tagId);
  });

  // ── Day clamping (pure domain) ─────────────────────────────────────────────

  it('clamps the expected day to the length of a short month', () => {
    const t = PeriodicMovement.from({
      ...baseFields({ day: 31 }),
      id: 1,
      active: true,
      startMonth: { year: 2024, month: 1 },
      lastCreatedMonth: null,
    });
    // February 2024 is a leap year → 29 days.
    expect(t.expectedDate(2024, 1).getDate()).toBe(29);
    // A 31-day month is unaffected.
    expect(t.expectedDate(2024, 0).getDate()).toBe(31);
  });

  // ── Catch-up generation ────────────────────────────────────────────────────

  it('generates tentative instances for past + current months', () => {
    const start = monthsAgo(2);
    const { tagId } = ids();
    const id = Number(
      periodicMovementRepository.insert({
        ...baseFields({ day: 1 }),
        active: true,
        startMonth: start,
        lastCreatedMonth: null,
      }),
    );
    periodicMovementRepository.setTags(id, [tagId]);

    periodicMovementService.generateDueForAll();

    const instances = movementRepository.getByTemplate(id);
    // months -2, -1, 0 (day 1 ⇒ current month is always due)
    expect(instances.length).toBe(3);
    expect(instances.every((m) => m.isTentative)).toBe(true);
    expect(instances.every((m) => m.templateId === id)).toBe(true);
    // tags inherited
    expect(tagRepository.getTagsForMovement(instances[0].id).map((t) => t.id)).toContain(tagId);

    // cursor advanced to the current month
    const cur = monthsAgo(0);
    const t = periodicMovementService.getById(id)!;
    expect(t.lastCreatedMonth).toEqual(cur);
  });

  it('is idempotent — a second run creates nothing new', () => {
    const start = monthsAgo(1);
    const id = Number(
      periodicMovementRepository.insert({
        ...baseFields({ day: 1 }),
        active: true,
        startMonth: start,
        lastCreatedMonth: null,
      }),
    );
    periodicMovementService.generateDueForAll();
    const first = movementRepository.getByTemplate(id).length;
    periodicMovementService.generateDueForAll();
    expect(movementRepository.getByTemplate(id).length).toBe(first);
  });

  // ── Manual instantiation ───────────────────────────────────────────────────

  it('createAdditionalInstance makes a confirmed instance without advancing the cursor', () => {
    const id = Number(periodicMovementService.create(baseFields(), []));
    const before = periodicMovementService.getById(id)!;
    periodicMovementService.createAdditionalInstance(id, new Date('2020-03-15'), 7777);
    const instances = movementRepository.getByTemplate(id);
    expect(instances.length).toBe(1);
    expect(instances[0].isTentative).toBe(false);
    expect(instances[0].quantityCents).toBe(7777);
    const after = periodicMovementService.getById(id)!;
    expect(after.lastCreatedMonth).toEqual(before.lastCreatedMonth); // unchanged
  });

  it('rejects a future date for additional instances', () => {
    const id = Number(periodicMovementService.create(baseFields(), []));
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    expect(() => periodicMovementService.createAdditionalInstance(id, future)).toThrow(
      `PERIODIC_DATE_FUTURE PeriodicMovement.id=${id}, Movement.date=`,
    );
  });

  it('accepts any day of the current month, but not the next month (decision 5)', () => {
    const id = Number(periodicMovementService.create(baseFields(), []));
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0, 12);
    periodicMovementService.createAdditionalInstance(id, lastDay);
    expect(movementRepository.getByTemplate(id).length).toBe(1);
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1, 12);
    expect(() => periodicMovementService.createAdditionalInstance(id, nextMonth)).toThrow(
      'PERIODIC_DATE_FUTURE',
    );
  });

  it('rejects a future date for early instantiation', () => {
    const id = Number(periodicMovementService.create(baseFields(), []));
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    expect(() => periodicMovementService.instantiateCurrentMonthEarly(id, future)).toThrow(
      `PERIODIC_DATE_FUTURE PeriodicMovement.id=${id}, Movement.date=`,
    );
  });

  it('instantiateCurrentMonthEarly creates a confirmed instance and advances the cursor', () => {
    const prev = monthsAgo(1);
    const id = Number(
      periodicMovementRepository.insert({
        ...baseFields({ day: 28 }),
        active: true,
        startMonth: prev,
        lastCreatedMonth: prev, // cursor at last month ⇒ current not yet generated
      }),
    );
    periodicMovementService.instantiateCurrentMonthEarly(id);
    const instances = movementRepository.getByTemplate(id);
    expect(instances.length).toBe(1);
    expect(instances[0].isTentative).toBe(false); // born confirmed
    const cur = monthsAgo(0);
    const t = periodicMovementService.getById(id)!;
    expect(t.lastCreatedMonth).toEqual(cur);
  });

  it('throws when the current month was already instantiated', () => {
    const cur = monthsAgo(0);
    const id = Number(
      periodicMovementRepository.insert({
        ...baseFields({ day: 1 }),
        active: true,
        startMonth: cur,
        lastCreatedMonth: cur, // cursor already covers the current month
      }),
    );
    expect(() => periodicMovementService.instantiateCurrentMonthEarly(id)).toThrow(
      `PERIODIC_ALREADY_INSTANTIATED PeriodicMovement.id=${id}`,
    );
  });

  it('skipCurrentMonth advances the cursor without creating an instance', () => {
    const prev = monthsAgo(1);
    const id = Number(
      periodicMovementRepository.insert({
        ...baseFields({ day: 28 }),
        active: true,
        startMonth: prev,
        lastCreatedMonth: prev,
      }),
    );
    periodicMovementService.skipCurrentMonth(id);
    expect(movementRepository.getByTemplate(id).length).toBe(0);
    const cur = monthsAgo(0);
    const t = periodicMovementService.getById(id)!;
    expect(t.lastCreatedMonth).toEqual(cur);
    periodicMovementService.generateDueForAll();
    expect(movementRepository.getByTemplate(id).length).toBe(0);
  });

  it('skipCurrentMonth throws when the current month was already instantiated', () => {
    const cur = monthsAgo(0);
    const id = Number(
      periodicMovementRepository.insert({
        ...baseFields({ day: 1 }),
        active: true,
        startMonth: cur,
        lastCreatedMonth: cur,
      }),
    );
    expect(() => periodicMovementService.skipCurrentMonth(id)).toThrow(
      `PERIODIC_ALREADY_INSTANTIATED PeriodicMovement.id=${id}`,
    );
  });

  // ── Deletion + activation ──────────────────────────────────────────────────

  it('refuses to delete a template that has generated instances', () => {
    const id = Number(periodicMovementService.create(baseFields(), []));
    periodicMovementService.createAdditionalInstance(id, new Date('2020-01-10'));
    expect(() => periodicMovementService.delete(id)).toThrow(
      `PERIODIC_DELETE_HAS_INSTANCES PeriodicMovement.id=${id} (1)`,
    );
  });

  it('deletes a template with no instances', () => {
    const id = Number(periodicMovementService.create(baseFields(), []));
    expect(periodicMovementService.delete(id)).toBe(true);
    expect(periodicMovementService.getById(id)).toBeUndefined();
  });

  it('reactivation skips the dormant gap but generates the current month (KI-13)', () => {
    const start = monthsAgo(3);
    const id = Number(
      periodicMovementRepository.insert({
        ...baseFields({ day: 1 }),
        active: false,
        startMonth: start,
        lastCreatedMonth: start,
      }),
    );
    periodicMovementService.setActive(id, true);
    const cur = monthsAgo(0);
    const t = periodicMovementService.getById(id)!;
    expect(t.active).toBe(true);
    // Day 1 is always due: this month's instance is created right away, and only that one.
    expect(t.lastCreatedMonth).toEqual(cur);
    const instances = movementRepository.getByTemplate(id);
    expect(instances.length).toBe(1);
    expect(yearMonthOf(instances[0].date)).toEqual(cur);
    periodicMovementService.generateDueForAll();
    expect(movementRepository.getByTemplate(id).length).toBe(1);
  });

  it('reactivation keeps a cursor already on the current month', () => {
    const cur = monthsAgo(0);
    const id = Number(
      periodicMovementRepository.insert({
        ...baseFields({ day: 1 }),
        active: false,
        startMonth: monthsAgo(2),
        lastCreatedMonth: cur,
      }),
    );
    periodicMovementService.setActive(id, true);
    expect(periodicMovementService.getById(id)!.lastCreatedMonth).toEqual(cur);
    expect(movementRepository.getByTemplate(id).length).toBe(0);
  });

  // ── Split templates (CU3) ──────────────────────────────────────────────────

  const splitTemplate = (over: Partial<{ name: string }> = {}) => {
    const [e1, e2] = twoEnvelopes();
    const id = Number(
      periodicMovementService.create(
        {
          ...baseFields({ name: over.name ?? 'Split salary' }),
          quantityCents: 2000,
          isPositive: true,
          envelopeIdMap: new Map([
            [e1, 1500],
            [e2, 500],
          ]),
        },
        [],
      ),
    );
    return { id, e1, e2 };
  };

  it('rejects a split template whose shares do not sum to the total', () => {
    const [e1, e2] = twoEnvelopes();
    expect(() =>
      periodicMovementService.create(
        {
          ...baseFields({ name: 'Bad split' }),
          quantityCents: 2000,
          envelopeIdMap: new Map([
            [e1, 1500],
            [e2, 400],
          ]),
        },
        [],
      ),
    ).toThrow('SPLIT_SUM_MISMATCH PeriodicMovement, PeriodicMovement.quantityCents=2000 (1900)');
  });

  it('generates instances carrying the template split (default amount)', () => {
    const { id, e1, e2 } = splitTemplate();
    periodicMovementService.createAdditionalInstance(id, new Date('2020-03-15'));
    const [inst] = movementRepository.getByTemplate(id);
    expect(inst.quantityCents).toBe(2000);
    expect(inst.envelopeIdMap.get(e1)).toBe(1500);
    expect(inst.envelopeIdMap.get(e2)).toBe(500);
  });

  it('rejects a custom-amount instance of a split template without an explicit split', () => {
    const { id } = splitTemplate();
    expect(() =>
      periodicMovementService.createAdditionalInstance(id, new Date('2020-03-15'), 3000),
    ).toThrow('SPLIT_SUM_MISMATCH Movement, Movement.quantityCents=3000 (2000)');
  });

  it('accepts a custom-amount instance when a matching split is supplied', () => {
    const { id, e1, e2 } = splitTemplate();
    periodicMovementService.createAdditionalInstance(
      id,
      new Date('2020-03-15'),
      3000,
      new Map([
        [e1, 2000],
        [e2, 1000],
      ]),
    );
    const [inst] = movementRepository.getByTemplate(id);
    expect(inst.quantityCents).toBe(3000);
    expect(inst.envelopeIdMap.get(e1)).toBe(2000);
    expect(inst.envelopeIdMap.get(e2)).toBe(1000);
  });
});

describe('PeriodicMovement — the database (raw writes)', () => {
  beforeEach(() => resetTestDb());

  const coded = (code: AppErrorCode, entity: string, field?: string) => ({
    code,
    details: [field === undefined ? { entity } : { entity, field }],
  });
  const template = () => Number(periodicMovementService.create(baseFields(), []));

  it('refuses a bad field through named CHECKs', () => {
    const id = template();
    const bad: [string, AppErrorCode, string][] = [
      [`name = '  '`, AppErrorCode.FIELD_REQUIRED, 'name'],
      ['quantity_cents = 0', AppErrorCode.FIELD_INVALID, 'quantityCents'],
      ['quantity_cents = 1.5', AppErrorCode.FIELD_INVALID, 'quantityCents'],
      ['isPositive = 2', AppErrorCode.FIELD_INVALID, 'isPositive'],
      ['day_of_month = 32', AppErrorCode.FIELD_INVALID, 'dayOfMonth'],
      ['active = 2', AppErrorCode.FIELD_INVALID, 'active'],
      ['start_year = 1969', AppErrorCode.FIELD_INVALID, 'startMonth'],
      ['start_month = 12', AppErrorCode.FIELD_INVALID, 'startMonth'],
      [
        'last_created_year = 1969, last_created_month = 0',
        AppErrorCode.FIELD_INVALID,
        'lastCreatedMonth',
      ],
      [
        'last_created_year = 2026, last_created_month = -1',
        AppErrorCode.FIELD_INVALID,
        'lastCreatedMonth',
      ],
      ['last_created_year = 2026', AppErrorCode.FIELD_INVALID, 'lastCreatedMonth'],
    ];
    for (const [set, code, field] of bad) {
      expect(refusal(() => run(`UPDATE periodic_movements SET ${set} WHERE id = ?`, id))).toEqual(
        coded(code, 'PeriodicMovement', field),
      );
    }
    expect(
      refusal(() =>
        run(
          'UPDATE periodic_movement_envelopes SET amount_cents = 0 WHERE periodic_movement_id = ?',
          id,
        ),
      ),
    ).toEqual(coded(AppErrorCode.FIELD_INVALID, 'PeriodicMovement', 'envelopeIdMap'));
  });

  it("refuses a change of account, and another account's envelope", () => {
    const id = template();
    const other = Number(createAccount('Bank B'));
    expect(
      refusal(() => run('UPDATE periodic_movements SET account_id = ? WHERE id = ?', other, id)),
    ).toEqual(coded(AppErrorCode.FIELD_FINAL, 'PeriodicMovement', 'accountId'));
    const foreign = (
      DatabaseService.getInstance()
        .db.prepare('SELECT id FROM envelopes WHERE account_id = ?')
        .get(other) as { id: number }
    ).id;
    expect(
      refusal(() => run('INSERT INTO periodic_movement_envelopes VALUES (?, ?, 100)', id, foreign)),
    ).toEqual(coded(AppErrorCode.REFERENCE_CROSS_ACCOUNT, 'PeriodicMovement', 'envelopeIdMap'));
  });

  it("refuses deleting a template with instances, and changing an instance's template", () => {
    const id = template();
    const second = Number(periodicMovementService.create(baseFields({ name: 'Second' }), []));
    const instance = Number(
      periodicMovementService.createAdditionalInstance(id, new Date('2020-01-10')),
    );
    expect(refusal(() => run('DELETE FROM periodic_movements WHERE id = ?', id))).toEqual(
      coded(AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES, 'PeriodicMovement'),
    );
    expect(
      refusal(() => run('UPDATE movements SET template_id = ? WHERE id = ?', second, instance)),
    ).toEqual(coded(AppErrorCode.FIELD_FINAL, 'Movement', 'templateId'));
    expect(
      refusal(() => run('UPDATE movements SET template_id = NULL WHERE id = ?', instance)),
    ).toEqual(coded(AppErrorCode.FIELD_FINAL, 'Movement', 'templateId'));
  });

  it('refuses an instance dated after the current month', () => {
    const id = template();
    const { accountId, categoryId } = ids();
    expect(
      refusal(() =>
        run(
          `INSERT INTO movements (account_id, name, quantity_cents, isPositive, date, category_id, template_id)
           VALUES (?, 'Raw', 100, 0, date('now', 'localtime', 'start of month', '+1 month'), ?, ?)`,
          accountId,
          categoryId,
          id,
        ),
      ),
    ).toEqual(coded(AppErrorCode.PERIODIC_DATE_FUTURE, 'Movement', 'date'));
  });

  it('re-checks the written allocations (set rules)', () => {
    const fields = {
      ...baseFields(),
      active: true,
      startMonth: { year: 2026, month: 0 },
      lastCreatedMonth: null,
    };
    expect(() =>
      periodicMovementRepository.insert({
        ...fields,
        envelopeIdMap: new Map([[ids().envelopeId, 4000]]),
      }),
    ).toThrow('SPLIT_SUM_MISMATCH PeriodicMovement.id=');
    expect(() =>
      periodicMovementRepository.insert({ ...fields, envelopeIdMap: new Map() }),
    ).toThrow('FIELD_REQUIRED PeriodicMovement.envelopeIdMap');
  });
});

describe('Movements of a periodic movement (MovementFilter.templateIds)', () => {
  it("lists only its instances, and any of several's", () => {
    const create = (name: string) => Number(periodicMovementService.create(baseFields({ name })));
    const [gas, water] = [create('Gas'), create('Water')];
    const instance = (id: number) =>
      Number(periodicMovementService.createAdditionalInstance(id, new Date()));
    const [g1, g2, w1] = [instance(gas), instance(gas), instance(water)];
    const listed = (templateIds: number[]) =>
      movementService.getAll({ templateIds }).map((m) => m.id);
    expect(listed([gas])).toEqual([g1, g2]);
    expect(listed([gas, water])).toEqual([g1, g2, w1]);
    expect(listed([])).toEqual([]);
  });
});

describe('A start in the past', () => {
  beforeEach(() => {
    resetTestDb();
    jest.useFakeTimers({ now: new Date(2026, 5, 15), doNotFake: ['nextTick', 'setImmediate'] });
  });
  afterEach(() => jest.useRealTimers());

  const MARCH = { year: 2026, month: 2 };
  const instances = (id: number) =>
    movementRepository
      .getByTemplate(id)
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .map((m) => [m.date.getMonth(), m.date.getDate(), m.isTentative]);
  /** A movement of 1 €, of no periodic movement. */
  const other = (
    month: number,
    isTentative: boolean,
    over: Partial<ReturnType<typeof ids>> = {},
  ) => {
    const { accountId, categoryId, envelopeId } = { ...ids(), ...over };
    const date = new Date(2026, month, 5);
    const split = new Map([[envelopeId, 100]]);
    // The last ones: no notes, not anomalous, of no periodic movement.
    return Number(
      movementService.create(
        ...([accountId, 'Other', null, 100, false, date, categoryId, split] as const),
        ...([null, false, null, isTentative] as const),
      ),
    );
  };

  it("creates its instances confirmed, this month's too once its day has come", () => {
    const { tagId } = ids();
    const id = Number(
      periodicMovementService.create(baseFields({ day: 15 }), [tagId], { month: MARCH }),
    );
    expect(instances(id)).toEqual([
      [2, 15, false],
      [3, 15, false],
      [4, 15, false],
      [5, 15, false],
    ]);
    const t = periodicMovementService.getById(id)!;
    expect([t.startMonth, t.lastCreatedMonth]).toEqual([MARCH, { year: 2026, month: 5 }]);
    const [first] = movementRepository.getByTemplate(id);
    expect(tagRepository.getTagsForMovement(first.id).map((tag) => tag.id)).toEqual([tagId]);
    periodicMovementService.generateDueForAll();
    expect(instances(id)).toHaveLength(4);
  });

  it("leaves this month's for later if its day hasn't come, and uses a short month's last day", () => {
    const id = Number(
      periodicMovementService.create(baseFields({ day: 31 }), [], { month: MARCH }),
    );
    expect(instances(id)).toEqual([
      [2, 31, false],
      [3, 30, false],
      [4, 31, false],
    ]);
    jest.setSystemTime(new Date(2026, 5, 30));
    periodicMovementService.generateDueForAll();
    expect(instances(id)[3]).toEqual([5, 30, true]);
  });

  it('creates nothing at once if it starts this month', () => {
    const june = { year: 2026, month: 5 };
    const id = Number(periodicMovementService.create(baseFields({ day: 1 }), [], { month: june }));
    expect(instances(id)).toEqual([]);
    periodicMovementService.generateDueForAll();
    expect(instances(id)).toEqual([[5, 1, true]]);
  });

  it('is refused whole by an earlier tentative movement, unless asked for tentative ones', () => {
    const waiting = other(3, true);
    const stored = () => [periodicMovementService.getAll(), movementService.getAll()];
    const before = stored();
    const create = (asTentative?: boolean) =>
      periodicMovementService.create(baseFields(), [], { month: MARCH, asTentative });
    expect(() => create()).toThrow(
      `MOVEMENT_TENTATIVE_NOT_LAST Movement.date="2026-06-10", Movement.id=${waiting}`,
    );
    expect(stored()).toEqual(before);

    expect(instances(Number(create(true)))).toEqual([
      [2, 10, false],
      [3, 10, true],
      [4, 10, true],
      [5, 10, true],
    ]);
  });

  it('creates tentative ones only from the first tentative month on, so the others still take confirmed ones', () => {
    other(3, false);
    other(4, false);
    other(4, true);
    const id = Number(
      periodicMovementService.create(baseFields(), [], { month: MARCH, asTentative: true }),
    );
    expect(instances(id)).toEqual([
      [2, 10, false],
      [3, 10, false],
      [4, 10, true],
      [5, 10, true],
    ]);
    expect(() => other(4, false)).not.toThrow();
  });

  it("isn't refused by a tentative movement in the last month it creates", () => {
    other(5, true);
    const id = Number(periodicMovementService.create(baseFields(), [], { month: MARCH }));
    expect(instances(id)).toHaveLength(4);
  });

  it("isn't allowed in a later month, on create or update, nor by the database", () => {
    const july = { year: 2026, month: 6 };
    const refused =
      'FIELD_INVALID PeriodicMovement.startMonth="{\\"year\\":2026,\\"month\\":6}" (this month or an earlier one)';
    expect(() => periodicMovementService.create(baseFields(), [], { month: july })).toThrow(
      refused,
    );
    const id = Number(periodicMovementService.create(baseFields()));
    const t = periodicMovementService.getById(id)!;
    expect(() => periodicMovementService.update({ ...t, startMonth: july })).toThrow(refused);
    // SQLite's clock is the real one, so a year that is later in both.
    expect(
      refusal(() =>
        run(
          'UPDATE periodic_movements SET start_year = ?, start_month = ? WHERE id = ?',
          2126,
          0,
          id,
        ),
      ),
    ).toEqual({
      code: AppErrorCode.FIELD_INVALID,
      details: [{ entity: 'PeriodicMovement', field: 'startMonth' }],
    });
  });

  it('is checked against the account and its envelopes', () => {
    const accountId = createAccount('New', undefined, 0, new Date(2026, 2, 11));
    const { id: envelopeId } = DatabaseService.getInstance()
      .db.prepare('SELECT id FROM envelopes WHERE account_id = ?')
      .get(accountId) as { id: number };
    const create = (month: YearMonth) =>
      periodicMovementService.create(baseFields({ accountId, envelopeId }), [], { month });
    expect(() => create(MARCH)).toThrow('DATE_BEFORE_START PeriodicMovement.startMonth');
    expect(instances(Number(create({ year: 2026, month: 3 })))).toHaveLength(3);
  });

  it.each([false, true])('gets the balances right over several months (tentative: %s)', (asT) => {
    const accountId = createAccount('Balances');
    const { id: envelopeId } = DatabaseService.getInstance()
      .db.prepare('SELECT id FROM envelopes WHERE account_id = ?')
      .get(accountId) as { id: number };
    // March already has a movement: creating another leaves changes in it that April has to count (KI-1).
    other(2, asT, { accountId, envelopeId });
    periodSummaryService.getAll();
    periodicMovementService.create(baseFields({ accountId, envelopeId }), [], {
      month: MARCH,
      asTentative: asT,
    });
    const balances = periodSummaryService
      .getAll()
      .filter((p) => p.accountId === accountId && p.envelopeId === envelopeId)
      .sort((a, b) => a.month - b.month)
      .map((p) => p.endingBalanceCents);
    expect(balances).toEqual([-5100, -10100, -15100, -20100]);
  });
});

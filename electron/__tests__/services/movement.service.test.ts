import { describe, it, expect, beforeAll, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-movement');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { defaultAccountId } from '../helpers/default-account';
import { movementService } from '../../services/movement.service';
import { movementRepository } from '../../repository/movement-repository.service';
import { refusal, run } from '../helpers/refusal';
import { Movement } from '@shared/domain';
import { AppErrorCode } from '@shared/error-codes';
import type { TextMatchCondition, TextMatchField } from '@shared/types';
import { createAccount } from '../helpers/create';

/** A single-envelope allocation `{ envelopeId → amount }` — the normal (non-split) case. */
const one = (envelopeId: number, amount: number) => new Map([[envelopeId, amount]]);

describe('MovementService — validation and CRUD', () => {
  beforeAll(() => {
    resetTestDb();
  });

  beforeEach(() => {
    resetTestDb();
  });

  // ── Validation guards ──────────────────────────────────────────────────────

  it('create throws FIELD_REQUIRED for empty name', () => {
    expect(() =>
      movementService.create(
        defaultAccountId(),
        '',
        null,
        1000,
        true,
        new Date(),
        1,
        one(1, 1000),
        null,
      ),
    ).toThrow('FIELD_REQUIRED Movement.name');
  });

  it('create throws FIELD_INVALID for negative cents', () => {
    expect(() =>
      movementService.create(
        defaultAccountId(),
        'Test',
        null,
        -100,
        true,
        new Date(),
        1,
        one(1, 100),
        null,
      ),
    ).toThrow('FIELD_INVALID Movement.quantityCents=-100 (a whole number of cents, at least 1)');
  });

  it('create throws FIELD_INVALID for non-integer cents', () => {
    expect(() =>
      movementService.create(
        defaultAccountId(),
        'Test',
        null,
        10.5,
        true,
        new Date(),
        1,
        one(1, 10),
        null,
      ),
    ).toThrow('FIELD_INVALID Movement.quantityCents=10.5');
  });

  it('create throws FIELD_INVALID for invalid date', () => {
    expect(() =>
      movementService.create(
        defaultAccountId(),
        'Test',
        null,
        1000,
        true,
        new Date('invalid'),
        1,
        one(1, 1000),
        null,
      ),
    ).toThrow(/^FIELD_INVALID Movement\.date=.*\(a valid date\)/);
  });

  it('create throws REFERENCE_INVALID for category 0', () => {
    expect(() =>
      movementService.create(
        defaultAccountId(),
        'Test',
        null,
        1000,
        true,
        new Date(),
        0,
        one(1, 1000),
        null,
      ),
    ).toThrow('REFERENCE_INVALID Movement.categoryId=0, Category');
  });

  it('create throws FIELD_REQUIRED for an empty allocation map', () => {
    expect(() =>
      movementService.create(
        defaultAccountId(),
        'Test',
        null,
        1000,
        true,
        new Date(),
        1,
        new Map(),
        null,
      ),
    ).toThrow('FIELD_REQUIRED Movement.envelopeIdMap');
  });

  // ── Happy path ─────────────────────────────────────────────────────────────

  it('create returns a positive id on success', () => {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number } | undefined)?.id ??
        1,
    );
    const envId = Number(
      (db.prepare('SELECT id FROM envelopes LIMIT 1').get() as { id: number } | undefined)?.id ?? 1,
    );

    const id = movementService.create(
      defaultAccountId(),
      'Rent',
      'Monthly rent',
      50000,
      false,
      new Date('2024-01-01'),
      catId,
      one(envId, 50000),
      null,
    );
    expect(Number(id)).toBeGreaterThan(0);
  });

  it('persists the anomalous flag on create and on update (user-owned, unlike tentative)', () => {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
    );
    const envId = Number(
      (db.prepare('SELECT id FROM envelopes LIMIT 1').get() as { id: number }).id,
    );

    const id = Number(
      movementService.create(
        defaultAccountId(),
        'Laptop',
        null,
        150000,
        false,
        new Date('2024-07-01'),
        catId,
        one(envId, 150000),
        null,
        true,
      ),
    );
    expect(movementService.getById(id)?.isAnomalous).toBe(true);

    // Editing the flag off must persist — updateMovement writes is_anomalous.
    movementService.update(Movement.from({ ...movementService.getById(id)!, isAnomalous: false }));
    expect(movementService.getById(id)?.isAnomalous).toBe(false);
  });

  // ── update ─────────────────────────────────────────────────────────────────

  it('update throws FIELD_REQUIRED for a blank name', () => {
    const db = DatabaseService.getInstance().db;
    const row = db.prepare('SELECT * FROM movements LIMIT 1').get() as { id: number } | undefined;
    if (!row) return;
    expect(() =>
      movementService.update(
        Movement.from({
          id: row.id,
          accountId: 1,
          name: '  ',
          concept: null,
          quantityCents: 100,
          isPositive: true,
          date: new Date(),
          categoryId: 1,
          envelopeIdMap: one(1, 100),
          additionalNotes: null,
          templateId: null,
          isTentative: false,
          isAnomalous: false,
          parentId: null,
        }),
      ),
    ).toThrow('FIELD_REQUIRED Movement.name');
  });

  // ── delete ─────────────────────────────────────────────────────────────────

  it('delete returns true for existing movement', () => {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number } | undefined)?.id ??
        1,
    );
    const envId = Number(
      (db.prepare('SELECT id FROM envelopes LIMIT 1').get() as { id: number } | undefined)?.id ?? 1,
    );
    const id = Number(
      movementService.create(
        defaultAccountId(),
        'Temp',
        null,
        100,
        true,
        new Date('2024-01-01'),
        catId,
        one(envId, 100),
        null,
      ),
    );
    expect(movementService.delete(id)).toBe(true);
  });

  it('delete throws NOT_FOUND for a non-existent id', () => {
    expect(() => movementService.delete(999999)).toThrow('NOT_FOUND Movement.id=999999');
  });

  // ── getAll ─────────────────────────────────────────────────────────────────

  it('getAll returns an array', () => {
    const result = movementService.getAll();
    expect(Array.isArray(result)).toBe(true);
  });

  it('getAll filters by isPositive', () => {
    const expenses = movementService.getAll({ isPositive: false });
    expect(expenses.every((m) => !m.isPositive)).toBe(true);
  });

  // ── deleteMany ─────────────────────────────────────────────────────────────

  it('deleteMany removes all listed ids and returns the count', () => {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
    );
    const envId = Number(
      (db.prepare('SELECT id FROM envelopes LIMIT 1').get() as { id: number }).id,
    );
    const ids = [
      Number(
        movementService.create(
          defaultAccountId(),
          'Bulk A',
          null,
          100,
          true,
          new Date('2024-02-01'),
          catId,
          one(envId, 100),
          null,
        ),
      ),
      Number(
        movementService.create(
          defaultAccountId(),
          'Bulk B',
          null,
          200,
          true,
          new Date('2024-02-02'),
          catId,
          one(envId, 200),
          null,
        ),
      ),
      Number(
        movementService.create(
          defaultAccountId(),
          'Bulk C',
          null,
          300,
          true,
          new Date('2024-02-03'),
          catId,
          one(envId, 300),
          null,
        ),
      ),
    ];
    const deleted = movementService.deleteMany(ids);
    expect(deleted).toBe(3);
    const remaining = db
      .prepare(`SELECT COUNT(*) AS n FROM movements WHERE id IN (${ids.join(',')})`)
      .get() as { n: number };
    expect(remaining.n).toBe(0);
  });

  it('deleteMany returns 0 for empty input', () => {
    expect(movementService.deleteMany([])).toBe(0);
  });

  it('deleteMany rejects non-integer/non-positive ids', () => {
    expect(() => movementService.deleteMany([1, 0])).toThrow(AppErrorCode.ID_INVALID);
    expect(() => movementService.deleteMany([1, -3])).toThrow('ID_INVALID Movement.id=-3');
  });

  // ── suggestNames ───────────────────────────────────────────────────────────

  it('suggestNames returns prefix-matching distinct names', () => {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
    );
    const envId = Number(
      (db.prepare('SELECT id FROM envelopes LIMIT 1').get() as { id: number }).id,
    );
    movementService.create(
      defaultAccountId(),
      'Ahorramas',
      null,
      100,
      false,
      new Date('2024-03-01'),
      catId,
      one(envId, 100),
      null,
    );
    movementService.create(
      defaultAccountId(),
      'Ahorro vivienda',
      null,
      100,
      false,
      new Date('2024-03-02'),
      catId,
      one(envId, 100),
      null,
    );
    const results = movementService.suggestNames('Ahor');
    expect(results).toEqual(expect.arrayContaining(['Ahorramas', 'Ahorro vivienda']));
  });

  it('suggestNames returns [] for empty prefix', () => {
    expect(movementService.suggestNames('')).toEqual([]);
    expect(movementService.suggestNames('   ')).toEqual([]);
  });
});

describe('MovementService — split across envelopes (CU3)', () => {
  beforeEach(() => {
    resetTestDb();
  });

  /** Category + two distinct envelope ids from the seed. */
  function refs() {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
    );
    const envs = db.prepare('SELECT id FROM envelopes ORDER BY id LIMIT 2').all() as {
      id: number;
    }[];
    return { catId, envId: envs[0].id, envId2: envs[1].id };
  }

  const splitId = () => {
    const { catId, envId, envId2 } = refs();
    return {
      envId,
      envId2,
      id: Number(
        movementService.create(
          defaultAccountId(),
          'Salary',
          null,
          2000,
          true,
          new Date('2024-05-01'),
          catId,
          new Map([
            [envId, 1500],
            [envId2, 500],
          ]),
          null,
        ),
      ),
    };
  };

  it('persists a split and hydrates envelopeIdMap on read', () => {
    const { id, envId, envId2 } = splitId();
    const stored = movementService.getById(id)!;
    expect(stored.envelopeIdMap.size).toBe(2);
    expect(stored.envelopeIdMap.get(envId)).toBe(1500);
    expect(stored.envelopeIdMap.get(envId2)).toBe(500);
  });

  it('rejects a split whose shares do not sum to the total', () => {
    const { catId, envId, envId2 } = refs();
    expect(() =>
      movementService.create(
        defaultAccountId(),
        'Bad',
        null,
        2000,
        true,
        new Date('2024-05-01'),
        catId,
        new Map([
          [envId, 1500],
          [envId2, 400],
        ]),
        null,
      ),
    ).toThrow(AppErrorCode.SPLIT_SUM_MISMATCH);
  });

  it('rejects a split with a non-positive share', () => {
    const { catId, envId, envId2 } = refs();
    expect(() =>
      movementService.create(
        defaultAccountId(),
        'Bad',
        null,
        2000,
        true,
        new Date('2024-05-01'),
        catId,
        new Map([
          [envId, 2000],
          [envId2, 0],
        ]),
        null,
      ),
    ).toThrow('FIELD_INVALID Movement.envelopeIdMap=0');
  });

  it('returns the split under each envelope with its partial amount', () => {
    const { id, envId, envId2 } = splitId();
    const inEnv1 = movementService.getAll({ envelopeIds: [envId] });
    const inEnv2 = movementService.getAll({ envelopeIds: [envId2] });
    expect(inEnv1.find((m) => m.id === id)?.envelopeIdMap.get(envId)).toBe(1500);
    expect(inEnv2.find((m) => m.id === id)?.envelopeIdMap.get(envId2)).toBe(500);
  });

  it("lists the movements with any of the filter's envelopes, a split only once", () => {
    const { id, envId, envId2 } = splitId();
    const ids = (envelopeIds: number[]) =>
      movementService.getAll({ envelopeIds }).filter((m) => m.id === id).length;
    expect(ids([envId, envId2])).toBe(1);
    expect(ids([envId2, 9999])).toBe(1);
    expect(ids([9999])).toBe(0);
    expect(movementService.getAll({ envelopeIds: [] })).toEqual([]);
  });

  it("lists the movements in any of the filter's categories", () => {
    const { id, envId } = splitId();
    const [cat1, cat2] = (
      DatabaseService.getInstance().db.prepare('SELECT id FROM categories LIMIT 2').all() as {
        id: number;
      }[]
    ).map((c) => c.id);
    const other = Number(
      movementService.create(
        defaultAccountId(),
        'Other category',
        null,
        100,
        false,
        new Date('2024-05-02'),
        cat2,
        one(envId, 100),
        null,
      ),
    );
    const listed = (categoryIds: number[]) =>
      movementService
        .getAll({ categoryIds })
        .map((m) => m.id)
        .filter((m) => m === id || m === other);
    expect(listed([cat1])).toEqual([id]);
    expect(listed([cat1, cat2])).toEqual([id, other]);
    expect(movementService.getAll({ categoryIds: [] })).toEqual([]);
  });

  it('compares the text without case or accents, in every condition', () => {
    const { catId, envId } = refs();
    const id = Number(
      movementService.create(
        defaultAccountId(),
        'Café ÑANDÚ 100%',
        null,
        100,
        false,
        new Date('2024-05-02'),
        catId,
        one(envId, 100),
        'Año nuevo',
      ),
    );
    const found = (query: string, condition: TextMatchCondition, field: TextMatchField = 'name') =>
      movementService.getAll({ text: { query, condition, field } }).some((m) => m.id === id);
    expect(found('cafe nandu 100%', 'exact')).toBe(true);
    expect(found('cafe', 'exact')).toBe(false);
    expect(found('ñandu', 'contains')).toBe(true);
    expect(found('CAFÉ', 'startsWith')).toBe(true);
    expect(found('Ú 100%', 'endsWith')).toBe(true);
    expect(found('ano', 'contains')).toBe(false);
    expect(found('ano', 'contains', 'all')).toBe(true);
    expect(found('c_fe', 'contains')).toBe(false);
  });

  it('update replaces the split allocation (re-split to a single envelope)', () => {
    const { id, envId } = splitId();
    const stored = movementService.getById(id)!;
    movementService.update(Movement.from({ ...stored, envelopeIdMap: new Map([[envId, 2000]]) }));
    const after = movementService.getById(id)!;
    expect(after.envelopeIdMap.size).toBe(1);
    expect(after.envelopeIdMap.get(envId)).toBe(2000);
  });

  it('delete removes the movement and its allocation rows', () => {
    const db = DatabaseService.getInstance().db;
    const { id } = splitId();
    expect(movementService.delete(id)).toBe(true);
    const rows = db
      .prepare('SELECT COUNT(*) AS n FROM movement_envelopes WHERE movement_id = ?')
      .get(id) as { n: number };
    expect(rows.n).toBe(0);
  });
});

describe('MovementService — tentative instances, confirm and the previous-month guard', () => {
  beforeEach(() => {
    resetTestDb();
  });

  function refs() {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
    );
    const envId = Number(
      (db.prepare('SELECT id FROM envelopes LIMIT 1').get() as { id: number }).id,
    );
    return { catId, envId };
  }

  it('confirm clears the tentative flag', () => {
    const { catId, envId } = refs();
    const id = Number(
      movementService.create(
        defaultAccountId(),
        'Salary',
        null,
        1000,
        true,
        new Date('2024-06-10'),
        catId,
        one(envId, 1000),
        null,
        false,
        null,
        true,
      ),
    );
    expect(movementService.getById(id)?.isTentative).toBe(true);
    expect(movementService.confirm(id)).toBe(true);
    expect(movementService.getById(id)?.isTentative).toBe(false);
  });

  it('confirm throws MOVEMENT_NOT_TENTATIVE for an already-confirmed movement', () => {
    const { catId, envId } = refs();
    const id = Number(
      movementService.create(
        defaultAccountId(),
        'Manual',
        null,
        1000,
        false,
        new Date('2024-06-10'),
        catId,
        one(envId, 1000),
        null,
      ),
    );
    expect(() => movementService.confirm(id)).toThrow(AppErrorCode.MOVEMENT_NOT_TENTATIVE);
  });

  it('a tentative creation is exempt from the previous-month guard', () => {
    const { catId, envId } = refs();
    movementService.create(
      defaultAccountId(),
      'Mar',
      null,
      1000,
      false,
      new Date('2024-03-10'),
      catId,
      one(envId, 1000),
      null,
      false,
      1,
      true,
    );
    // April tentative is allowed even though March is still tentative
    const id = Number(
      movementService.create(
        defaultAccountId(),
        'Apr',
        null,
        1000,
        false,
        new Date('2024-04-10'),
        catId,
        one(envId, 1000),
        null,
        false,
        null,
        true,
      ),
    );
    expect(id).toBeGreaterThan(0);
  });

  it('a confirmed creation is blocked when the previous month has a tentative', () => {
    const { catId, envId } = refs();
    movementService.create(
      defaultAccountId(),
      'Mar',
      null,
      1000,
      false,
      new Date('2024-03-10'),
      catId,
      one(envId, 1000),
      null,
      false,
      1,
      true,
    );
    expect(() =>
      movementService.create(
        defaultAccountId(),
        'Apr',
        null,
        1000,
        false,
        new Date('2024-04-10'),
        catId,
        one(envId, 1000),
        null,
      ),
    ).toThrow(AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST);
  });

  it('confirm is blocked out of order, then allowed once the earlier month is clean', () => {
    const { catId, envId } = refs();
    const mar = Number(
      movementService.create(
        defaultAccountId(),
        'Mar',
        null,
        1000,
        false,
        new Date('2024-03-10'),
        catId,
        one(envId, 1000),
        null,
        false,
        null,
        true,
      ),
    );
    const apr = Number(
      movementService.create(
        defaultAccountId(),
        'Apr',
        null,
        1000,
        false,
        new Date('2024-04-10'),
        catId,
        one(envId, 1000),
        null,
        false,
        null,
        true,
      ),
    );
    // April cannot be confirmed while March is still tentative
    expect(() => movementService.confirm(apr)).toThrow(AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST);
    // confirm March first (its previous month is clean), then April succeeds
    expect(movementService.confirm(mar)).toBe(true);
    expect(movementService.confirm(apr)).toBe(true);
  });
});

describe('MovementService — the rules (docs/functional/backend/rules.md, Movement)', () => {
  beforeEach(() => resetTestDb());

  const db = () => DatabaseService.getInstance().db;
  const catId = () =>
    Number((db().prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id);
  const envOf = (accountId: number) =>
    (
      db().prepare('SELECT id FROM envelopes WHERE account_id = ? LIMIT 1').get(accountId) as {
        id: number;
      }
    ).id;
  const create = (
    accountId: number,
    envelopeId: number,
    date: string,
    isTentative = false,
    amount = 1000,
  ) =>
    Number(
      movementService.create(
        accountId,
        'Rule',
        null,
        amount,
        false,
        new Date(date),
        catId(),
        one(envelopeId, amount),
        null,
        false,
        null,
        isTentative,
      ),
    );

  it("refuses an envelope from another account than the movement's", () => {
    const acc = defaultAccountId();
    const other = Number(createAccount('Other'));
    expect(() => create(acc, envOf(other), '2024-03-10')).toThrow(
      `REFERENCE_CROSS_ACCOUNT Movement.accountId=${acc}, Envelope.accountId=${other}`,
    );
    // Booked on the envelope's own account, it's fine (decision 2: the request names the account).
    expect(create(other, envOf(other), '2024-03-10')).toBeGreaterThan(0);
  });

  it('refuses an account, category or envelope that does not exist', () => {
    const acc = defaultAccountId();
    expect(() => create(9999, envOf(acc), '2024-03-10')).toThrow(
      'REFERENCE_INVALID Movement.accountId=9999, Account',
    );
    expect(() => create(acc, 9999, '2024-03-10')).toThrow(
      'REFERENCE_INVALID Movement.envelopeIdMap=9999, Envelope',
    );
    expect(() =>
      movementService.create(
        acc,
        'X',
        null,
        10,
        false,
        new Date(),
        9999,
        one(envOf(acc), 10),
        null,
      ),
    ).toThrow('REFERENCE_INVALID Movement.categoryId=9999, Category');
  });

  it('the tentative suffix covers every earlier month, not just the previous one', () => {
    const acc = defaultAccountId();
    const env = envOf(acc);
    create(acc, env, '2024-01-10', true); // January tentative, February empty
    expect(() => create(acc, env, '2024-03-10')).toThrow(
      /^MOVEMENT_TENTATIVE_NOT_LAST Movement\.date="2024-03-10", Movement\.id=\d+/,
    );
    // The same month as the tentative is fine.
    expect(create(acc, env, '2024-01-20')).toBeGreaterThan(0);
  });

  it('update checks existence, the category, the template and the tentative rules', () => {
    const acc = defaultAccountId();
    const env = envOf(acc);
    const id = create(acc, env, '2024-01-10');
    const stored = () => Movement.from(movementService.getById(id)!);
    const with_ = (patch: Partial<Movement>) => Object.assign(stored(), patch) as Movement;

    expect(() => movementService.update(with_({ id: 999999 }))).toThrow(
      'NOT_FOUND Movement.id=999999',
    );
    expect(() => movementService.update(with_({ categoryId: 9999 }))).toThrow(
      'REFERENCE_INVALID Movement.categoryId=9999, Category',
    );
    expect(() => movementService.update(with_({ templateId: 5 }))).toThrow(
      'FIELD_FINAL Movement.templateId=5',
    );
    expect(() => movementService.update(with_({ isTentative: true }))).toThrow(
      `MOVEMENT_NOT_TENTATIVE Movement.id=${id}`,
    );

    const tentative = create(acc, env, '2024-02-10', true);
    expect(() =>
      movementService.update(
        Object.assign(Movement.from(movementService.getById(tentative)!), { isTentative: false }),
      ),
    ).toThrow('FIELD_FINAL Movement.isTentative=false');
    // Moving the confirmed one past the tentative's month breaks the suffix.
    expect(() => movementService.update(with_({ date: new Date('2024-03-05') }))).toThrow(
      AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST,
    );
  });

  it('the repository re-checks the allocations it wrote', () => {
    const acc = defaultAccountId();
    const env = envOf(acc);
    const base = Movement.from(movementService.getById(create(acc, env, '2024-01-10'))!);
    const { id: _id, ...fields } = { ...base, envelopeIdMap: one(env, 999) };
    expect(() => movementRepository.insertMovement(fields)).toThrow(
      /^SPLIT_SUM_MISMATCH Movement\.id=\d+, Movement\.quantityCents=1000 \(999\)/,
    );
    expect(() =>
      movementRepository.insertMovement({ ...fields, envelopeIdMap: new Map() }),
    ).toThrow('FIELD_REQUIRED Movement.envelopeIdMap');
  });

  describe('the database (raw writes)', () => {
    const insert = (accountId: number, date: string, tentative: 0 | 1) =>
      run(
        `INSERT INTO movements (account_id, name, quantity_cents, isPositive, date, category_id, is_tentative)
         VALUES (?, 'Raw', 100, 0, ?, ?, ?)`,
        accountId,
        date,
        catId(),
        tentative,
      );

    it('refuses a bad name, amount, date or boolean through named CHECKs', () => {
      const acc = defaultAccountId();
      const bad: [string, string][] = [
        [`name = '  '`, 'name'],
        ['quantity_cents = 0', 'quantityCents'],
        ['quantity_cents = 1.5', 'quantityCents'],
        [`date = '2024-02-30'`, 'date'],
        ['isPositive = 2', 'isPositive'],
        ['is_anomalous = 2', 'isAnomalous'],
      ];
      const id = Number(insert(acc, '2024-01-10', 0).lastInsertRowid);
      for (const [set, field] of bad) {
        const expected =
          field === 'name' ? AppErrorCode.FIELD_REQUIRED : AppErrorCode.FIELD_INVALID;
        expect(refusal(() => run(`UPDATE movements SET ${set} WHERE id = ?`, id))).toEqual({
          code: expected,
          details: [{ entity: 'Movement', field }],
        });
      }
    });

    it('refuses is_tentative going back to 1, and a confirmed row after a tentative month', () => {
      const acc = defaultAccountId();
      const confirmed = Number(insert(acc, '2024-01-10', 0).lastInsertRowid);
      expect(
        refusal(() => run('UPDATE movements SET is_tentative = 1 WHERE id = ?', confirmed)),
      ).toEqual({
        code: AppErrorCode.MOVEMENT_NOT_TENTATIVE,
        details: [{ entity: 'Movement', field: 'isTentative' }],
      });
      insert(acc, '2024-02-10', 1);
      expect(refusal(() => insert(acc, '2024-04-01', 0))).toEqual({
        code: AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST,
        details: [{ entity: 'Movement', field: 'date' }],
      });
      expect(
        refusal(() => run(`UPDATE movements SET date = '2024-03-01' WHERE id = ?`, confirmed)),
      ).toEqual({
        code: AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST,
        details: [{ entity: 'Movement', field: 'date' }],
      });
    });

    it("refuses an allocation to another account's envelope, or of a bad amount", () => {
      const acc = defaultAccountId();
      const other = Number(createAccount('Other'));
      const id = Number(insert(acc, '2024-01-10', 0).lastInsertRowid);
      expect(
        refusal(() => run('INSERT INTO movement_envelopes VALUES (?, ?, 100)', id, envOf(other))),
      ).toEqual({
        code: AppErrorCode.REFERENCE_CROSS_ACCOUNT,
        details: [{ entity: 'Movement', field: 'envelopeIdMap' }],
      });
      expect(
        refusal(() => run('INSERT INTO movement_envelopes VALUES (?, ?, 0)', id, envOf(acc))),
      ).toEqual({
        code: AppErrorCode.FIELD_INVALID,
        details: [{ entity: 'Movement', field: 'envelopeIdMap' }],
      });
    });
  });
});

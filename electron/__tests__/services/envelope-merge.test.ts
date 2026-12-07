import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-envelope-merge');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { envelopeService } from '../../services/envelope.service';
import { movementService } from '../../services/movement.service';
import { transferService } from '../../services/transfer.service';
import { accountService } from '../../services/account.service';
import { envelopeRepository } from '../../repository/envelope-repository.service';
import { AppErrorCode } from '@shared/error-codes';
import { refusal, run } from '../helpers/refusal';
import { createAccount, createEnvelope } from '../helpers/create';

const db = () => DatabaseService.getInstance().db;
const categoryId = () =>
  (db().prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id;

/** A fresh account, its default and two more envelopes. */
function setup(startingBalance = 0) {
  const acc = createAccount(`Acc ${Math.random()}`, undefined, startingBalance);
  const def = envelopeRepository.getDefaultForAccount(acc)!;
  const a = Number(createEnvelope('A', acc));
  const b = Number(createEnvelope('B', acc));
  return { acc, def, a, b };
}

function expense(
  acc: number,
  amount: number,
  split: [number, number][],
  date = new Date(2026, 3, 9),
) {
  return Number(
    movementService.create(
      acc,
      'Spend',
      null,
      amount,
      false,
      date,
      categoryId(),
      new Map(split),
      null,
    ),
  );
}

function allocations(movementId: number): Record<number, number> {
  const rows = db()
    .prepare(
      'SELECT envelope_id AS e, amount_cents AS c FROM movement_envelopes WHERE movement_id = ?',
    )
    .all(movementId) as { e: number; c: number }[];
  return Object.fromEntries(rows.map((r) => [r.e, r.c]));
}

describe('EnvelopeService — merge', () => {
  beforeEach(() => resetTestDb());

  it('moves allocations to B, adding amounts where a movement has both', () => {
    const { acc, a, b } = setup();
    const onlyA = expense(acc, 500, [[a, 500]]);
    const both = expense(acc, 900, [
      [a, 600],
      [b, 300],
    ]);
    expect(envelopeService.merge(a, b)).toBe(true);
    expect(allocations(onlyA)).toEqual({ [b]: 500 });
    expect(allocations(both)).toEqual({ [b]: 900 });
    expect(envelopeService.getById(a)).toBeUndefined();
  });

  it('moves periodic allocations to B, adding amounts where a template has both', () => {
    const { acc, a, b } = setup();
    run(
      `INSERT INTO periodic_movements (account_id, name, quantity_cents, isPositive, day_of_month, category_id, start_year, start_month)
       VALUES (?, 'Rent', 1000, 0, 5, ?, 2026, 3)`,
      acc,
      categoryId(),
    );
    const p = (
      db().prepare(`SELECT id FROM periodic_movements WHERE name = 'Rent'`).get() as {
        id: number;
      }
    ).id;
    run(`INSERT INTO periodic_movement_envelopes VALUES (?, ?, 700), (?, ?, 300)`, p, a, p, b);
    envelopeService.merge(a, b);
    expect(
      db()
        .prepare(
          'SELECT envelope_id AS e, amount_cents AS c FROM periodic_movement_envelopes WHERE periodic_movement_id = ?',
        )
        .all(p),
    ).toEqual([{ e: b, c: 1000 }]);
  });

  it('adds starting balance, budget and savings cap (null if either is null)', () => {
    const acc = accountService.create('Sums', new Date(2000, 0, 1), 1000, [
      { name: 'Main', startingBalance: 100 },
      { name: 'A', startingBalance: 600 },
      { name: 'B', startingBalance: 300 },
    ]);
    const a = envelopeRepository.getIdByName(acc, 'A')!;
    const b = envelopeRepository.getIdByName(acc, 'B')!;
    run('UPDATE envelopes SET budget_cents = 50, max_savings_cents = 70 WHERE id = ?', a);
    run('UPDATE envelopes SET budget_cents = 20, max_savings_cents = NULL WHERE id = ?', b);
    envelopeService.merge(a, b);
    const merged = envelopeService.getById(b)!;
    expect(merged.startingBalance).toBe(900);
    expect(merged.budgetCents).toBe(70);
    expect(merged.maxSavingsCents).toBeNull();
  });

  it('deletes the transfers between A and B and repoints the rest', () => {
    const { def, a, b } = setup();
    const date = new Date(2026, 3, 10);
    const between = Number(transferService.create(a, b, 100, date));
    const back = Number(transferService.create(b, a, 50, date));
    const fromA = Number(transferService.create(a, def, 30, date));
    const toA = Number(transferService.create(def, a, 20, date));
    envelopeService.merge(a, b);
    const rows = db()
      .prepare(
        'SELECT id, from_envelope_id AS f, to_envelope_id AS t FROM transfers WHERE id IN (?, ?, ?, ?) ORDER BY id',
      )
      .all(between, back, fromA, toA);
    expect(rows).toEqual([
      { id: fromA, f: b, t: def },
      { id: toA, f: def, t: b },
    ]);
  });

  it('repoints overflow targets: to A becomes B, B’s own to A becomes null', () => {
    const { acc, a, b } = setup();
    const c = Number(createEnvelope('C', acc, 0, null, 100, a));
    run('UPDATE envelopes SET overflows_to = ?, max_savings_cents = 10 WHERE id = ?', a, b);
    envelopeService.merge(a, b);
    expect(envelopeService.getById(c)!.overflowsTo).toBe(b);
    expect(envelopeService.getById(b)!.overflowsTo).toBeNull();
  });

  it('marks B’s summaries from A’s creation month MODIFIED and drops A’s', () => {
    const { acc, a, b } = setup();
    run(`UPDATE envelopes SET creation_date = '2026-03-15' WHERE id = ?`, a);
    expense(acc, 400, [[b, 400]], new Date(2026, 1, 5));
    expense(acc, 400, [[b, 400]], new Date(2026, 4, 5));
    expense(acc, 300, [[a, 300]], new Date(2026, 3, 5));
    run(`UPDATE period_summaries SET dirty_state = 'CLEAN'`);
    envelopeService.merge(a, b);
    const states = db()
      .prepare(
        'SELECT year, month, dirty_state AS s FROM period_summaries WHERE envelope_id = ? ORDER BY year, month',
      )
      .all(b) as { year: number; month: number; s: string }[];
    for (const r of states) {
      expect(r.s).toBe(r.year > 2026 || r.month >= 2 ? 'MODIFIED' : 'CLEAN');
    }
    expect(states.length).toBeGreaterThan(0);
    expect(
      db().prepare('SELECT COUNT(*) AS n FROM period_summaries WHERE envelope_id = ?').get(a),
    ).toEqual({ n: 0 });
  });

  it('leaves no write flag behind, even when it fails', () => {
    const { acc, a, b } = setup();
    expense(acc, 500, [[a, 500]]);
    envelopeService.merge(a, b);
    expect(db().prepare('SELECT COUNT(*) AS n FROM write_flags').get()).toEqual({ n: 0 });
  });

  it('can merge into the default (how an envelope in use goes away)', () => {
    const { acc, def, a } = setup();
    const m = expense(acc, 500, [[a, 500]]);
    envelopeService.merge(a, def);
    expect(allocations(m)).toEqual({ [def]: 500 });
  });

  it('refuses: NOT_FOUND, into itself, A the default, another account, B created after A', () => {
    const { acc, def, a, b } = setup();
    expect(() => envelopeService.merge(9999, b)).toThrow('NOT_FOUND Envelope.id=9999');
    expect(() => envelopeService.merge(a, 9999)).toThrow('NOT_FOUND Envelope.id=9999');
    expect(() => envelopeService.merge(a, a)).toThrow(`ENVELOPE_MERGE_INTO_SELF Envelope.id=${a}`);
    expect(() => envelopeService.merge(def, a)).toThrow(`DEFAULT_DELETE Envelope.id=${def}`);
    const other = createAccount('Other');
    const foreign = envelopeRepository.getDefaultForAccount(other)!;
    expect(() => envelopeService.merge(a, foreign)).toThrow(
      `REFERENCE_CROSS_ACCOUNT Envelope.accountId=${acc}, Envelope.accountId=${other}`,
    );
    run(`UPDATE envelopes SET creation_date = '2026-01-01' WHERE id = ?`, b);
    expect(() => envelopeService.merge(a, b)).toThrow(
      'DATE_BEFORE_START Envelope.creationDate="2000-01-01", Envelope.creationDate="2026-01-01"',
    );
  });
});

describe('EnvelopeService — delete an envelope in use', () => {
  beforeEach(() => resetTestDb());

  it('refuses one a movement, periodic movement or transfer links to', () => {
    const { acc, def, a } = setup();
    expense(acc, 500, [[a, 500]]);
    transferService.create(a, def, 100, new Date(2026, 3, 10));
    expect(() => envelopeService.delete(a)).toThrow(
      `ENVELOPE_IN_USE Envelope.id=${a} (1 movements, 0 periodic movements, 1 transfers)`,
    );
  });

  it('deletes one nothing links to, clearing the overflow targets that pointed at it', () => {
    const { acc, a } = setup();
    const c = Number(createEnvelope('C', acc, 0, null, 100, a));
    expect(envelopeService.delete(a)).toBe(true);
    expect(envelopeService.getById(c)!.overflowsTo).toBeNull();
  });

  it('the database refuses it too, but an account’s delete still takes its envelopes', () => {
    const { acc, def, a } = setup();
    transferService.create(a, def, 100, new Date(2026, 3, 10));
    expect(refusal(() => run('DELETE FROM envelopes WHERE id = ?', a))).toEqual({
      code: AppErrorCode.ENVELOPE_IN_USE,
      details: [{ entity: 'Envelope', field: 'id' }],
    });
    expect(accountService.delete(acc)).toBe(true);
    expect(envelopeService.getById(a)).toBeUndefined();
  });
});

describe('Database — the merge’s exceptions and the allocation update triggers', () => {
  beforeEach(() => resetTestDb());

  it('starting balances and transfer envelopes are FINAL unless the merge flag is set', () => {
    const { def, a, b } = setup();
    const t = Number(transferService.create(a, def, 100, new Date(2026, 3, 10)));
    expect(
      refusal(() => run('UPDATE envelopes SET starting_balance = 5 WHERE id = ?', a)).code,
    ).toBe(AppErrorCode.FIELD_FINAL);
    expect(
      refusal(() => run('UPDATE transfers SET from_envelope_id = ? WHERE id = ?', b, t)).code,
    ).toBe(AppErrorCode.FIELD_FINAL);
    expect(
      refusal(() => run('UPDATE transfers SET to_envelope_id = ? WHERE id = ?', b, t)).code,
    ).toBe(AppErrorCode.FIELD_FINAL);
  });

  it('a cancelable compound’s child can’t be repointed to another envelope', () => {
    const { acc, a, b } = setup();
    const m1 = expense(acc, 100, [[a, 100]]);
    const m2 = expense(acc, 100, [[a, 100]]);
    run(`INSERT INTO compound_movements (account_id, name, is_cancelable) VALUES (?, 'C', 1)`, acc);
    const c = (db().prepare('SELECT last_insert_rowid() AS id').get() as { id: number }).id;
    run('UPDATE movements SET parent_id = ? WHERE id IN (?, ?)', c, m1, m2);
    expect(
      refusal(() =>
        run('UPDATE movement_envelopes SET envelope_id = ? WHERE movement_id = ?', b, m1),
      ).code,
    ).toBe(AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE);
    // The merge repoints both, row by row: allowed.
    envelopeService.merge(a, b);
    expect(allocations(m1)).toEqual({ [b]: 100 });
    expect(allocations(m2)).toEqual({ [b]: 100 });
  });

  it('a compound child can’t take a second allocation by an update', () => {
    const { acc, a, b } = setup();
    const child = expense(acc, 100, [[a, 100]]);
    const other = expense(acc, 100, [[b, 100]]);
    run(`INSERT INTO compound_movements (account_id, name) VALUES (?, 'C')`, acc);
    const c = (db().prepare('SELECT last_insert_rowid() AS id').get() as { id: number }).id;
    run('UPDATE movements SET parent_id = ? WHERE id = ?', c, child);
    expect(
      refusal(() =>
        run('UPDATE movement_envelopes SET movement_id = ? WHERE movement_id = ?', child, other),
      ).code,
    ).toBe(AppErrorCode.COMPOUND_CHILD_SPLIT);
  });
});

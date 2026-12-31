import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-summaries-random');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { defaultAccountId } from '../helpers/default-account';
import { accountService } from '../../services/account.service';
import { compoundMovementService } from '../../services/compound-movement.service';
import { envelopeService } from '../../services/envelope.service';
import { movementService } from '../../services/movement.service';
import { periodSummaryService } from '../../services/period-summary.service';
import { transferService } from '../../services/transfer.service';
import { Movement, Period } from '@shared/domain';
import { AppErrorCode } from '@shared/error-codes';
import { CompoundMovementT, MovementT, PeriodSummaryT } from '@shared/types';

/**
 * Makes random changes (movements, groups, transfers) and after each one compares every stored
 * summary with the raw movements added up here, by hand. It finds the combinations nobody thought of.
 *
 * The changes come from a seed, so a failure always repeats. The message lists the last changes made.
 * To look further than the normal run: RANDOM_SEED=5 RANDOM_STEPS=2000 npx jest summaries-random
 */
const SEED = Number(process.env.RANDOM_SEED ?? 1);
const STEPS = Number(process.env.RANDOM_STEPS ?? 150);

const MONTHS = [6, 7, 8, 9]; // July to October 2026

/** Whole numbers from 0 to n - 1, always the same ones for a seed (mulberry32). */
function randomFrom(seed: number): (n: number) => number {
  let state = seed;
  return (n) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

const db = () => DatabaseService.getInstance().db;
const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth();
const where = (s: PeriodSummaryT) => `${s.envelopeName ?? 'account'} ${s.year}-${s.month + 1}`;

// ── What each summary should say ────────────────────────────────────────────────────────────────

type Figures = Record<string, number>;

/** What the movement takes from or adds to the envelope (null: the account), without its sign. */
const share = (m: MovementT, envelopeId: number | null) =>
  envelopeId == null ? m.quantityCents : (m.envelopeIdMap.get(envelopeId) ?? 0);

function addUp(movements: MovementT[], envelopeId: number | null): Figures {
  const sum = (list: MovementT[]) => list.reduce((total, m) => total + share(m, envelopeId), 0);
  const income = movements.filter((m) => m.isPositive);
  const expenses = movements.filter((m) => !m.isPositive);
  return {
    cashFlowCents: sum(income) - sum(expenses),
    totalIncomeCents: sum(income),
    totalExpenseCents: sum(expenses),
    movementCount: movements.length,
    incomeCount: income.length,
  };
}

const pick = (from: object, like: Figures): Figures =>
  Object.fromEntries(Object.keys(like).map((k) => [k, (from as Figures)[k]]));

/** The figures adjusted for groups, by period, with every summary made again from nothing. */
function adjustedFromScratch(): Map<string, string> {
  const result = new Map<string, string>();
  const undo = new Error('undo');
  try {
    db().transaction(() => {
      db().exec('DELETE FROM period_summaries');
      periodSummaryService.backfillPeriodSummaries();
      for (const s of periodSummaryService.getAll()) result.set(where(s), adjusted(s));
      throw undo;
    })();
  } catch (e) {
    if (e !== undo) throw e;
  }
  return result;
}
const adjusted = (s: PeriodSummaryT) =>
  JSON.stringify(
    [s.summaryCompoundAdjusted, s.summaryCompoundAdjustedWithoutAnomalies].map(
      (figures) => figures && Object.entries(figures).sort(), // the order they're stored in varies
    ),
  );

/** Brings every summary up to date, the oldest month first. In another order KI-1 gives wrong balances. */
function readInOrder(): void {
  const accountId = defaultAccountId();
  const owners = [null, ...envelopeService.getAll().map((e) => e.id)];
  for (const month of MONTHS)
    for (const id of owners)
      periodSummaryService.getByPeriod(new Period(accountId, id, 2026, month));
}

/** What's wrong in the stored summaries, a line each. */
function differences(): string[] {
  const wrong: string[] = [];
  const compare = (what: string, s: PeriodSummaryT, stored: unknown, expected: unknown) => {
    const [a, b] = [JSON.stringify(stored), JSON.stringify(expected)];
    if (a !== b) wrong.push(`${where(s)}, ${what}: ${a}, should be ${b}`);
  };
  const summaries = periodSummaryService.getAll();
  const movements = movementService.getAll();
  const transfers = transferService.getAll();
  const scratch = adjustedFromScratch();

  for (const s of summaries) {
    const id = s.envelopeId;
    const end = s.year * 12 + s.month;
    const own = movements.filter((m) => share(m, id) > 0);
    const inMonth = own.filter((m) => monthIndex(m.date) === end);
    const all = addUp(inMonth, id);
    compare('totals', s, pick(s, all), all);

    if (inMonth.some((m) => m.isAnomalous)) {
      const rest = addUp(
        inMonth.filter((m) => !m.isAnomalous),
        id,
      );
      const stored = s.summaryWithoutAnomalies;
      compare('without anomalies', s, stored && pick(stored, rest), rest);
    } else compare('without anomalies', s, s.summaryWithoutAnomalies, null);

    const net = (upTo: (month: number) => boolean) =>
      transfers
        .filter((t) => id != null && upTo(monthIndex(t.date)))
        .reduce(
          (total, t) =>
            total +
            (t.toEnvelopeId === id ? t.quantityCents : 0) -
            (t.fromEnvelopeId === id ? t.quantityCents : 0),
          0,
        );
    compare(
      'transfers',
      s,
      s.netTransfersCents,
      net((month) => month === end),
    );

    const owner = id == null ? accountService.getById(s.accountId) : envelopeService.getById(id);
    const before = own.filter((m) => monthIndex(m.date) <= end);
    compare(
      'balance',
      s,
      s.endingBalanceCents,
      owner!.startingBalance + addUp(before, id)['cashFlowCents'] + net((month) => month <= end),
    );

    if (scratch.has(where(s))) compare('groups', s, adjusted(s), scratch.get(where(s)));
  }

  // Every month with movements has its summary.
  const stored = new Set(summaries.map((s) => `${s.envelopeId}-${s.year * 12 + s.month}`));
  for (const m of movements)
    for (const id of [null, ...m.envelopeIdMap.keys()])
      if (!stored.has(`${id}-${monthIndex(m.date)}`)) wrong.push(`no summary: envelope ${id}`);
  return [...new Set(wrong)];
}

// ── The changes ─────────────────────────────────────────────────────────────────────────────────

/** The changes that leave a summary wrong today. The normal run leaves them out. */
const known = {
  /**
   * KI-1: a month is worked out while an earlier one is out of date. Either the movement opens a month,
   * or it's an income, whose new month is read at once to see if the envelope is over its cap.
   */
  move: (m: MovementT, date: Date) =>
    m.isPositive ||
    Movement.from({ ...m, date })
      .getPeriods()
      .some((p) => !periodSummaryService.checkExists(p)),
  /** KI-1 too, with a new movement of a group. */
  addToGroup: (date: Date, envelopeId: number) =>
    [null, envelopeId].some(
      (id) =>
        !periodSummaryService.checkExists(
          new Period(defaultAccountId(), id, date.getFullYear(), date.getMonth()),
        ),
    ),
  /** KI-32: its group would be left with only one, and dissolve. */
  deleteMovement: (m: MovementT) =>
    m.parentId != null && compoundMovementService.getChildren(m.parentId).length < 3,
  deleteGroup: (group: CompoundMovementT) => group.isCancelable,
};

/** Makes one random change and says which. '' if there was nothing to do it on. */
function change(random: (n: number) => number, avoidKnown: boolean): string {
  const any = <T>(list: T[]): T | undefined => list[random(list.length || 1)];
  const envelopes = envelopeService.getAll().map((e) => e.id);
  const envelope = any(envelopes)!;
  const date = new Date(2026, any(MONTHS)!, 1 + random(28));
  const amount = 100 + random(900);
  const categoryId = (db().prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id;
  const movements = movementService.getAll();
  const movement = any(movements);
  const free = movements.filter((m) => m.parentId == null).map((m) => m.id);
  const group = any(compoundMovementService.getAll());
  const settings = {
    isCancelable: random(2) === 0,
    isAnomalous: random(4) === 0,
    ownerMonth: any([null, 'yearly' as const, { year: 2026, month: any(MONTHS)! }]),
  };
  const newMovement = {
    name: 'New',
    concept: null,
    quantityCents: amount,
    isPositive: random(3) === 0,
    date,
    categoryId,
    envelopeIdMap: new Map([[envelope, amount]]),
    additionalNotes: null,
  };

  switch (random(11)) {
    case 0:
    case 1:
    case 2: {
      const other = any(envelopes)!;
      const split = random(4) === 0 && other !== envelope;
      const parts = split
        ? new Map([
            [envelope, 50],
            [other, amount - 50],
          ])
        : newMovement.envelopeIdMap;
      const { isPositive } = newMovement;
      const isAnomalous = random(5) === 0;
      movementService.create(
        defaultAccountId(),
        'Movement',
        null,
        amount,
        isPositive,
        date,
        categoryId,
        parts,
        null,
        isAnomalous,
      );
      return split ? 'create a split movement' : 'create a movement';
    }
    case 3: {
      if (!movement || (avoidKnown && known.move(movement, date))) return '';
      movementService.update(Movement.from({ ...movement, date }));
      return `move movement ${movement.id} to month ${date.getMonth() + 1}`;
    }
    case 4: {
      if (!movement || movement.envelopeIdMap.size > 1) return '';
      const envelopeIdMap = new Map([[[...movement.envelopeIdMap.keys()][0], amount]]);
      movementService.update(Movement.from({ ...movement, quantityCents: amount, envelopeIdMap }));
      return `change the amount of movement ${movement.id}`;
    }
    case 5: {
      if (!movement || (avoidKnown && known.deleteMovement(movement))) return '';
      movementService.delete(movement.id);
      return `delete movement ${movement.id}`;
    }
    case 6: {
      const ids = [...new Set([any(free), any(free)])].filter((id) => id != null);
      compoundMovementService.create({ name: 'Group', notes: null, ...settings }, ids);
      return `group movements ${ids}`;
    }
    case 7: {
      if (!group) return '';
      const members = compoundMovementService.getChildren(group.id).map((m) => m.id);
      const removeIds = random(2) ? members.slice(0, 1) : [];
      const addIds = free.length ? [any(free)!] : [];
      const newChildren = random(3) ? [] : [newMovement];
      if (avoidKnown && newChildren.length > 0 && known.addToGroup(date, envelope)) return '';
      const { ownerMonth = group.ownerMonth, ...rest } = settings;
      compoundMovementService.saveEdit(
        { ...group, ...rest, ownerMonth },
        { addIds, removeIds, newChildren },
      );
      return `edit group ${group.id}`;
    }
    case 8: {
      if (!group || (avoidKnown && known.deleteGroup(group))) return '';
      compoundMovementService.delete(group.id, false);
      return `delete group ${group.id}`;
    }
    case 9: {
      transferService.create(envelope, any(envelopes)!, amount, date);
      return `transfer to month ${date.getMonth() + 1}`;
    }
    default: {
      const transfer = any(transferService.getAll());
      if (!transfer) return '';
      transferService.delete(transfer.id);
      return `delete transfer ${transfer.id}`;
    }
  }
}

/** Makes the changes until one leaves a summary wrong. Returns what's wrong and how it got there. */
function run(avoidKnown: boolean): { wrong: string[]; done: number } {
  const random = randomFrom(SEED);
  const changes: string[] = [];
  for (let step = 1; step <= STEPS; step++) {
    try {
      // As the IPC handlers do: a refused change leaves nothing written.
      const made = db().transaction(() => change(random, avoidKnown))();
      if (made) changes.push(`${step}. ${made}`);
    } catch (e) {
      // Refused by a rule: also part of the test. Anything else is a bug.
      const code = (e as { code?: AppErrorCode }).code;
      if (code == undefined || !(code in AppErrorCode)) throw e;
      if (code === AppErrorCode.INTEGRITY_CHECK_FAILED) throw e;
    }
    if (avoidKnown) readInOrder();
    const wrong = differences();
    if (wrong.length > 0)
      return { wrong: [`seed ${SEED}`, ...changes.slice(-5), ...wrong], done: changes.length };
  }
  return { wrong: [], done: changes.length };
}

describe('Period summaries after random changes', () => {
  beforeEach(() => {
    resetTestDb();
    db().exec('DELETE FROM movements; DELETE FROM transfers; DELETE FROM period_summaries');
  });

  it('match the movements added up by hand', () => {
    const { wrong, done } = run(true);
    expect(wrong).toEqual([]);
    expect(done).toBeGreaterThan(STEPS / 3); // it did do something
  }, 600_000);

  // Passes while `known` still goes wrong. Once those are fixed it fails: then delete it, `known` and
  // `readInOrder`, so the test above covers them too.
  it.failing(
    'also with the changes in `known`, and read in any order',
    () => {
      expect(run(false).wrong).toEqual([]);
    },
    600_000,
  );
});

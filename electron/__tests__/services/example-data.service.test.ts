import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-example-data');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { Envelope } from '@shared/domain';
import { AppErrorCode } from '@shared/error-codes';
import { yearMonthOf } from '@shared/year-month';
import { DatabaseService } from '../../repository/database.service';
import { accountService } from '../../services/account.service';
import { categoryService } from '../../services/category.service';
import { compoundMovementService } from '../../services/compound-movement.service';
import { envelopeService } from '../../services/envelope.service';
import { seedExampleData } from '../../services/example-data.service';
import { movementService } from '../../services/movement.service';
import { periodSummaryService } from '../../services/period-summary.service';
import { periodicMovementService } from '../../services/periodic-movement.service';
import { transferService } from '../../services/transfer.service';

const monthIndex = (ym: { year: number; month: number }) => ym.year * 12 + ym.month;
const monthOf = (date: Date) => monthIndex(yearMonthOf(date));

/** Only past dates: a trigger (`periodic_date_future`) compares with the computer's real one. */
const DATES: [string, Date][] = [
  ['the 1st', new Date(2025, 5, 1, 0, 0, 1)],
  ['a normal day', new Date(2025, 9, 17, 12)],
  ['the 31st', new Date(2025, 6, 31, 23, 59)],
  ['29 February', new Date(2024, 1, 29, 12)],
  ['28 February', new Date(2025, 1, 28, 12)],
  ['1 January', new Date(2025, 0, 1, 12)],
  ['early January', new Date(2025, 0, 3, 12)],
  ['30 April, a 30-day month', new Date(2025, 3, 30, 12)],
];

describe.each(DATES)('seedExampleData() on %s', (_name, now) => {
  // Once per date: the tests only read, and the refused second seed leaves nothing behind.
  beforeAll(() => {
    // Only the clock is faked; better-sqlite3 needs nothing else.
    jest.useFakeTimers({ now, doNotFake: ['nextTick', 'setImmediate', 'performance'] });
    const db = DatabaseService.getInstance();
    db.db.pragma('synchronous = OFF');
    db.dropAllTables();
    db.migrate();
    db.transaction(seedExampleData);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  const movements = () => movementService.getAll();
  const defaultAccount = () => accountService.getAll().find((a) => a.isDefault)!;
  const ofDefault = () => movements().filter((m) => m.accountId === defaultAccount().id);
  const thisMonth = () => ofDefault().filter((m) => monthOf(m.date) === monthOf(now));

  it('dates nothing in the future, and covers 14 months with an empty one', () => {
    for (const m of movements()) expect(m.date.getTime()).toBeLessThanOrEqual(now.getTime());
    for (const t of transferService.getAll()) {
      expect(t.date.getTime()).toBeLessThanOrEqual(now.getTime());
    }
    const months = new Set(ofDefault().map((m) => monthOf(m.date) - monthOf(now)));
    expect([...months].sort((a, b) => a - b)).toEqual([
      -13, -12, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 0,
    ]);
  });

  it('shows every kind of movement this month', () => {
    const list = thisMonth();
    const has = (test: (m: (typeof list)[number]) => boolean) => expect(list.some(test)).toBe(true);
    has((m) => m.envelopeIdMap.size > 1);
    has((m) => m.isAnomalous);
    has((m) => m.isPositive && !m.isTentative);
    has((m) => m.isPositive && m.isTentative);
    has((m) => !m.isPositive && m.isTentative);
    has((m) => m.templateId != null && !m.isTentative);
    has((m) => m.concept == null);
    has((m) => m.additionalNotes != null);
    has((m) => m.name.length > 60);
    has((m) => m.quantityCents < 100);

    const groups = compoundMovementService.getAll().map((c) => {
      const children = compoundMovementService.getChildren(c.id);
      return [
        c.name,
        {
          countsIn:
            c.ownerMonth === 'yearly' || c.ownerMonth === null
              ? c.ownerMonth
              : monthIndex(c.ownerMonth) - monthOf(now),
          thisMonth: children.some((m) => list.some((l) => l.id === m.id)),
          cancelable: c.isCancelable,
        },
      ];
    });
    expect(Object.fromEntries(groups)).toEqual({
      'Weekend in the mountains': { countsIn: 0, thisMonth: true, cancelable: false },
      'Trip to Lisbon': { countsIn: -1, thisMonth: true, cancelable: false },
      'Summer holidays': { countsIn: 'yearly', thisMonth: false, cancelable: false },
      'Running shoes, returned': { countsIn: null, thisMonth: false, cancelable: false },
      'Dinner with friends': { countsIn: 0, thisMonth: true, cancelable: true },
    });
  });

  it('has periodic movements inactive, skipped, and still to come', () => {
    const templates = periodicMovementService.getAll();
    expect(templates.some((t) => !t.active)).toBe(true);
    const covered = (t: (typeof templates)[number]) =>
      monthIndex(t.lastCreatedMonth!) === monthOf(now);
    const instances = movements();
    expect(
      templates.some(
        (t) =>
          t.active &&
          covered(t) &&
          !instances.some((m) => m.templateId === t.id && monthOf(m.date) === monthOf(now)),
      ),
    ).toBe(true);
    // On a month's last day, everything is due already.
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    expect(templates.some((t) => t.active && !covered(t))).toBe(now.getDate() < lastDay);
  });

  it('leaves the second account with a tentative movement from last month', () => {
    const joint = accountService.getAll().find((a) => !a.isDefault)!;
    const tentative = movements().filter((m) => m.accountId === joint.id && m.isTentative);
    expect(tentative.map((m) => monthOf(m.date) - monthOf(now)).sort()).toEqual([-1, 0]);
  });

  it('has an envelope over budget, one that overflows, and none in the red', () => {
    const { year, month } = yearMonthOf(now);
    const envelopes = envelopeService.getAll().filter((e) => e.accountId === defaultAccount().id);
    const summaries = periodSummaryService.getAll();
    const over = envelopes.filter((e) => {
      const s = summaries.find(
        (x) => x.envelopeId === e.id && x.year === year && x.month === month,
      );
      return e.budgetCents != null && s != undefined && s.totalExpenseCents > e.budgetCents;
    });
    expect(over.map((e) => e.name)).toContain('Leisure');
    expect(transferService.getAll().some((t) => t.isAuto)).toBe(true);
    for (const s of summaries) {
      expect([s.envelopeName, s.year, s.month, s.endingBalanceCents >= 0]).toEqual([
        s.envelopeName,
        s.year,
        s.month,
        true,
      ]);
    }
  });

  it('gives balances that match the movements and transfers', () => {
    const all = movements();
    const transfers = transferService.getAll();
    const starts = new Map(envelopeService.getAll().map((e) => [e.id, e.startingBalance]));
    const accountStarts = new Map(accountService.getAll().map((a) => [a.id, a.startingBalance]));
    const summaries = periodSummaryService.getAll();
    expect(summaries.length).toBeGreaterThan(50);

    for (const s of summaries) {
      const until = monthIndex(s);
      let expected =
        s.envelopeId == null ? accountStarts.get(s.accountId)! : starts.get(s.envelopeId)!;
      for (const m of all) {
        if (m.accountId !== s.accountId || monthOf(m.date) > until) continue;
        const cents =
          s.envelopeId == null ? m.quantityCents : (m.envelopeIdMap.get(s.envelopeId) ?? 0);
        expected += m.isPositive ? cents : -cents;
      }
      for (const t of transfers) {
        if (s.envelopeId == null || monthOf(t.date) > until) continue;
        if (t.toEnvelopeId === s.envelopeId) expected += t.quantityCents;
        if (t.fromEnvelopeId === s.envelopeId) expected -= t.quantityCents;
      }
      expect([s.accountName, s.envelopeName, s.year, s.month, s.endingBalanceCents]).toEqual([
        s.accountName,
        s.envelopeName,
        s.year,
        s.month,
        expected,
      ]);
    }
  });

  it('is refused the second time, leaving everything as it was', () => {
    const before = movements().length;
    const db = DatabaseService.getInstance();
    expect(() => db.transaction(seedExampleData)).toThrow(AppErrorCode.DUPLICATE);
    expect(movements()).toHaveLength(before);
  });
});

describe('seedExampleData() over existing data', () => {
  const db = DatabaseService.getInstance();
  const defaultEnvelope = () => envelopeService.getAll().find((e) => e.isDefault)!;
  beforeEach(() => {
    db.dropAllTables();
    db.migrate();
  });

  // Names the example data doesn't use, so nothing else would stop it.
  it("is refused when there's a movement", () => {
    const { id, accountId } = defaultEnvelope();
    const category = Number(categoryService.create('Comida', '#ef4444', '🍕'));
    movementService.create(
      accountId,
      'Pan',
      null,
      500,
      false,
      new Date(),
      category,
      new Map([[id, 500]]),
      null,
      false,
    );
    expect(() => db.transaction(seedExampleData)).toThrow(AppErrorCode.DUPLICATE);
    expect(movementService.getAll().map((m) => m.name)).toEqual(['Pan']);
    expect(defaultEnvelope().budgetCents).toBeNull();
  });

  it('is refused when the default envelope has a budget, and keeps it', () => {
    envelopeService.update(Envelope.from({ ...defaultEnvelope(), budgetCents: 12_345 }));
    expect(() => db.transaction(seedExampleData)).toThrow(AppErrorCode.DUPLICATE);
    expect(defaultEnvelope().budgetCents).toBe(12_345);
    expect(movementService.getAll()).toEqual([]);
  });
});

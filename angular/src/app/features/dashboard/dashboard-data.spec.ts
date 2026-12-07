import type { AccountT, PeriodSummaryT, PeriodicMovementT } from '@shared/types';
import { ENVELOPES } from '../../../testing/fixtures';
import { buildStatCards, endingBalanceAt, upcomingPeriodics } from './dashboard-data';

const ACCOUNT: AccountT = {
  id: 1,
  name: 'Main',
  isDefault: true,
  startingBalance: 10000,
  creationDate: new Date(2026, 0, 1),
};

function summary(over: Partial<PeriodSummaryT>): PeriodSummaryT {
  return {
    accountId: 1,
    envelopeId: null,
    accountName: 'Main',
    envelopeName: null,
    year: 2026,
    month: 3,
    cashFlowCents: 0,
    totalIncomeCents: 0,
    totalExpenseCents: 0,
    avgExpenseCents: 0,
    avgIncomeCents: 0,
    avgMovementAmountCents: 0,
    movementCount: 1,
    endingBalanceCents: 0,
    netTransfersCents: 0,
    dirtyState: 'CLEAN',
    tentative: false,
    summaryWithoutAnomalies: null,
    summaryCompoundAdjusted: null,
    summaryCompoundAdjustedWithoutAnomalies: null,
    ...over,
  };
}

describe('endingBalanceAt', () => {
  const summaries = [
    summary({ month: 1, endingBalanceCents: 5000 }),
    summary({ month: 3, endingBalanceCents: 7000 }),
  ];

  it('carries the latest balance forward over months without activity', () => {
    expect(endingBalanceAt(summaries, 1, null, { year: 2026, month: 2 }, 0)).toBe(5000);
    expect(endingBalanceAt(summaries, 1, null, { year: 2026, month: 8 }, 0)).toBe(7000);
  });

  it('falls back to the starting balance before any activity', () => {
    expect(endingBalanceAt(summaries, 1, null, { year: 2025, month: 11 }, 1234)).toBe(1234);
  });
});

describe('buildStatCards', () => {
  const ref = { year: 2026, month: 3 };
  const summaries = [
    summary({
      cashFlowCents: -2000,
      totalIncomeCents: 1000,
      totalExpenseCents: 3000,
      endingBalanceCents: 8000,
    }),
    summary({ envelopeId: 2, totalExpenseCents: 3000, budgetCents: 30000, cashFlowCents: -3000 }),
  ];
  const cards = Object.fromEntries(
    buildStatCards(ACCOUNT, ENVELOPES, summaries, ref).map((c) => [c.key, c]),
  );

  it('uses the account-level summary for the totals', () => {
    expect(cards['balance'].valueCents).toBe(8000);
    expect(cards['cashflow'].valueCents).toBe(-2000);
    expect(cards['income'].valueCents).toBe(1000);
    expect(cards['expenses'].valueCents).toBe(-3000);
  });

  it('shows the default envelope budget and lists every budgeted envelope', () => {
    expect(cards['budget'].valueCents).toBeNull(); // default envelope has no budget
    expect(cards['budget'].rows.map((r) => [r.label, r.cents])).toEqual([
      ['Main (default)', null],
      ['Food', 27000],
    ]);
  });
});

describe('upcomingPeriodics', () => {
  const now = new Date(2026, 8, 15);
  const template = (over: Partial<PeriodicMovementT>): PeriodicMovementT => ({
    id: 1,
    accountId: 1,
    name: 'Gym',
    concept: null,
    quantityCents: 3500,
    isPositive: false,
    dayOfMonth: 28,
    categoryId: 1,
    envelopeIdMap: new Map([[2, 3500]]),
    additionalNotes: null,
    active: true,
    startYear: 2026,
    startMonth: 0,
    lastCreatedYear: 2026,
    lastCreatedMonth: 7,
    ...over,
  });

  it('lists active templates not yet generated this month', () => {
    const items = upcomingPeriodics(
      [
        template({ id: 1 }),
        template({ id: 2, lastCreatedMonth: 8 }), // already generated / received / skipped
        template({ id: 3, active: false }),
        template({ id: 4, dayOfMonth: 31, lastCreatedYear: null, lastCreatedMonth: null }),
      ],
      1,
      { year: 2026, month: 8 },
      now,
    );
    expect(items.map((i) => i.templateId)).toEqual([1, 4]);
    expect(items[1].dueDate.getDate()).toBe(30); // clamped to September's length
    expect(items[0].signedCents).toBe(-3500);
  });

  it('has nothing upcoming for past months', () => {
    expect(upcomingPeriodics([template({})], 1, { year: 2026, month: 7 }, now)).toEqual([]);
  });
});

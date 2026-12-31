import type { AccountT, BasicSummary, PeriodSummaryT, PeriodicMovementT } from '@shared/types';
import { ENVELOPES, movement } from '../../../testing/fixtures';
import {
  buildEnvelopeFigures,
  buildStatCards,
  endingBalanceAt,
  upcomingPeriodics,
} from './dashboard-data';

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
    incomeCount: 1,
    endingBalanceCents: 0,
    netTransfersCents: 0,
    transfersInCents: 0,
    transfersOutCents: 0,
    avgTransferInCents: 0,
    avgTransferOutCents: 0,
    avgTransferAmountCents: 0,
    transferCount: 0,
    transferInCount: 0,
    dirtyState: 'CLEAN',
    tentative: false,
    summaryWithoutAnomalies: null,
    summaryCompoundAdjusted: null,
    summaryCompoundAdjustedWithoutAnomalies: null,
    ...over,
  };
}

/** The figures without anomalies, with only what the budget reads. */
const without = (totalExpenseCents: number) => ({ totalExpenseCents }) as BasicSummary;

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
  const build = (movements = [movement({})]) =>
    Object.fromEntries(
      buildStatCards(ACCOUNT, ENVELOPES, summaries, movements, ref).map((c) => [c.key, c]),
    );
  const cards = build();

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

  it('doesn’t take anomalous expenses off the budget, nor warns there about a tentative one', () => {
    const spent = summary({
      envelopeId: 2,
      totalExpenseCents: 103000,
      budgetCents: 30000,
      summaryWithoutAnomalies: without(3000),
    });
    const envelopes = ENVELOPES.map((e) => ({ ...e, isDefault: e.id === 2 }));
    const budget = (isAnomalous: boolean) =>
      buildStatCards(
        ACCOUNT,
        envelopes,
        [spent],
        [movement({ isTentative: true, isAnomalous, split: [[2, 1000]] })],
        ref,
      ).find((c) => c.key === 'budget')!;
    expect(budget(true).valueCents).toBe(27000);
    expect(budget(true).warning).toBeNull();
    expect(budget(false).warning).not.toBeNull();
  });

  it('says what each figure covers', () => {
    expect(cards['balance'].subtitle).toBe('Account · Apr 2026');
    expect(cards['budget'].subtitle).toBe('Main · Apr 2026');
  });

  it('warns only on the figures a tentative movement counts in', () => {
    const warned = (movements: ReturnType<typeof movement>[]) =>
      Object.values(build(movements))
        .filter((c) => c.warning)
        .map((c) => c.key);

    expect(warned([movement({})])).toEqual([]);
    expect(warned([movement({ isTentative: true })])).toEqual(['balance', 'cashflow', 'expenses']);
    expect(warned([movement({ isTentative: true, isPositive: true })])).toEqual([
      'balance',
      'cashflow',
      'income',
    ]);
    // an earlier month's is carried in the balance; a later one isn't
    expect(warned([movement({ isTentative: true, date: new Date(2026, 2, 5) })])).toEqual([
      'balance',
    ]);
    expect(warned([movement({ isTentative: true, date: new Date(2026, 4, 5) })])).toEqual([]);
  });
});

describe('buildEnvelopeFigures', () => {
  const ref = { year: 2026, month: 3 };
  const build = (movements: ReturnType<typeof movement>[]) =>
    buildEnvelopeFigures(
      ACCOUNT,
      ENVELOPES,
      [
        summary({ envelopeId: 1, month: 2, endingBalanceCents: 9000 }),
        summary({
          envelopeId: 2,
          cashFlowCents: -3000,
          totalExpenseCents: 32000,
          endingBalanceCents: -500,
        }),
      ],
      movements,
      ref,
    );

  it('gives cash flow, balance and budget left, carrying the balance over a month without activity', () => {
    const figures = build([]).map((e) => [
      e.name,
      e.cashFlowCents,
      e.balanceCents,
      e.budgetLeftCents,
    ]);
    expect(figures).toEqual([
      ['Main', 0, 9000, null],
      ['Food', -3000, -500, -2000],
    ]);
  });

  it('warns about the tentative movements up to the month, saying how many are its own', () => {
    const tentative = (month: number, envelopeId = 2) =>
      movement({
        isTentative: true,
        split: [[envelopeId, 1000]],
        date: new Date(2026, month, 5),
      });
    const warnings = (movements: ReturnType<typeof movement>[]) =>
      build(movements).map((e) => e.warning);

    expect(warnings([movement({}), tentative(4)])).toEqual([null, null]);
    expect(warnings([tentative(3), tentative(2), tentative(2, 1)])).toEqual([
      'Includes 1 tentative movement (none from this month), so these figures may still change.',
      'Includes 2 tentative movements (1 from this month), so these figures may still change.',
    ]);
    expect(warnings([tentative(3)])[1]).toBe(
      'Includes 1 tentative movement, so these figures may still change.',
    );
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
    startMonth: { year: 2026, month: 0 },
    lastCreatedMonth: { year: 2026, month: 7 },
    ...over,
  });

  it('lists active templates not yet generated this month', () => {
    const items = upcomingPeriodics(
      [
        template({ id: 1 }),
        template({ id: 2, lastCreatedMonth: { year: 2026, month: 8 } }), // already generated / received / skipped
        template({ id: 3, active: false }),
        template({ id: 4, dayOfMonth: 31, lastCreatedMonth: null }),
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

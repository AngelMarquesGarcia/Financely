import type {
  AccountT,
  EnvelopeT,
  MovementT,
  PeriodSummaryT,
  PeriodicMovementT,
} from '@shared/types';
import type { EnvelopeFigures } from '../../shared/components/envelope-summary/envelope-summary.component';
import type { StatRow } from '../../shared/components/stat-card/stat-card.component';
import type { UpcomingItem } from '../../shared/components/tentative-upcoming-list/tentative-upcoming-list.component';
import {
  MonthRef,
  currentMonth,
  fmtMoney,
  fmtMonthYearShort,
  isInMonth,
  monthIndex,
} from '../../shared/utils';

export type StatCardKey = 'balance' | 'budget' | 'cashflow' | 'income' | 'expenses';

export interface StatCardData {
  key: StatCardKey;
  title: string;
  subtitle: string;
  valueCents: number | null;
  valueNote?: string;
  signed: boolean;
  warning: string | null;
  rows: StatRow[];
  footnote: string;
}

function summaryFor(
  summaries: PeriodSummaryT[],
  accountId: number,
  envelopeId: number | null,
  ref: MonthRef,
): PeriodSummaryT | undefined {
  return summaries.find(
    (s) =>
      s.accountId === accountId &&
      (s.envelopeId ?? null) === envelopeId &&
      s.year === ref.year &&
      s.month === ref.month,
  );
}

/** Balance at the end of `ref`: the latest summary up to that month, else the starting balance. */
export function endingBalanceAt(
  summaries: PeriodSummaryT[],
  accountId: number,
  envelopeId: number | null,
  ref: MonthRef,
  startingBalance: number,
): number {
  let best: PeriodSummaryT | undefined;
  for (const s of summaries) {
    if (s.accountId !== accountId || (s.envelopeId ?? null) !== envelopeId) continue;
    if (monthIndex(s) > monthIndex(ref)) continue;
    if (!best || monthIndex(s) > monthIndex(best)) best = s;
  }
  return best ? best.endingBalanceCents : startingBalance;
}

/** Budget minus the month's expenses, without the anomalous ones (`DEC-29`); null when the envelope has no budget. */
function budgetLeft(envelope: EnvelopeT, summary: PeriodSummaryT | undefined): number | null {
  const budget = summary?.budgetCents ?? envelope.budgetCents;
  const spent = (summary?.summaryWithoutAnomalies ?? summary)?.totalExpenseCents ?? 0;
  return budget == null ? null : budget - spent;
}

/** The warning for figures that include tentative movements, or null when none of them does. */
function tentativeWarning(movements: MovementT[], counts: (m: MovementT) => boolean) {
  const n = movements.filter((m) => m.isTentative && counts(m)).length;
  if (!n) return null;
  return `Includes ${tentativeCount(n)}, so it may still change.`;
}

function tentativeCount(n: number): string {
  return `${n} tentative ${n === 1 ? 'movement' : 'movements'}`;
}

function isUpTo(m: MovementT, ref: MonthRef): boolean {
  return monthIndex(currentMonth(m.date)) <= monthIndex(ref);
}

/** `movements`: every movement of the account. */
export function buildStatCards(
  account: AccountT,
  envelopes: EnvelopeT[],
  summaries: PeriodSummaryT[],
  movements: MovementT[],
  ref: MonthRef,
): StatCardData[] {
  const acc = summaryFor(summaries, account.id, null, ref);
  const perEnv = envelopes.map((e) => ({ e, s: summaryFor(summaries, account.id, e.id, ref) }));
  const def = perEnv.find((x) => x.e.isDefault);
  const defBudget = def ? (def.s?.budgetCents ?? def.e.budgetCents) : null;

  const month = fmtMonthYearShort(ref.year, ref.month);
  const ofAccount = `Account · ${month}`;
  const inMonth = (m: MovementT) => isInMonth(m.date, ref);

  return [
    {
      key: 'balance',
      title: 'Balance',
      subtitle: ofAccount,
      valueCents: endingBalanceAt(summaries, account.id, null, ref, account.startingBalance),
      signed: false,
      warning: tentativeWarning(movements, (m) => isUpTo(m, ref)),
      rows: perEnv.map(({ e }) => ({
        label: e.name,
        cents: endingBalanceAt(summaries, account.id, e.id, ref, e.startingBalance),
        bold: e.isDefault,
      })),
      footnote:
        'Ending balance at the end of the month, carried forward from the last month with activity.',
    },
    {
      key: 'budget',
      title: 'Budget',
      subtitle: `${def?.e.name ?? 'No default envelope'} · ${month}`,
      valueCents: def ? budgetLeft(def.e, def.s) : null,
      valueNote: defBudget == null ? 'no budget' : `of ${fmtMoney(defBudget, { decimals: false })}`,
      signed: false,
      warning: tentativeWarning(
        movements,
        (m) =>
          inMonth(m) &&
          !m.isPositive &&
          !m.isAnomalous &&
          defBudget != null &&
          m.envelopeIdMap.has(def!.e.id),
      ),
      rows: perEnv
        .filter(({ e, s }) => e.isDefault || budgetLeft(e, s) != null)
        .map(({ e, s }) => ({
          label: e.isDefault ? `${e.name} (default)` : e.name,
          cents: budgetLeft(e, s),
          bold: e.isDefault,
        })),
      footnote:
        'Budget minus this month’s expenses, except the anomalous ones. There is no account-level budget, so the card shows the default envelope; this list shows every envelope with a budget.',
    },
    {
      key: 'cashflow',
      title: 'Cash flow',
      subtitle: ofAccount,
      valueCents: acc?.cashFlowCents ?? 0,
      signed: true,
      warning: tentativeWarning(movements, inMonth),
      rows: perEnv.map(({ e, s }) => ({ label: e.name, cents: s?.cashFlowCents ?? 0 })),
      footnote: 'Income minus expenses per envelope for the month (internal transfers excluded).',
    },
    {
      key: 'income',
      title: 'Income',
      subtitle: ofAccount,
      valueCents: acc?.totalIncomeCents ?? 0,
      signed: true,
      warning: tentativeWarning(movements, (m) => inMonth(m) && m.isPositive),
      rows: perEnv.map(({ e, s }) => ({ label: e.name, cents: s?.totalIncomeCents ?? 0 })),
      footnote: 'Money in, attributed to each envelope for the month.',
    },
    {
      key: 'expenses',
      title: 'Expenses',
      subtitle: ofAccount,
      valueCents: -(acc?.totalExpenseCents ?? 0),
      signed: true,
      warning: tentativeWarning(movements, (m) => inMonth(m) && !m.isPositive),
      rows: perEnv.map(({ e, s }) => ({ label: e.name, cents: -(s?.totalExpenseCents ?? 0) })),
      footnote: 'Money out, attributed to each envelope for the month.',
    },
  ];
}

/** Each envelope's figures in `ref`, in the order given. `movements`: as in `buildStatCards`. */
export function buildEnvelopeFigures(
  account: AccountT,
  envelopes: EnvelopeT[],
  summaries: PeriodSummaryT[],
  movements: MovementT[],
  ref: MonthRef,
): EnvelopeFigures[] {
  return envelopes.map((e) => {
    const summary = summaryFor(summaries, account.id, e.id, ref);
    return {
      envelopeId: e.id,
      name: e.name,
      isDefault: e.isDefault,
      cashFlowCents: summary?.cashFlowCents ?? 0,
      balanceCents: endingBalanceAt(summaries, account.id, e.id, ref, e.startingBalance),
      budgetLeftCents: budgetLeft(e, summary),
      warning: envelopeWarning(movements, e.id, ref),
    };
  });
}

/** Earlier months' tentative movements only count in the balance, so it says how many are this month's. */
function envelopeWarning(movements: MovementT[], envelopeId: number, ref: MonthRef): string | null {
  const counted = movements.filter(
    (m) => m.isTentative && m.envelopeIdMap.has(envelopeId) && isUpTo(m, ref),
  );
  if (!counted.length) return null;
  const inMonth = counted.filter((m) => isInMonth(m.date, ref)).length;
  const split = inMonth === counted.length ? '' : ` (${inMonth || 'none'} from this month)`;
  return `Includes ${tentativeCount(counted.length)}${split}, so these figures may still change.`;
}

/**
 * Templates still expected in `ref`: active, started, and not yet generated/received/skipped this
 * month. Only the current calendar month can have upcoming items — past months are always generated.
 */
export function upcomingPeriodics(
  templates: PeriodicMovementT[],
  accountId: number,
  ref: MonthRef,
  now: Date,
): UpcomingItem[] {
  const current = monthIndex({ year: now.getFullYear(), month: now.getMonth() });
  if (monthIndex(ref) !== current) return [];
  const daysInMonth = new Date(ref.year, ref.month + 1, 0).getDate();
  return templates
    .filter(
      (t) =>
        t.active &&
        t.accountId === accountId &&
        monthIndex(t.startMonth) <= current &&
        (t.lastCreatedMonth == null || monthIndex(t.lastCreatedMonth) < current),
    )
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth)
    .map((t) => ({
      templateId: t.id,
      name: t.name,
      dueDate: new Date(ref.year, ref.month, Math.min(t.dayOfMonth, daysInMonth)),
      signedCents: t.isPositive ? t.quantityCents : -t.quantityCents,
    }));
}

import type {
  AccountT,
  EnvelopeT,
  MovementT,
  PeriodSummaryT,
  PeriodicMovementT,
} from '@shared/types';
import type { StatRow } from '../../shared/components/stat-card/stat-card.component';
import type { UpcomingItem } from '../../shared/components/tentative-upcoming-list/tentative-upcoming-list.component';
import { MonthRef, fmtMoney, monthIndex } from '../../shared/utils';

export interface StatCardData {
  key: string;
  title: string;
  sublabel?: string;
  accent: string;
  valueCents: number | null;
  showSign: boolean;
  modalTitle: string;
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

/** Budget minus the month's expenses, or null when the envelope has no budget. */
function budgetLeft(envelope: EnvelopeT, summary: PeriodSummaryT | undefined): number | null {
  const budget = summary?.budgetCents ?? envelope.budgetCents;
  return budget == null ? null : budget - (summary?.totalExpenseCents ?? 0);
}

export function buildStatCards(
  account: AccountT,
  envelopes: EnvelopeT[],
  summaries: PeriodSummaryT[],
  ref: MonthRef,
): StatCardData[] {
  const acc = summaryFor(summaries, account.id, null, ref);
  const perEnv = envelopes.map((e) => ({ e, s: summaryFor(summaries, account.id, e.id, ref) }));
  const def = perEnv.find((x) => x.e.isDefault);
  const defBudget = def ? (def.s?.budgetCents ?? def.e.budgetCents) : null;

  return [
    {
      key: 'balance',
      title: 'Balance',
      accent: '#2f6bf6',
      valueCents: endingBalanceAt(summaries, account.id, null, ref, account.startingBalance),
      showSign: true,
      modalTitle: 'Balance · all envelopes',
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
      sublabel: !def
        ? 'No default envelope'
        : defBudget == null
          ? 'Default envelope · no budget'
          : `Default envelope · of ${fmtMoney(defBudget, { decimals: false })}`,
      accent: '#e8a33d',
      valueCents: def ? budgetLeft(def.e, def.s) : null,
      showSign: false,
      modalTitle: 'Budget left · all envelopes',
      rows: perEnv
        .filter(({ e, s }) => e.isDefault || budgetLeft(e, s) != null)
        .map(({ e, s }) => ({
          label: e.isDefault ? `${e.name} (default)` : e.name,
          cents: budgetLeft(e, s),
          bold: e.isDefault,
          sign: false,
        })),
      footnote:
        'Budget minus this month’s expenses. There is no account-level budget, so the card shows the default envelope; this list shows every envelope with a budget.',
    },
    {
      key: 'cashflow',
      title: 'Cash Flow',
      accent: '#6b5cf5',
      valueCents: acc?.cashFlowCents ?? 0,
      showSign: true,
      modalTitle: 'Cash flow · all envelopes',
      rows: perEnv.map(({ e, s }) => ({ label: e.name, cents: s?.cashFlowCents ?? 0 })),
      footnote: 'Income minus expenses per envelope for the month (internal transfers excluded).',
    },
    {
      key: 'income',
      title: 'Income',
      accent: '#1c8a4d',
      valueCents: acc?.totalIncomeCents ?? 0,
      showSign: true,
      modalTitle: 'Income · all envelopes',
      rows: perEnv.map(({ e, s }) => ({ label: e.name, cents: s?.totalIncomeCents ?? 0 })),
      footnote: 'Money in, attributed to each envelope for the month.',
    },
    {
      key: 'expenses',
      title: 'Expenses',
      accent: '#d23b2b',
      valueCents: -(acc?.totalExpenseCents ?? 0),
      showSign: true,
      modalTitle: 'Expenses · all envelopes',
      rows: perEnv.map(({ e, s }) => ({ label: e.name, cents: -(s?.totalExpenseCents ?? 0) })),
      footnote: 'Money out, attributed to each envelope for the month.',
    },
  ];
}

export function buildMonthFigures(
  account: AccountT,
  envelopes: EnvelopeT[],
  summaries: PeriodSummaryT[],
  ref: MonthRef,
) {
  const acc = summaryFor(summaries, account.id, null, ref);
  const def = envelopes.find((e) => e.isDefault);
  return {
    global: {
      cashFlowCents: acc?.cashFlowCents ?? 0,
      endingBalanceCents: endingBalanceAt(
        summaries,
        account.id,
        null,
        ref,
        account.startingBalance,
      ),
    },
    defaultEnvelope: def
      ? {
          name: def.name,
          cashFlowCents: summaryFor(summaries, account.id, def.id, ref)?.cashFlowCents ?? 0,
          endingBalanceCents: endingBalanceAt(
            summaries,
            account.id,
            def.id,
            ref,
            def.startingBalance,
          ),
        }
      : null,
    tentative: acc?.tentative ?? false,
  };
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
        monthIndex({ year: t.startYear, month: t.startMonth }) <= current &&
        (t.lastCreatedYear == null ||
          t.lastCreatedMonth == null ||
          monthIndex({ year: t.lastCreatedYear, month: t.lastCreatedMonth }) < current),
    )
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth)
    .map((t) => ({
      templateId: t.id,
      name: t.name,
      dueDate: new Date(ref.year, ref.month, Math.min(t.dayOfMonth, daysInMonth)),
      signedCents: t.isPositive ? t.quantityCents : -t.quantityCents,
    }));
}

export function byDateDesc(a: MovementT, b: MovementT): number {
  return b.date.getTime() - a.date.getTime() || b.id - a.id;
}

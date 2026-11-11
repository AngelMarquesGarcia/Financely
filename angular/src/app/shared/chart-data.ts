import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';
import { MONTHS_SHORT, MonthRef, PALETTE, isInMonth } from './utils';

export type ChartVar = 'expense' | 'income' | 'cashflow' | 'count';
export type ChartGroup = 'envelope' | 'category' | 'none';

export const CHART_VAR_LABELS: Record<ChartVar, string> = {
  expense: 'Spending',
  income: 'Income',
  cashflow: 'Cash flow',
  count: 'Movements',
};

export const CHART_GROUP_LABELS: Record<ChartGroup, string> = {
  envelope: 'Envelope',
  category: 'Category',
  none: 'Total',
};

export interface ChartLookups {
  envelopes: EnvelopeT[];
  categories: CategoryT[];
}

export interface GroupTotal {
  key: string;
  label: string;
  color: string;
  /** Cents for money vars (signed for cash flow), a plain count for `count`. */
  value: number;
}

/** One movement's contribution to one group. A split movement yields one part per envelope. */
interface Part {
  key: string;
  label: string;
  color: string;
  signedCents: number;
}

export function envelopeColor(envelopes: EnvelopeT[], envelopeId: number): string {
  const ids = envelopes.map((e) => e.id).sort((a, b) => a - b);
  const i = ids.indexOf(envelopeId);
  return PALETTE[(i < 0 ? envelopeId : i) % PALETTE.length];
}

export function categoryColor(category: CategoryT | undefined): string {
  return category?.color || PALETTE[(category?.id ?? 9) % PALETTE.length];
}

function partsOf(m: MovementT, group: ChartGroup, lk: ChartLookups): Part[] {
  const sign = m.isPositive ? 1 : -1;
  if (group === 'envelope') {
    return [...m.envelopeIdMap].map(([envelopeId, cents]) => ({
      key: 'e' + envelopeId,
      label: lk.envelopes.find((e) => e.id === envelopeId)?.name ?? `Envelope ${envelopeId}`,
      color: envelopeColor(lk.envelopes, envelopeId),
      signedCents: sign * cents,
    }));
  }
  if (group === 'category') {
    const cat = lk.categories.find((c) => c.id === m.categoryId);
    return [
      {
        key: 'c' + m.categoryId,
        label: cat ? `${cat.emoji ?? ''} ${cat.name}`.trim() : 'Unknown',
        color: categoryColor(cat),
        signedCents: sign * m.quantityCents,
      },
    ];
  }
  return [{ key: 'all', label: 'Total', color: PALETTE[0], signedCents: sign * m.quantityCents }];
}

function measure(parts: Part[], v: ChartVar): number {
  switch (v) {
    case 'expense':
      return parts.reduce((s, p) => (p.signedCents < 0 ? s - p.signedCents : s), 0);
    case 'income':
      return parts.reduce((s, p) => (p.signedCents > 0 ? s + p.signedCents : s), 0);
    case 'cashflow':
      return parts.reduce((s, p) => s + p.signedCents, 0);
    case 'count':
      return parts.filter((p) => p.signedCents !== 0).length;
  }
}

function bucket(
  movements: MovementT[],
  group: ChartGroup,
  lk: ChartLookups,
): Map<string, { meta: Omit<Part, 'signedCents'>; parts: Part[] }> {
  const buckets = new Map<string, { meta: Omit<Part, 'signedCents'>; parts: Part[] }>();
  for (const m of movements) {
    for (const p of partsOf(m, group, lk)) {
      const b = buckets.get(p.key) ?? {
        meta: { key: p.key, label: p.label, color: p.color },
        parts: [],
      };
      b.parts.push(p);
      buckets.set(p.key, b);
    }
  }
  return buckets;
}

/** `v` per group, zero groups dropped, largest magnitude first. */
export function groupTotals(
  movements: MovementT[],
  v: ChartVar,
  group: ChartGroup,
  lk: ChartLookups,
): GroupTotal[] {
  return [...bucket(movements, group, lk).values()]
    .map((b) => ({ ...b.meta, value: measure(b.parts, v) }))
    .filter((g) => g.value !== 0)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
}

export interface DonutSlice extends GroupTotal {
  path: string;
  pct: number;
}

/** Annular-sector paths, sized by |value| (so signed cash flow still renders). */
export function donutSlices(data: GroupTotal[], cx = 100, cy = 100, R = 92, r = 54): DonutSlice[] {
  const total = data.reduce((s, d) => s + Math.abs(d.value), 0);
  if (!total) return [];
  if (data.length === 1) {
    const path =
      `M ${cx} ${cy - R} A ${R} ${R} 0 1 1 ${cx - 0.01} ${cy - R} Z ` +
      `M ${cx} ${cy - r} A ${r} ${r} 0 1 0 ${cx + 0.01} ${cy - r} Z`;
    return [{ ...data[0], path, pct: 100 }];
  }
  const pt = (rad: number, a: number) =>
    `${(cx + rad * Math.sin(a)).toFixed(2)} ${(cy - rad * Math.cos(a)).toFixed(2)}`;
  let a = 0;
  return data.map((d) => {
    const frac = Math.abs(d.value) / total;
    const a1 = a + frac * 2 * Math.PI;
    const large = a1 - a > Math.PI ? 1 : 0;
    const path =
      `M ${pt(R, a)} A ${R} ${R} 0 ${large} 1 ${pt(R, a1)} ` +
      `L ${pt(r, a1)} A ${r} ${r} 0 ${large} 0 ${pt(r, a)} Z`;
    a = a1;
    return { ...d, path, pct: Math.round(frac * 100) };
  });
}

export interface BarData {
  periods: { label: string }[];
  /** One stack layer per group, largest overall first (drawn at the bottom). */
  groups: { key: string; label: string; color: string; values: number[] }[];
  /** Tallest stack; at least 1 so empty charts don't divide by zero. */
  max: number;
}

/** `v` per group for each month. Only non-negative vars make sense stacked (no cash flow). */
export function barData(
  movements: MovementT[],
  v: Exclude<ChartVar, 'cashflow'>,
  group: ChartGroup,
  months: MonthRef[],
  lk: ChartLookups,
): BarData {
  const perMonth = months.map((ref) =>
    bucket(
      movements.filter((m) => isInMonth(m.date, ref)),
      group,
      lk,
    ),
  );
  const metas = new Map<string, Omit<Part, 'signedCents'>>();
  perMonth.forEach((b) => b.forEach((x, k) => metas.set(k, x.meta)));

  const groups = [...metas.values()]
    .map((meta) => ({
      ...meta,
      values: perMonth.map((b) => {
        const parts = b.get(meta.key)?.parts;
        return parts ? measure(parts, v) : 0;
      }),
    }))
    .filter((g) => g.values.some((x) => x > 0))
    .sort((a, b) => sum(b.values) - sum(a.values));

  const max = Math.max(1, ...months.map((_, i) => groups.reduce((s, g) => s + g.values[i], 0)));
  const periods = months.map((r) => ({
    label: `${MONTHS_SHORT[r.month]} '${String(r.year).slice(2)}`,
  }));
  return { periods, groups, max };
}

function sum(xs: number[]): number {
  return xs.reduce((s, x) => s + x, 0);
}

import type { AmountCell } from '../amount/amount.component';

/** What a group of movements, or of transfers, adds up to. `out` is positive, as in the backend. */
export interface Figures {
  count: number;
  /** Of them, the ones in; the rest are out. */
  inCount: number;
  inCents: number;
  outCents: number;
  /** In minus out. */
  netCents: number;
  avgInCents: number;
  avgOutCents: number;
  /** The average amount, ignoring the sign. */
  avgCents: number;
}

/** The checkbox that leaves the anomalous ones out, which says how many they are. */
export function excludeAnomaliesLabel(all: Figures, withoutAnomalies: Figures): string {
  const n = all.count - withoutAnomalies.count;
  return `Exclude ${n} anomalous ${n === 1 ? 'movement' : 'movements'}`;
}

/** A row of three amounts: in, out and total. */
export interface FiguresRow {
  label: string;
  cells: readonly [AmountCell, AmountCell, AmountCell];
}

export function totalRow(label: string, f: Figures): FiguresRow {
  return {
    label,
    cells: [
      { cents: f.inCents, signed: true },
      { cents: -f.outCents, signed: true },
      { cents: f.netCents, signed: true },
    ],
  };
}

/** The third is the average amount ignoring the sign, so it has neither sign nor colour. With nothing in (or out), "—". */
export function averageRow(label: string, f: Figures): FiguresRow {
  return {
    label,
    cells: [
      { cents: f.inCents ? f.avgInCents : null, signed: true },
      { cents: f.outCents ? -f.avgOutCents : null, signed: true },
      { cents: f.count ? f.avgCents : null },
    ],
  };
}

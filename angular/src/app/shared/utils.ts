import type { MovementT } from '@shared/types';

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

/** Entity palette (envelopes have no stored color, so they cycle through this by id order). */
export const PALETTE = [
  '#2f6bf6',
  '#1c8a4d',
  '#d23b2b',
  '#6b5cf5',
  '#e8a33d',
  '#0f9aa8',
  '#d1478c',
  '#7a8b3a',
  '#b4632a',
  '#3b5b8c',
];

/** A calendar month. `month` is 0-indexed, like everywhere else in the app. */
export interface MonthRef {
  year: number;
  month: number;
}

export function monthIndex(r: MonthRef): number {
  return r.year * 12 + r.month;
}

export function shiftMonth(r: MonthRef, delta: number): MonthRef {
  const i = monthIndex(r) + delta;
  return { year: Math.floor(i / 12), month: ((i % 12) + 12) % 12 };
}

export function currentMonth(now = new Date()): MonthRef {
  return { year: now.getFullYear(), month: now.getMonth() };
}

export function isInMonth(d: Date, r: MonthRef): boolean {
  return d.getFullYear() === r.year && d.getMonth() === r.month;
}

/** The `count` months ending at `last`, oldest first. */
export function monthsEndingAt(last: MonthRef, count: number): MonthRef[] {
  return Array.from({ length: count }, (_, i) => shiftMonth(last, i - count + 1));
}

const THIN_SPACE = String.fromCharCode(0x202f);
const NBSP = String.fromCharCode(0xa0);
const MINUS = String.fromCharCode(0x2212);

export interface MoneyFormat {
  /** Prefix positives with "+". Negatives always get "−". */
  sign?: boolean;
  decimals?: boolean;
}

/** European money format: "1 234,56 €" — thin-space grouping, comma decimals, real minus sign. */
export function fmtMoney(
  cents: number,
  { sign = false, decimals = true }: MoneyFormat = {},
): string {
  const abs = Math.abs(Math.round(cents));
  const whole = decimals ? Math.floor(abs / 100) : Math.round(abs / 100);
  let out = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, THIN_SPACE);
  if (decimals) out += ',' + String(abs % 100).padStart(2, '0');
  out += NBSP + '€';
  if (cents < 0 && abs > 0) return MINUS + out;
  return sign && abs > 0 ? '+' + out : out;
}

export function moneyColor(cents: number): string {
  return cents > 0 ? 'var(--pos)' : cents < 0 ? 'var(--neg)' : 'var(--ink)';
}

export function signedCents(m: MovementT): number {
  return m.isPositive ? m.quantityCents : -m.quantityCents;
}

export function fmtShortDate(d: Date): string {
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
}

export function fmtMonthYear(year: number, month: number): string {
  return `${MONTHS[month]} ${year}`;
}

/** "#2f6bf6" → "rgba(47,107,246,.07)" */
export function hexAlpha(hex: string, alpha: number): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}

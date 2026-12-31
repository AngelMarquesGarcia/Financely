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
export const PALETTE = Array.from({ length: 10 }, (_, i) => `var(--color-envelope-${i + 1})`);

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

/** That day of the month, or its last one if it doesn't have it. */
export function dayInMonth({ year, month }: MonthRef, day: number): Date {
  return new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate()));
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

/** Cents from what was typed ("12", "12,5", "12.50"): `null` if it's empty, `undefined` if it isn't an amount. */
export function parseAmount(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return undefined;
  return Math.round(Number(t.replace(',', '.')) * 100);
}

/** An amount as it's typed in a field: "12", "12,50". */
export function amountText(cents: number | null | undefined): string {
  return cents == null ? '' : (cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',');
}

export function moneyColor(cents: number): string {
  return cents > 0
    ? 'var(--color-positive)'
    : cents < 0
      ? 'var(--color-negative)'
      : 'var(--foreground)';
}

/**
 * A figure's colour. A change (`signed`) by its sign; a level (a balance, a budget), only when it's
 * negative: the sign and the colour always agree.
 */
export function figureColor(cents: number | null, signed: boolean): string {
  return cents == null || (!signed && cents > 0) ? 'var(--foreground)' : moneyColor(cents);
}

export function signedCents(m: MovementT): number {
  return m.isPositive ? m.quantityCents : -m.quantityCents;
}

/** "28 Apr", or "3 Dec '25" when it isn't the current year. */
export function fmtShortDate(d: Date, now = new Date()): string {
  const date = `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear()
    ? date
    : `${date} '${String(d.getFullYear()).slice(-2)}`;
}

/** "28 Apr 2026" */
export function fmtFullDate(d: Date): string {
  return `${d.getDate()} ${fmtMonthYearShort(d.getFullYear(), d.getMonth())}`;
}

/** "Dec 2026" */
export function fmtMonthYearShort(year: number, month: number): string {
  return `${MONTHS_SHORT[month]} ${year}`;
}

/** "December", or "December 2025" when it isn't this year's. */
export function fmtMonthName(year: number, month: number, now = new Date()): string {
  return year === now.getFullYear() ? MONTHS[month] : fmtMonthYear(year, month);
}

export function fmtMonthYear(year: number, month: number): string {
  return `${MONTHS[month]} ${year}`;
}

import type { OwnerMonth, YearMonth } from './types';

/** The month a date falls in (local time). */
export function yearMonthOf(date: Date): YearMonth {
  return { year: date.getFullYear(), month: date.getMonth() };
}

/** The month after `ym`. */
export function nextYearMonth(ym: YearMonth): YearMonth {
  return ym.month === 11 ? { year: ym.year + 1, month: 0 } : { year: ym.year, month: ym.month + 1 };
}

/** The month before `ym`. */
export function previousYearMonth(ym: YearMonth): YearMonth {
  return ym.month === 0 ? { year: ym.year - 1, month: 11 } : { year: ym.year, month: ym.month - 1 };
}

/** Negative if `a` is before `b`, 0 if the same month, positive if after. */
export function compareYearMonth(a: YearMonth, b: YearMonth): number {
  return a.year - b.year || a.month - b.month;
}

/** Whether two months are the same (either may be null). */
export function sameYearMonth(a: YearMonth | null, b: YearMonth | null): boolean {
  return a === null || b === null ? a === b : a.year === b.year && a.month === b.month;
}

/** The month a compound counts in; null if it counts in the year or each movement in its own. */
export function monthOfOwner(owner: OwnerMonth): YearMonth | null {
  return owner === 'yearly' ? null : owner;
}

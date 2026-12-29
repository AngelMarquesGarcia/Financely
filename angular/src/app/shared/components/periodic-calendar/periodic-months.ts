import type { MovementT, PeriodicMovementT } from '@shared/types';
import { type MonthRef, currentMonth, isInMonth, monthIndex } from '../../utils';
import { mostRecentFirst } from '../movement-list/movement-rows';

/**
 * What happened in a month with a periodic movement:
 * - `received`: it has movements, all confirmed.
 * - `tentative`: one of them waits to be confirmed.
 * - `none`: it should have had one and doesn't: skipped, paused, or its movement deleted or moved.
 * - `future`: it may still come.
 * - `before`: it hadn't started.
 */
export type PeriodicMonthState = 'received' | 'tentative' | 'none' | 'future' | 'before';

export interface PeriodicMonth extends MonthRef {
  state: PeriodicMonthState;
  /** Its movements that month, by their date, the most recent first. */
  movements: MovementT[];
}

type Schedule = Pick<PeriodicMovementT, 'startMonth' | 'lastCreatedMonth'>;

function stateOf(
  month: MonthRef,
  movements: MovementT[],
  { startMonth, lastCreatedMonth }: Schedule,
  current: MonthRef,
): PeriodicMonthState {
  if (movements.length) return movements.some((m) => m.isTentative) ? 'tentative' : 'received';
  const index = monthIndex(month);
  if (index < monthIndex(startMonth)) return 'before';
  if (index < monthIndex(current)) return 'none';
  // This month is over for it once the app took it as done: it was skipped.
  const done = lastCreatedMonth && index <= monthIndex(lastCreatedMonth);
  return done ? 'none' : 'future';
}

/** The twelve months of a year. `movements`: every one the periodic movement created. */
export function periodicMonths(
  schedule: Schedule,
  movements: MovementT[],
  year: number,
  today: Date,
): PeriodicMonth[] {
  const sorted = mostRecentFirst(movements);
  return Array.from({ length: 12 }, (_, month) => {
    const inMonth = sorted.filter((m) => isInMonth(m.date, { year, month }));
    return {
      year,
      month,
      movements: inMonth,
      state: stateOf({ year, month }, inMonth, schedule, currentMonth(today)),
    };
  });
}

/** The years worth showing: from its first month or movement to this year. */
export function periodicYears(
  { startMonth }: Schedule,
  movements: MovementT[],
  today: Date,
): { first: number; last: number } {
  const years = movements.map((m) => m.date.getFullYear());
  return {
    first: Math.min(startMonth.year, today.getFullYear(), ...years),
    last: Math.max(today.getFullYear(), ...years),
  };
}

import type { YearMonth } from '@shared/types';
import { movement } from '../../../../testing/fixtures';
import { periodicMonths, periodicYears } from './periodic-months';

const TODAY = new Date(2026, 5, 15);
const on = (month: number, day = 10, isTentative = false, year = 2026) =>
  movement({ date: new Date(year, month, day), isTentative });
const schedule = (startMonth: YearMonth, lastCreatedMonth: YearMonth | null) => ({
  startMonth,
  lastCreatedMonth,
});
const FEB = { year: 2026, month: 1 };

describe('periodicMonths', () => {
  it('tells what happened in each month', () => {
    const movements = [on(1), on(2, 3), on(2, 20), on(4, 10, true)];
    const months = periodicMonths(schedule(FEB, { year: 2026, month: 4 }), movements, 2026, TODAY);
    expect(months.map((m) => m.state)).toEqual([
      'before',
      'received',
      'received',
      'none',
      'tentative',
      ...Array<string>(7).fill('future'),
    ]);
    expect(months[2].movements.map((m) => m.date.getDate())).toEqual([20, 3]);
  });

  it('takes this month as future until it is skipped', () => {
    const june = (lastCreatedMonth: YearMonth) =>
      periodicMonths(schedule(FEB, lastCreatedMonth), [], 2026, TODAY)[5].state;
    expect(june({ year: 2026, month: 4 })).toBe('future');
    expect(june({ year: 2026, month: 5 })).toBe('none');
  });

  it('marks the past months of a paused one, after the last created', () => {
    const months = periodicMonths(schedule(FEB, FEB), [on(1)], 2026, TODAY);
    expect(months.slice(2, 6).map((m) => m.state)).toEqual(['none', 'none', 'none', 'future']);
  });

  it('is tentative with one to confirm among several', () => {
    const months = periodicMonths(schedule(FEB, FEB), [on(1), on(1, 12, true)], 2026, TODAY);
    expect(months[1].state).toBe('tentative');
    expect(months[1].movements).toHaveLength(2);
  });

  it('shows a movement dated before the start', () => {
    expect(periodicMonths(schedule(FEB, FEB), [on(0)], 2026, TODAY)[0].state).toBe('received');
  });
});

describe('periodicYears', () => {
  it('goes from the first month or movement to this year', () => {
    const start = schedule({ year: 2025, month: 3 }, null);
    expect(periodicYears(start, [], TODAY)).toEqual({ first: 2025, last: 2026 });
    expect(periodicYears(start, [on(0, 1, false, 2024)], TODAY).first).toBe(2024);
  });
});

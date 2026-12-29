import type { PeriodicMovementT } from '@shared/types';
import { CATEGORIES, ENVELOPES } from '../../../../testing/fixtures';
import { SPLIT } from '../money-fields/money-state';
import {
  type PeriodicFormState,
  dayOf,
  newPeriodicState,
  pastMovements,
  periodicErrorsOf,
  periodicStateOf,
  samePeriodicContent,
  toPeriodicEdit,
} from './periodic-form-state';

const TODAY = new Date(2026, 3, 28, 15, 30);
const state = (over: Partial<PeriodicFormState> = {}): PeriodicFormState => ({
  ...newPeriodicState(ENVELOPES, CATEGORIES, TODAY),
  name: 'Rent',
  amount: '-10',
  ...over,
});
const errorsOf = (over: Partial<PeriodicFormState>) => periodicErrorsOf(state(over), ENVELOPES);

describe('periodic movement form state', () => {
  it('starts this month, on today’s day', () => {
    expect(state()).toMatchObject({ day: '28', startMonth: { year: 2026, month: 3 } });
    expect(errorsOf({})).toEqual({});
  });

  it('reads the day of the month', () => {
    expect(['1', ' 31 ', '09'].map((day) => dayOf({ day }))).toEqual([1, 31, 9]);
    for (const day of ['', '0', '32', '1.5', '-1', 'x']) expect(dayOf({ day })).toBeNull();
  });

  describe('the movements of a past start', () => {
    const past = (month: number, day: string, year = 2026) =>
      pastMovements({ startMonth: { year, month }, day }, TODAY);

    it('has none when it starts this month, or while the day isn’t one', () => {
      expect(past(3, '1')).toBeNull();
      expect(past(1, '')).toBeNull();
    });

    it('counts this month’s from its day on', () => {
      const first = new Date(2025, 11, 28);
      expect(past(11, '28', 2025)).toEqual({ count: 5, first, last: new Date(2026, 3, 28) });
      expect(past(11, '29', 2025)).toMatchObject({ count: 4, last: new Date(2026, 2, 29) });
    });

    it('uses the last day of a shorter month', () => {
      expect(past(1, '31')).toEqual({
        count: 2,
        first: new Date(2026, 1, 28),
        last: new Date(2026, 2, 31),
      });
    });
  });

  it('says what is missing', () => {
    expect(
      Object.keys(errorsOf({ name: ' ', amount: '-', day: '40', categoryId: null })).sort(),
    ).toEqual(['amount', 'category', 'day', 'name']);
  });

  it('cannot start before its envelopes were created', () => {
    const newer = [ENVELOPES[0], { ...ENVELOPES[1], creationDate: new Date(2026, 2, 10) }];
    const error = (over: Partial<PeriodicFormState>) =>
      periodicErrorsOf(state({ startMonth: { year: 2026, month: 2 }, ...over }), newer).startMonth;
    expect(error({ envelopeId: 1, day: '9' })).toBeUndefined();
    expect(error({ envelopeId: 2, day: '10' })).toBeUndefined();
    expect(error({ envelopeId: 2, day: '9' })).toContain('“Food”');
    const split = [
      { key: 0, envelopeId: 1, amount: '4' },
      { key: 1, envelopeId: 2, amount: '6' },
    ];
    expect(error({ envelopeId: SPLIT, split, day: '9' })).toContain('“Food”');
  });

  it('gives back the periodic movement it was made from', () => {
    const p: PeriodicMovementT = {
      id: 1,
      accountId: 1,
      name: 'Gas',
      concept: 'ABC',
      quantityCents: 1000,
      isPositive: false,
      dayOfMonth: 31,
      categoryId: 1,
      envelopeIdMap: new Map([
        [1, 600],
        [2, 400],
      ]),
      additionalNotes: 'x',
      active: true,
      startMonth: { year: 2025, month: 10 },
      lastCreatedMonth: null,
    };
    const edit = toPeriodicEdit(periodicStateOf(p, [3], ENVELOPES.length));
    expect(p).toMatchObject(edit.periodic);
    expect(edit.periodic.envelopeIdMap).toEqual(p.envelopeIdMap);
    expect([edit.startMonth, edit.tagIds]).toEqual([p.startMonth, [3]]);
  });

  it('knows when there is something to lose', () => {
    const before = state();
    expect(samePeriodicContent(before, { ...before, startMonth: { month: 3, year: 2026 } })).toBe(
      true,
    );
    expect(samePeriodicContent(before, { ...before, day: '3' })).toBe(false);
    expect(samePeriodicContent(before, { ...before, startMonth: { year: 2026, month: 2 } })).toBe(
      false,
    );
  });
});

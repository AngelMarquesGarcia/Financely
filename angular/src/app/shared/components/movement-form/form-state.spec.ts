import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import {
  type FormState,
  SPLIT,
  type SplitRow,
  chooseType,
  errorsOf,
  newState,
  parseDate,
  sameContent,
  splitRest,
  stateOf,
  toEdit,
  typeAmount,
  upcomingState,
  withFreeRow,
} from './form-state';

const TODAY = new Date(2026, 3, 28, 15, 30);
const row = (envelopeId: number | null, amount: string, key = 0): SplitRow => ({
  key,
  envelopeId,
  amount,
});
const state = (over: Partial<FormState> = {}): FormState => ({
  ...newState(ENVELOPES, CATEGORIES, TODAY),
  name: 'Rent',
  amount: '-10',
  ...over,
});

describe('movement form state', () => {
  it('starts as an expense of today, in the defaults', () => {
    expect(newState(ENVELOPES, CATEGORIES, TODAY)).toMatchObject({
      isPositive: false,
      amount: '-',
      date: new Date(2026, 3, 28),
      envelopeId: 1,
      categoryId: 2,
    });
  });

  it('dates an upcoming one today, unless it is due or overdue', () => {
    const startsAt = (due: Date) => upcomingState(movement({ date: due }), 2, TODAY).date;
    expect(startsAt(new Date(2026, 3, 30))).toEqual(new Date(2026, 3, 28));
    expect(startsAt(new Date(2026, 3, 28))).toEqual(new Date(2026, 3, 28));
    expect(startsAt(new Date(2026, 3, 13))).toEqual(new Date(2026, 3, 13));
  });

  describe('the sign and the type', () => {
    it('typing the amount sets the type', () => {
      expect(typeAmount('50', false)).toEqual({ amount: '50', isPositive: true });
      expect(typeAmount('-50', true)).toEqual({ amount: '-50', isPositive: false });
      expect(typeAmount('−50', true)).toEqual({ amount: '-50', isPositive: false });
      expect(typeAmount('+50', false).isPositive).toBe(true);
    });

    it('emptying it keeps the type', () => {
      expect(typeAmount('', false)).toEqual({ amount: '', isPositive: false });
      expect(typeAmount('', true)).toEqual({ amount: '', isPositive: true });
    });

    it('choosing the type sets the sign', () => {
      expect(chooseType(false, '50')).toEqual({ amount: '-50', isPositive: false });
      expect(chooseType(true, '-50')).toEqual({ amount: '50', isPositive: true });
      expect(chooseType(false, '+50').amount).toBe('-50');
      expect(chooseType(false, '-50').amount).toBe('-50');
      expect(chooseType(false, '').amount).toBe('-');
    });
  });

  describe('a split', () => {
    it('opens a row when they are all complete, while there are envelopes left', () => {
      expect(withFreeRow([], 2)).toHaveLength(1);
      expect(withFreeRow([row(1, '')], 2)).toHaveLength(1);
      expect(withFreeRow([row(1, '0')], 2)).toHaveLength(1);
      expect(withFreeRow([row(1, '5')], 2)).toHaveLength(2);
      expect(withFreeRow([row(1, '5'), row(2, '5')], 2)).toHaveLength(2);
    });

    it('says what is missing, or in excess', () => {
      const rest = (...split: SplitRow[]) => splitRest(state({ envelopeId: SPLIT, split }));
      expect(rest(row(1, '4'), row(null, ''))).toBe(600);
      expect(rest(row(1, '4'), row(2, '6'))).toBe(0);
      expect(rest(row(1, '4'), row(2, '7,5'))).toBe(-150);
    });

    it('cannot say it with an amount that is not one, or without a split', () => {
      expect(splitRest(state({ envelopeId: SPLIT, split: [row(1, 'x')] }))).toBeNull();
      expect(splitRest(state({ envelopeId: SPLIT, amount: '-' }))).toBeNull();
      expect(splitRest(state())).toBeNull();
    });

    it('asks for what each row lacks', () => {
      const error = (...split: SplitRow[]) => errorsOf(state({ envelopeId: SPLIT, split })).split;
      expect(error(row(null, ''))).toContain('Add the envelopes');
      expect(error(row(null, '10'))).toContain('Pick an envelope');
      expect(error(row(1, '10'), row(2, ''))).toContain('Enter an amount');
      expect(error(row(1, '-10'))).toContain('without a sign');
      expect(error(row(1, '4'), row(2, '6'), row(null, ''))).toBeUndefined();
    });
  });

  it('says what is missing', () => {
    expect(errorsOf(state())).toEqual({});
    const empty = state({ name: ' ', amount: '-', date: null, categoryId: null, envelopeId: null });
    expect(Object.keys(errorsOf(empty))).toEqual([
      'name',
      'amount',
      'date',
      'category',
      'envelope',
    ]);
    expect(errorsOf(state({ amount: '-0' })).amount).toBeDefined();
    expect(errorsOf(state({ amount: '1.000,50' })).amount).toContain('12,50');
  });

  it('gives what to save', () => {
    expect(toEdit(state({ name: ' Rent ', concept: ' ', amount: '-10,5', tagIds: [3] }))).toEqual({
      movement: {
        name: 'Rent',
        concept: null,
        quantityCents: 1050,
        isPositive: false,
        date: new Date(2026, 3, 28),
        categoryId: 2,
        envelopeIdMap: new Map([[1, 1050]]),
        isAnomalous: false,
        additionalNotes: null,
      },
      tagIds: [3],
    });
  });

  it('gives back the movement it was made from', () => {
    for (const m of [
      movement({ quantityCents: 1050, concept: 'ABC', additionalNotes: 'x' }),
      movement({
        quantityCents: 1000,
        isPositive: true,
        split: [
          [1, 600],
          [2, 400],
        ],
      }),
    ]) {
      const { movement: saved } = toEdit(stateOf(m, [], ENVELOPES.length));
      expect(m).toMatchObject(saved);
      expect(saved.envelopeIdMap).toEqual(m.envelopeIdMap);
    }
  });

  it('knows when there is something to lose', () => {
    const before = state();
    expect(sameContent(before, { ...before, split: [row(null, '', 9)] })).toBe(true);
    expect(sameContent(before, { ...before, tagIds: [1] })).toBe(false);
    expect(sameContent(before, { ...before, amount: '10', isPositive: true })).toBe(false);
  });

  it('reads dates, day first', () => {
    expect(parseDate('28/4/2026')).toEqual(new Date(2026, 3, 28));
    expect(parseDate('1-12-26')).toEqual(new Date(2026, 11, 1));
    for (const text of ['31/02/2026', '4/28/2026', 'today', '']) expect(parseDate(text)).toBeNull();
  });
});

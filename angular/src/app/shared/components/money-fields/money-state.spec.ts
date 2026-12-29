import { ENVELOPES } from '../../../../testing/fixtures';
import {
  type MoneyState,
  SPLIT,
  type SplitRow,
  chooseType,
  moneyErrors,
  newMoney,
  splitRest,
  typeAmount,
  withFreeRow,
} from './money-state';

const row = (envelopeId: number | null, amount: string, key = 0): SplitRow => ({
  key,
  envelopeId,
  amount,
});
const state = (over: Partial<MoneyState> = {}): MoneyState => ({
  ...newMoney(ENVELOPES),
  amount: '-10',
  ...over,
});

describe('money state', () => {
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
      const error = (...split: SplitRow[]) =>
        moneyErrors(state({ envelopeId: SPLIT, split })).split;
      expect(error(row(null, ''))).toContain('Add the envelopes');
      expect(error(row(null, '10'))).toContain('Pick an envelope');
      expect(error(row(1, '10'), row(2, ''))).toContain('Enter an amount');
      expect(error(row(1, '-10'))).toContain('without a sign');
      expect(error(row(1, '4'), row(2, '6'), row(null, ''))).toBeUndefined();
    });
  });
});

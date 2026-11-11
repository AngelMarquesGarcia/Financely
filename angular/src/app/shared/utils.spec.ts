import { fmtMoney, monthsEndingAt, shiftMonth } from './utils';

/** Normalise the thin/no-break spaces and the real minus sign so expectations stay readable. */
const plain = (s: string) => s.replace(/\s/g, ' ').replace(String.fromCharCode(0x2212), '-');

describe('fmtMoney', () => {
  it('formats cents European-style', () => {
    expect(plain(fmtMoney(123456))).toBe('1 234,56 €');
    expect(plain(fmtMoney(5))).toBe('0,05 €');
  });

  it('uses a minus for negatives and "+" only when asked', () => {
    expect(plain(fmtMoney(-2250))).toBe('-22,50 €');
    expect(plain(fmtMoney(2250, { sign: true }))).toBe('+22,50 €');
    expect(plain(fmtMoney(0, { sign: true }))).toBe('0,00 €');
  });

  it('can drop decimals', () => {
    expect(plain(fmtMoney(-146250, { decimals: false }))).toBe('-1 463 €');
  });
});

describe('month helpers', () => {
  it('shifts across year boundaries', () => {
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth({ year: 2025, month: 11 }, 1)).toEqual({ year: 2026, month: 0 });
  });

  it('lists months ending at a given one, oldest first', () => {
    expect(monthsEndingAt({ year: 2026, month: 1 }, 3)).toEqual([
      { year: 2025, month: 11 },
      { year: 2026, month: 0 },
      { year: 2026, month: 1 },
    ]);
  });
});

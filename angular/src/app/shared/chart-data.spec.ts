import { CATEGORIES, ENVELOPES, movement } from '../../testing/fixtures';
import { barData, donutSlices, groupTotals } from './chart-data';

const lk = { envelopes: ENVELOPES, categories: CATEGORIES };

describe('groupTotals', () => {
  const movs = [
    movement({ quantityCents: 3000 }), // Food expense
    movement({
      quantityCents: 1000,
      split: [
        [1, 400],
        [2, 600],
      ],
    }), // split expense
    movement({ quantityCents: 200000, isPositive: true, categoryId: 2, split: [[1, 200000]] }),
  ];

  it('attributes split movements to each envelope by its share', () => {
    const totals = groupTotals(movs, 'expense', 'envelope', lk);
    expect(totals.map((t) => [t.label, t.value])).toEqual([
      ['Food', 3600],
      ['Main', 400],
    ]);
  });

  it('keeps the sign for cash flow and drops empty groups', () => {
    const totals = groupTotals(movs, 'cashflow', 'envelope', lk);
    expect(totals.map((t) => [t.label, t.value])).toEqual([
      ['Main', 199600],
      ['Food', -3600],
    ]);
    expect(groupTotals(movs, 'income', 'category', lk)).toHaveLength(1);
  });
});

describe('donutSlices', () => {
  it('sizes slices by magnitude and returns nothing for no data', () => {
    const slices = donutSlices([
      { key: 'a', label: 'A', color: '#000', value: 300 },
      { key: 'b', label: 'B', color: '#000', value: -100 },
    ]);
    expect(slices.map((s) => s.pct)).toEqual([75, 25]);
    expect(donutSlices([])).toEqual([]);
  });
});

describe('barData', () => {
  it('builds one value per month per group', () => {
    const months = [
      { year: 2026, month: 2 },
      { year: 2026, month: 3 },
    ];
    const data = barData(
      [
        movement({ quantityCents: 500, date: new Date(2026, 2, 3) }),
        movement({ quantityCents: 700 }),
      ],
      'expense',
      'envelope',
      months,
      lk,
    );
    expect(data.periods.map((p) => p.label)).toEqual(["Mar '26", "Apr '26"]);
    expect(data.groups).toHaveLength(1);
    expect(data.groups[0].values).toEqual([500, 700]);
    expect(data.max).toBe(700);
  });
});

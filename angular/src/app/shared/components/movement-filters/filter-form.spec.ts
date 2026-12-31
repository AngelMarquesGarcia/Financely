import type { MovementFilter } from '@shared/types';
import { amountError, emptyForm, fromFilter, setInSections, toFilter } from './filter-form';
import { parseAmount } from '../../utils';

describe('filter form', () => {
  it('leaves out what does not filter', () => {
    expect(toFilter(emptyForm(1))).toEqual({ accountId: 1 });
    expect(toFilter({ ...emptyForm(1), query: '  ' })).toEqual({ accountId: 1 });
  });

  it('takes whole months, either end open', () => {
    const form = emptyForm(1);
    expect(
      toFilter({ ...form, from: { year: 2026, month: 0 }, to: { year: 2028, month: 1 } }).date,
    ).toEqual({ from: '2026-01-01', to: '2028-02-29' });
    expect(toFilter({ ...form, to: { year: 2026, month: 11 } }).date).toEqual({ to: '2026-12-31' });
  });

  it('gives back the filter it was made from', () => {
    const filter: MovementFilter = {
      accountId: 2,
      date: { from: '2026-03-01', to: '2026-04-30' },
      isPositive: false,
      envelopeIds: [3, 4],
      categoryIds: [5],
      tags: { ids: [6], matchAll: false },
      amount: { from: 1250, to: 10000 },
      text: { query: 'café', field: 'name', condition: 'exact' },
    };
    expect(toFilter(fromFilter(filter, 1))).toEqual(filter);
  });

  it('counts what is set in each section', () => {
    expect(setInSections(emptyForm(1))).toEqual({ date: 0, amount: 0, entities: 0, text: 0 });
    expect(
      setInSections({
        ...emptyForm(1),
        to: { year: 2026, month: 0 },
        amountFrom: '1',
        amountTo: '2',
        type: 'expense',
        envelopes: [1, 2],
        tags: [3],
        query: 'a',
      }),
    ).toEqual({ date: 1, amount: 2, entities: 2, text: 1 });
  });

  it('uses the default account when the filter has none', () => {
    expect(fromFilter({}, 7)).toEqual(emptyForm(7));
  });

  it('reads amounts with a comma or a point', () => {
    expect(['', '12', '12,5', '12.50', '0,29'].map(parseAmount)).toEqual([
      null,
      1200,
      1250,
      1250,
      29,
    ]);
    expect(['-1', 'abc', '1,234', '1.000,50'].map(parseAmount)).toEqual(Array(4).fill(undefined));
  });

  it('says why the amounts cannot be used', () => {
    const form = emptyForm(1);
    expect(amountError(form)).toBeNull();
    expect(amountError({ ...form, amountFrom: 'x' })).toContain('like 12,50');
    expect(amountError({ ...form, amountFrom: '20', amountTo: '10' })).toContain('smaller');
  });
});

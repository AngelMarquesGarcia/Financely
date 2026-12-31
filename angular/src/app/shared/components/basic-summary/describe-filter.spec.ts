import type { MovementFilter } from '@shared/types';
import { type FilterNames, filterLines, filterTitle } from './describe-filter';

const names: FilterNames = {
  accounts: [{ id: 1, name: 'Everyday' }],
  envelopes: [
    { id: 1, name: 'Groceries' },
    { id: 2, name: 'Leisure' },
    { id: 3, name: 'Savings' },
  ],
  categories: [{ id: 1, name: 'Food' }],
  tags: [{ id: 1, name: 'Shared' }],
};
const title = (filter: MovementFilter) => filterTitle(filterLines(filter, names));
const december = { from: '2026-12-01', to: '2026-12-31' };

describe('filterTitle', () => {
  it('is the only filter there is', () => {
    expect(title({ accountId: 1, envelopeIds: [1] })).toBe('Groceries');
    expect(title({ accountId: 1, isPositive: false })).toBe('Expenses');
  });

  it('names up to two of the same kind, then counts them', () => {
    expect(title({ accountId: 1, envelopeIds: [1, 2] })).toBe('Groceries and Leisure');
    expect(title({ accountId: 1, envelopeIds: [1, 2, 3] })).toBe('3 envelopes');
  });

  it('is only what was searched for, for a text', () => {
    const text = { query: 'dinner', field: 'name', condition: 'contains' } as const;
    expect(title({ accountId: 1, text })).toBe('“dinner”');
    expect(filterLines({ accountId: 1, text }, names)).toContainEqual(
      expect.objectContaining({ label: 'Text', value: 'Name contains “dinner”' }),
    );
  });

  it('is "search results" for several kinds', () => {
    expect(title({ accountId: 1, envelopeIds: [1], categoryIds: [1] })).toBe('search results');
  });

  it('has the dates on their own, or after the only filter', () => {
    const of = (from?: string, to?: string) =>
      title({ accountId: 1, envelopeIds: [1], date: { from, to } });
    expect(title({ accountId: 1, date: december })).toBe('December 2026');
    expect(of('2026-12-01', '2026-12-31')).toBe('Groceries, December 2026');
    expect(of('2026-05-01', '2026-12-31')).toBe('Groceries, May – Dec 2026');
    expect(of('2025-12-01', '2026-01-31')).toBe('Groceries, Dec 2025 – Jan 2026');
    expect(of('2026-05-01')).toBe('Groceries, since May 2026');
    expect(of(undefined, '2026-05-31')).toBe('Groceries, until May 2026');
    expect(title({ accountId: 1 })).toBe('all movements');
  });
});

describe('filterLines', () => {
  it('has a line for each active filter', () => {
    const lines = filterLines(
      {
        accountId: 1,
        date: { from: '2026-11-01' },
        amount: { to: 5_000 },
        envelopeIds: [1, 2, 3],
      },
      names,
    );
    expect(lines.map((l) => `${l.label}: ${l.value}`.replace(/\s/g, ' '))).toEqual([
      'Account: Everyday',
      'Date: Since November 2026',
      'Amount: At most 50,00 €',
      'Envelopes: Groceries, Leisure, Savings',
    ]);
  });
});

import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import type { CompoundMovementT } from '@shared/types';
import { buildMovementRows } from './movement-rows';

describe('buildMovementRows', () => {
  it('puts the most recent first, and the last added first within a day', () => {
    const rows = buildMovementRows(
      [
        movement({ id: 1, date: new Date(2026, 3, 10) }),
        movement({ id: 2, date: new Date(2026, 3, 12) }),
        movement({ id: 3, date: new Date(2026, 3, 10) }),
      ],
      ENVELOPES,
    );
    expect(rows.map((r) => r.id)).toEqual([2, 3, 1]);
  });

  it('gives each envelope its signed share', () => {
    const split: [number, number][] = [
      [1, 600],
      [2, 400],
    ];
    const [row] = buildMovementRows([movement({ split })], ENVELOPES, CATEGORIES);
    expect(row.envelopes.map((e) => [e.name, e.signedCents])).toEqual([
      ['Main', -600],
      ['Food', -400],
    ]);
    expect(row.category?.label).toBe('🛒 Groceries');
  });

  describe('in a list of only some envelopes', () => {
    const split: [number, number][] = [
      [1, 600],
      [2, 400],
    ];
    const build = (only: number[] | null, over = {}) =>
      buildMovementRows(
        [movement({ split, quantityCents: 1000, ...over })],
        ENVELOPES,
        [],
        {},
        [],
        only,
      )[0];

    it('shows only its part in them, and keeps the rest apart', () => {
      const row = build([2]);
      expect(row.envelopes.map((e) => e.name)).toEqual(['Food']);
      expect(row.others.map((e) => e.name)).toEqual(['Main']);
      expect(row).toMatchObject({ signedCents: -400 });
      expect(row.notes).toHaveLength(1);
    });

    it('is a whole one when all its envelopes are in the list, or the list has no limit', () => {
      for (const only of [[1, 2, 3], null])
        expect(build(only)).toMatchObject({ signedCents: -1000, others: [], notes: [] });
    });

    it('keeps the sign of an income', () => {
      expect(build([1], { isPositive: true }).signedCents).toBe(600);
    });

    it('shows whole a movement in none of them, which should not be there', () => {
      expect(build([9])).toMatchObject({ signedCents: -1000, others: [] });
    });
  });

  it('gives one note per reason', () => {
    const [both, plain] = buildMovementRows(
      [movement({ id: 2, isTentative: true, isAnomalous: true }), movement({ id: 1 })],
      ENVELOPES,
    );
    expect(both).toMatchObject({ anomalous: true, muted: false });
    expect(both.rowClass).toContain('bg-tentative-row');
    expect(both.notes).toHaveLength(2);
    expect(plain).toMatchObject({ anomalous: false, muted: false, notes: [] });
  });

  describe('a movement of a group', () => {
    const group = (ownerMonth: CompoundMovementT['ownerMonth']): CompoundMovementT => ({
      id: 7,
      accountId: 1,
      name: 'Trip',
      isCancelable: false,
      ownerMonth,
      isAnomalous: false,
      notes: null,
    });
    // In April 2026.
    const build = (ownerMonth: CompoundMovementT['ownerMonth']) =>
      buildMovementRows([movement({ parentId: 7 })], ENVELOPES, [], {}, [group(ownerMonth)])[0];

    it('is greyed out when the group counts in another month', () => {
      const row = build({ year: 2026, month: 4 });
      expect(row.muted).toBe(true);
      expect(row.notes).toEqual(['Part of "Trip", which counts in May 2026 instead.']);
    });

    it('is greyed out when the group counts in the year', () => {
      const row = build('yearly');
      expect(row.muted).toBe(true);
      expect(row.notes).toEqual(['Part of "Trip", which counts in the year as a whole instead.']);
    });

    it('is a normal one in the month the group counts in, or without one', () => {
      expect(build({ year: 2026, month: 3 })).toMatchObject({ muted: false, notes: [] });
      expect(build(null)).toMatchObject({ muted: false, notes: [] });
    });
  });
});

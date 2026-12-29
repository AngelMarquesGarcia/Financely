import type { CompoundMovementT, MovementT } from '@shared/types';
import { movement } from '../../../../testing/fixtures';
import {
  type CompoundFormState,
  canJoin,
  compoundErrorsOf,
  compoundStateOf,
  mixesEnvelopes,
  monthsOf,
  newCompoundState,
  ownerMonthOf,
  sameCompoundContent,
  toCompoundEdit,
} from './compound-form-state';

const MARCH = { year: 2026, month: 2 };
const APRIL = { year: 2026, month: 3 };
const JUNE = { year: 2026, month: 5 };
const at = (month: number, over: Partial<MovementT> = {}) =>
  movement({ date: new Date(2026, month, 10), ...over });
const GROUP: CompoundMovementT = {
  id: 7,
  accountId: 1,
  name: 'Trip',
  isCancelable: false,
  ownerMonth: APRIL,
  isAnomalous: false,
  notes: null,
};
const created = (id: number, m: MovementT) => ({ id, edit: { movement: m, tagIds: [3] } });
const state = (over: Partial<CompoundFormState>): CompoundFormState => ({
  ...newCompoundState([]),
  ...over,
});

describe('ownerMonthOf', () => {
  it('is the earliest month until one is chosen', () => {
    const s = state({ existing: [at(3), at(2)], created: [created(-1, at(5))] });
    expect(monthsOf(s)).toEqual([MARCH, APRIL, JUNE]);
    expect(ownerMonthOf(s)).toEqual(MARCH);
    expect(ownerMonthOf({ ...s, chosenMonth: JUNE })).toEqual(JUNE);
    expect(ownerMonthOf({ ...s, chosenMonth: null })).toBeNull();
    expect(ownerMonthOf({ ...s, chosenMonth: 'yearly' })).toBe('yearly');
    expect(ownerMonthOf(state({}))).toBeNull();
  });

  it('moves to the earliest when the chosen one has no movements left, and back if it does again', () => {
    const s = state({ existing: [at(2)], chosenMonth: APRIL });
    expect(ownerMonthOf(s)).toEqual(MARCH);
    expect(ownerMonthOf({ ...s, existing: [at(2), at(3)] })).toEqual(APRIL);
  });

  it('keeps a stored one that never had movements', () => {
    const s = compoundStateOf({ ...GROUP, ownerMonth: JUNE }, [at(2), at(3)]);
    expect(ownerMonthOf(s, JUNE)).toEqual(JUNE);
    expect(ownerMonthOf({ ...s, chosenMonth: APRIL }, JUNE)).toEqual(APRIL);
  });
});

describe('canJoin', () => {
  const inFood = at(3, { envelopeIdMap: new Map([[2, 100]]) });
  const s = state({ existing: [inFood] });

  it.each<[string, Partial<MovementT>]>([
    [
      'split',
      {
        envelopeIdMap: new Map([
          [1, 1],
          [2, 1],
        ]),
      },
    ],
    ['periodic', { templateId: 1 }],
    ['tentative', { isTentative: true }],
    ['in another group', { parentId: 8 }],
  ])('refuses one that is %s', (_, over) => {
    expect(canJoin(at(3, over), s, 7)).toBe(false);
  });

  it('refuses one that is already in, and lets one just taken out come back', () => {
    expect(canJoin(inFood, s, 7)).toBe(false);
    expect(canJoin(at(3, { parentId: 7 }), s, 7)).toBe(true);
    expect(canJoin(at(3, { parentId: 7 }), s, null)).toBe(false);
  });

  it('asks for the same envelope only in a cancelable group', () => {
    const inMain = at(3, { envelopeIdMap: new Map([[1, 100]]) });
    expect(canJoin(inMain, s, 7)).toBe(true);
    expect(canJoin(inMain, { ...s, isCancelable: true }, 7)).toBe(false);
    expect(canJoin(inMain, state({ isCancelable: true }), 7)).toBe(true);
    const mixed = state({ existing: [inFood, inMain] });
    expect(mixesEnvelopes(mixed)).toBe(false);
    expect(mixesEnvelopes({ ...mixed, isCancelable: true })).toBe(true);
  });
});

describe('the group form: what it saves', () => {
  it('needs a name and two movements, new ones included', () => {
    expect(Object.keys(compoundErrorsOf(state({ existing: [at(3)] }), true))).toEqual([
      'name',
      'movements',
    ]);
    const ok = state({ name: 'A', existing: [at(3)], created: [created(-1, at(3))] });
    expect(compoundErrorsOf(ok, true)).toEqual({});
  });

  it('gives what changed of its movements', () => {
    const [a, b, c] = [at(3), at(3), at(3)];
    const s = {
      ...compoundStateOf(GROUP, [a, b]),
      name: ' Trip 2 ',
      notes: ' ',
      existing: [b, c],
      created: [created(-1, at(3, { name: 'New' }))],
    };
    const edit = toCompoundEdit(s, [a.id, b.id], APRIL);
    expect(edit.fields).toEqual({
      name: 'Trip 2',
      isCancelable: false,
      isAnomalous: false,
      notes: null,
      ownerMonth: APRIL,
    });
    expect(edit.members.addIds).toEqual([c.id]);
    expect(edit.members.removeIds).toEqual([a.id]);
    expect(edit.members.newChildren).toMatchObject([{ name: 'New', tagIds: [3] }]);
  });

  it('knows whether there is something to lose', () => {
    const [a, b] = [at(3), at(3)];
    const s = compoundStateOf(GROUP, [a, b]);
    expect(sameCompoundContent(s, { ...s, existing: [b, a] })).toBe(true);
    expect(sameCompoundContent(s, { ...s, existing: [a] })).toBe(false);
    expect(sameCompoundContent(s, { ...s, chosenMonth: null })).toBe(false);
    expect(sameCompoundContent(s, { ...s, created: [created(-1, a)] })).toBe(false);
  });
});

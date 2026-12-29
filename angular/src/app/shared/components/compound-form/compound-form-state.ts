import type {
  CompoundMembersEdit,
  CompoundMovementT,
  MovementT,
  NewCompoundChild,
  NewCompoundFields,
  OwnerMonth,
  YearMonth,
} from '@shared/types';
import { compareYearMonth, sameYearMonth, yearMonthOf } from '@shared/year-month';
import type { MovementEdit } from '../movement-form/form-state';

/** A movement created in the form, which doesn't exist until the group is saved. */
export interface NewMember {
  /** Negative, so it's no movement's. */
  id: number;
  edit: MovementEdit;
}

/** What the group's form holds while it's being edited. */
export interface CompoundFormState {
  name: string;
  isCancelable: boolean;
  isAnomalous: boolean;
  notes: string;
  /** The user's choice, or the stored one. `undefined`: the earliest one. */
  chosenMonth: OwnerMonth | undefined;
  /** The movements it takes from the existing ones. */
  existing: MovementT[];
  created: NewMember[];
}

/** What the form gives to be saved. The rest of the group isn't the form's business. */
export interface CompoundEdit {
  fields: Omit<NewCompoundFields, 'accountId'>;
  /** For a new group, `addIds` and `newChildren` are all its movements. */
  members: CompoundMembersEdit;
}

export const newCompoundState = (movements: MovementT[]): CompoundFormState => ({
  name: '',
  isCancelable: false,
  isAnomalous: false,
  notes: '',
  chosenMonth: undefined,
  existing: movements,
  created: [],
});

export const compoundStateOf = (
  compound: CompoundMovementT,
  movements: MovementT[],
): CompoundFormState => ({
  name: compound.name,
  isCancelable: compound.isCancelable,
  isAnomalous: compound.isAnomalous,
  notes: compound.notes ?? '',
  chosenMonth: compound.ownerMonth,
  existing: movements,
  created: [],
});

/** One created in the form, as the lists show movements. */
const asMovement = ({ id, edit }: NewMember, accountId: number): MovementT => ({
  ...edit.movement,
  id,
  accountId,
  templateId: null,
  isTentative: false,
  parentId: null,
});

/** All its movements, the ones created in the form included, with their negative ids. */
export const membersOf = (state: CompoundFormState, accountId = 0): MovementT[] => [
  ...state.existing,
  ...state.created.map((c) => asMovement(c, accountId)),
];

/** The months its movements are in, earliest first. */
export function monthsOf(state: CompoundFormState): YearMonth[] {
  const months = membersOf(state).map((m) => yearMonthOf(m.date));
  return months
    .filter((month, i) => months.findIndex((other) => sameYearMonth(month, other)) === i)
    .sort(compareYearMonth);
}

/**
 * Where the group counts. A chosen month stays unless none of its movements is in it any more, and
 * then it's the earliest. `untouched` is the stored one when it never had any: it stays until another is chosen.
 */
export function ownerMonthOf(
  state: CompoundFormState,
  untouched: YearMonth | null = null,
): OwnerMonth {
  const { chosenMonth } = state;
  if (chosenMonth === null || chosenMonth === 'yearly') return chosenMonth;
  const months = monthsOf(state);
  if (chosenMonth) {
    const isThere = months.some((month) => sameYearMonth(month, chosenMonth));
    if (isThere || sameYearMonth(chosenMonth, untouched)) return chosenMonth;
  }
  return months[0] ?? chosenMonth ?? null;
}

/** The envelopes its movements are in. */
export const envelopeIdsOf = (state: CompoundFormState): number[] => [
  ...new Set(membersOf(state).flatMap((m) => [...m.envelopeIdMap.keys()])),
];

/** Every movement of a cancelable group has to be in the same envelope. */
export const mixesEnvelopes = (state: CompoundFormState): boolean =>
  state.isCancelable && envelopeIdsOf(state).length > 1;

/**
 * Whether an existing movement can be added: not split, periodic or tentative, nor in another group; and
 * in a cancelable one, in the envelope of the rest. One just taken out of this group can come back.
 */
export function canJoin(
  m: MovementT,
  state: CompoundFormState,
  compoundId: number | null,
): boolean {
  if (state.existing.some((e) => e.id === m.id)) return false;
  if (m.envelopeIdMap.size !== 1 || m.templateId !== null || m.isTentative) return false;
  if (m.parentId !== null && m.parentId !== compoundId) return false;
  const envelopes = state.isCancelable ? envelopeIdsOf(state) : [];
  return envelopes.length !== 1 || m.envelopeIdMap.has(envelopes[0]);
}

export type CompoundFormErrors = Partial<Record<'name' | 'movements', string>>;

/** What keeps it from being saved, but for its movements being in several envelopes: it has its banner. */
export function compoundErrorsOf(state: CompoundFormState, isNew: boolean): CompoundFormErrors {
  const errors: CompoundFormErrors = {};
  if (!state.name.trim()) errors.name = 'Enter a name.';
  if (state.existing.length + state.created.length < 2)
    errors.movements = isNew
      ? 'A group needs at least two movements.'
      : 'A group needs at least two movements. To undo it, delete it from its detail: its movements stay.';
  return errors;
}

export const newChildOf = ({ edit }: NewMember): NewCompoundChild => ({
  ...edit.movement,
  tagIds: edit.tagIds,
});

/** What to save, against the movements the stored group has (none, for a new one). */
export function toCompoundEdit(
  state: CompoundFormState,
  storedIds: number[],
  ownerMonth: OwnerMonth,
): CompoundEdit {
  const ids = state.existing.map((m) => m.id);
  return {
    fields: {
      name: state.name.trim(),
      isCancelable: state.isCancelable,
      isAnomalous: state.isAnomalous,
      notes: state.notes.trim() || null,
      ownerMonth,
    },
    members: {
      addIds: ids.filter((id) => !storedIds.includes(id)),
      newChildren: state.created.map(newChildOf),
      removeIds: storedIds.filter((id) => !ids.includes(id)),
    },
  };
}

/** Whether they'd save the same, to know if there's something to lose. */
export function sameCompoundContent(a: CompoundFormState, b: CompoundFormState): boolean {
  const content = (s: CompoundFormState): string =>
    JSON.stringify([
      s.name.trim(),
      s.isCancelable,
      s.isAnomalous,
      s.notes.trim(),
      s.chosenMonth === undefined ? 'earliest' : s.chosenMonth,
      s.existing.map((m) => m.id).sort((x, y) => x - y),
      s.created.map((c) => c.id),
    ]);
  return content(a) === content(b);
}

import type { CategoryT, EnvelopeT, PeriodicMovementT, YearMonth } from '@shared/types';
import { currentMonth, dayInMonth, fmtFullDate, monthIndex, shiftMonth } from '../../utils';
import {
  type MoneyErrors,
  type MoneyState,
  moneyContent,
  moneyEdit,
  moneyErrors,
  moneyOf,
  newMoney,
} from '../money-fields/money-state';

/** What the periodic movement's form holds while it's being edited. */
export interface PeriodicFormState extends MoneyState {
  name: string;
  concept: string;
  /** Of the month, as typed. */
  day: string;
  startMonth: YearMonth;
  categoryId: number | null;
  tagIds: number[];
  notes: string;
}

/** What the form gives to be saved. The rest of the periodic movement isn't the form's business. */
export interface PeriodicEdit {
  periodic: Pick<
    PeriodicMovementT,
    | 'name'
    | 'concept'
    | 'quantityCents'
    | 'isPositive'
    | 'dayOfMonth'
    | 'categoryId'
    | 'envelopeIdMap'
    | 'additionalNotes'
  >;
  /** Only chosen when it's created. */
  startMonth: YearMonth;
  tagIds: number[];
}

/** A new one: an expense from this month on, on today's day, in the default envelope and category. */
export const newPeriodicState = (
  envelopes: EnvelopeT[],
  categories: CategoryT[],
  today: Date,
): PeriodicFormState => ({
  name: '',
  concept: '',
  ...newMoney(envelopes),
  day: String(today.getDate()),
  startMonth: currentMonth(today),
  categoryId: categories.find((c) => c.isDefault)?.id ?? null,
  tagIds: [],
  notes: '',
});

export const periodicStateOf = (
  p: PeriodicMovementT,
  tagIds: number[],
  envelopeCount: number,
): PeriodicFormState => ({
  name: p.name,
  concept: p.concept ?? '',
  ...moneyOf(p, envelopeCount),
  day: String(p.dayOfMonth),
  startMonth: p.startMonth,
  categoryId: p.categoryId,
  tagIds,
  notes: p.additionalNotes ?? '',
});

/** `null` if what's typed isn't a day from 1 to 31. */
export function dayOf({ day }: Pick<PeriodicFormState, 'day'>): number | null {
  const n = /^\s*\d{1,2}\s*$/.test(day) ? Number(day) : 0;
  return n >= 1 && n <= 31 ? n : null;
}

/** The movements that saving a new one that starts in the past creates with it: one a month. */
export interface PastMovements {
  count: number;
  first: Date;
  last: Date;
}

/** `null` if it creates none: it starts this month. This month's is one of them once its day has come. */
export function pastMovements(
  state: Pick<PeriodicFormState, 'day' | 'startMonth'>,
  today: Date,
): PastMovements | null {
  const day = dayOf(state);
  const current = currentMonth(today);
  if (!day || monthIndex(state.startMonth) >= monthIndex(current)) return null;
  const isDue = dayInMonth(current, day) <= today;
  const last = isDue ? current : shiftMonth(current, -1);
  return {
    count: monthIndex(last) - monthIndex(state.startMonth) + 1,
    first: dayInMonth(state.startMonth, day),
    last: dayInMonth(last, day),
  };
}

export type PeriodicFormErrors = MoneyErrors &
  Partial<Record<'name' | 'day' | 'startMonth' | 'category', string>>;

/** What keeps it from being saved, by field, but for a split that doesn't add up: it has its banner. */
export function periodicErrorsOf(
  state: PeriodicFormState,
  envelopes: EnvelopeT[],
): PeriodicFormErrors {
  const errors: PeriodicFormErrors = moneyErrors(state);
  if (!state.name.trim()) errors.name = 'Enter a name.';
  if (state.categoryId == null) errors.category = 'Pick a category.';
  const day = dayOf(state);
  if (!day) errors.day = 'Enter a day, from 1 to 31.';
  else if (!errors.envelope && !errors.split) {
    // An envelope is never older than its account, so this covers the account too.
    const used = moneyEdit(state).envelopeIdMap;
    const first = dayInMonth(state.startMonth, day);
    const newer = envelopes.find((e) => used.has(e.id) && e.creationDate > first);
    if (newer)
      errors.startMonth = `Its first movement would be on ${fmtFullDate(first)}, but the envelope “${newer.name}” was created on ${fmtFullDate(newer.creationDate)}.`;
  }
  return errors;
}

/** What to save. Only for a state with no errors and a split that adds up. */
export function toPeriodicEdit(state: PeriodicFormState): PeriodicEdit {
  const dayOfMonth = dayOf(state);
  if (!dayOfMonth || state.categoryId == null) throw new Error('The form has errors');
  return {
    periodic: {
      name: state.name.trim(),
      concept: state.concept.trim() || null,
      ...moneyEdit(state),
      dayOfMonth,
      categoryId: state.categoryId,
      additionalNotes: state.notes.trim() || null,
    },
    startMonth: state.startMonth,
    tagIds: state.tagIds,
  };
}

/** Whether they'd save the same, to know if there's something to lose. */
export function samePeriodicContent(a: PeriodicFormState, b: PeriodicFormState): boolean {
  const content = (s: PeriodicFormState): string =>
    JSON.stringify({
      ...s,
      tagIds: [...s.tagIds].sort((x, y) => x - y),
      startMonth: monthIndex(s.startMonth),
      ...moneyContent(s),
    });
  return content(a) === content(b);
}

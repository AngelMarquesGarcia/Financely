import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';
import {
  type MoneyState,
  moneyContent,
  moneyEdit,
  moneyErrors,
  moneyOf,
  newMoney,
} from '../money-fields/money-state';

/** What the movement form holds while it's being edited. */
export interface FormState extends MoneyState {
  name: string;
  concept: string;
  /** `null` while what's typed isn't a date. */
  date: Date | null;
  categoryId: number | null;
  tagIds: number[];
  isAnomalous: boolean;
  notes: string;
}

/** What the form gives to be saved. The rest of the movement isn't the form's business. */
export interface MovementEdit {
  movement: Pick<
    MovementT,
    | 'name'
    | 'concept'
    | 'quantityCents'
    | 'isPositive'
    | 'date'
    | 'categoryId'
    | 'envelopeIdMap'
    | 'isAnomalous'
    | 'additionalNotes'
  >;
  tagIds: number[];
}

const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** A new movement: an expense of today, in the default envelope and category. */
export function newState(envelopes: EnvelopeT[], categories: CategoryT[], today: Date): FormState {
  return {
    name: '',
    concept: '',
    ...newMoney(envelopes),
    date: startOfDay(today),
    categoryId: categories.find((c) => c.isDefault)?.id ?? null,
    tagIds: [],
    isAnomalous: false,
    notes: '',
  };
}

export function stateOf(m: MovementT, tagIds: number[], envelopeCount: number): FormState {
  return {
    name: m.name,
    concept: m.concept ?? '',
    ...moneyOf(m, envelopeCount),
    date: m.date,
    categoryId: m.categoryId,
    tagIds,
    isAnomalous: m.isAnomalous,
    notes: m.additionalNotes ?? '',
  };
}

/** An instance that doesn't exist yet: dated today if it isn't due, as when it's received as it is. */
export function upcomingState(m: MovementT, envelopeCount: number, today: Date): FormState {
  const day = startOfDay(today);
  return { ...stateOf(m, [], envelopeCount), date: m.date > day ? day : m.date };
}

export type FormField = 'name' | 'amount' | 'date' | 'category' | 'envelope' | 'split';

/** What keeps it from being saved, by field, but for a split that doesn't add up: it has its banner. */
export function errorsOf(state: FormState): Partial<Record<FormField, string>> {
  const errors: Partial<Record<FormField, string>> = {};
  if (!state.name.trim()) errors.name = 'Enter a name.';
  const { amount, ...envelopes } = moneyErrors(state);
  if (amount) errors.amount = amount;
  if (!state.date) errors.date = 'Enter a date, like 28/04/2026.';
  if (state.categoryId == null) errors.category = 'Pick a category.';
  return { ...errors, ...envelopes };
}

/** What to save. Only for a state with no errors and a split that adds up. */
export function toEdit(state: FormState): MovementEdit {
  if (!state.date || state.categoryId == null) throw new Error('The form has errors');
  return {
    movement: {
      name: state.name.trim(),
      concept: state.concept.trim() || null,
      ...moneyEdit(state),
      date: state.date,
      categoryId: state.categoryId,
      isAnomalous: state.isAnomalous,
      additionalNotes: state.notes.trim() || null,
    },
    tagIds: state.tagIds,
  };
}

/** Whether they'd save the same, to know if there's something to lose. */
export function sameContent(a: FormState, b: FormState): boolean {
  const content = (s: FormState): string =>
    JSON.stringify({
      ...s,
      date: s.date?.getTime(),
      tagIds: [...s.tagIds].sort((x, y) => x - y),
      ...moneyContent(s),
    });
  return content(a) === content(b);
}

const DATE = /^\s*(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4}|\d{2})\s*$/;

/** "28/4/2026", "28-04-26"…, day first. `null` if it isn't a date. */
export function parseDate(text: string): Date | null {
  const match = DATE.exec(text);
  if (!match) return null;
  const [day, month, year] = match.slice(1).map(Number);
  const date = new Date(year < 100 ? 2000 + year : year, month - 1, day);
  // 31/02 would become a day of March.
  return date.getDate() === day && date.getMonth() === month - 1 ? date : null;
}

export function dateText(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

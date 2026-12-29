import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';
import { amountText, parseAmount } from '../../utils';

/** The envelope selector's "Split" option. No envelope has this id. */
export const SPLIT = -1;

/** One envelope of a split, as it's being typed. Its amount has no sign: it's the movement's. */
export interface SplitRow {
  /** Only to tell the rows apart while they're edited. */
  key: number;
  envelopeId: number | null;
  amount: string;
}

/** What the movement form holds while it's being edited. */
export interface FormState {
  name: string;
  concept: string;
  /** As typed, sign included: "-12,50". It always agrees with `isPositive`. */
  amount: string;
  isPositive: boolean;
  /** `null` while what's typed isn't a date. */
  date: Date | null;
  categoryId: number | null;
  /** `SPLIT`, when it's in the rows. */
  envelopeId: number | null;
  split: SplitRow[];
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

let nextKey = 0;
const emptyRow = (): SplitRow => ({ key: nextKey++, envelopeId: null, amount: '' });

const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** A new movement: an expense of today, in the default envelope and category. */
export function newState(envelopes: EnvelopeT[], categories: CategoryT[], today: Date): FormState {
  return {
    name: '',
    concept: '',
    amount: '-',
    isPositive: false,
    date: startOfDay(today),
    categoryId: categories.find((c) => c.isDefault)?.id ?? null,
    envelopeId: envelopes.find((e) => e.isDefault)?.id ?? null,
    split: [emptyRow()],
    tagIds: [],
    isAnomalous: false,
    notes: '',
  };
}

export function stateOf(m: MovementT, tagIds: number[], envelopeCount: number): FormState {
  const isSplit = m.envelopeIdMap.size > 1;
  return {
    name: m.name,
    concept: m.concept ?? '',
    amount: (m.isPositive ? '' : '-') + amountText(m.quantityCents),
    isPositive: m.isPositive,
    date: m.date,
    categoryId: m.categoryId,
    envelopeId: isSplit ? SPLIT : ([...m.envelopeIdMap.keys()][0] ?? null),
    split: withFreeRow(
      isSplit
        ? [...m.envelopeIdMap].map(([envelopeId, cents]) => ({
            ...emptyRow(),
            envelopeId,
            amount: amountText(cents),
          }))
        : [],
      envelopeCount,
    ),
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

const SIGN = /^\s*([-−+])?\s*/;
const unsigned = (text: string): string => text.replace(SIGN, '');

/** Typing the amount sets the type: with a minus it's an expense, otherwise an income. */
export function typeAmount(
  text: string,
  isPositive: boolean,
): Pick<FormState, 'amount' | 'isPositive'> {
  // Emptied, there's nothing to tell it by: it stays as it was.
  if (!text.trim()) return { amount: '', isPositive };
  const sign = SIGN.exec(text)?.[1];
  return { amount: text.replace('−', '-'), isPositive: sign !== '-' && sign !== '−' };
}

/** Choosing the type sets the amount's sign. */
export function chooseType(
  isPositive: boolean,
  text: string,
): Pick<FormState, 'amount' | 'isPositive'> {
  return { amount: (isPositive ? '' : '-') + unsigned(text), isPositive };
}

/** The amount in cents, without its sign: `null` if there's none yet, `undefined` if it isn't one. */
export const amountCents = (state: FormState): number | null | undefined =>
  parseAmount(unsigned(state.amount));

const isComplete = (row: SplitRow): boolean => row.envelopeId != null && !!parseAmount(row.amount);

/** The rows with an empty one at the end once they're all complete, while there are envelopes left. */
export function withFreeRow(rows: SplitRow[], envelopeCount: number): SplitRow[] {
  if (rows.length && (!rows.every(isComplete) || rows.length >= envelopeCount)) return rows;
  return [...rows, emptyRow()];
}

/** The rows that can be deleted: the ones with something in them. */
export const hasContent = (row: SplitRow): boolean => row.envelopeId != null || !!row.amount.trim();

/** What's left of the amount to split: negative if there's too much. `null` while it can't be told. */
export function splitRest(state: FormState): number | null {
  const total = amountCents(state);
  const parts = state.split.map((r) => parseAmount(r.amount));
  if (state.envelopeId !== SPLIT || !total || parts.includes(undefined)) return null;
  return total - parts.reduce<number>((sum, p) => sum + (p ?? 0), 0);
}

export type FormField = 'name' | 'amount' | 'date' | 'category' | 'envelope' | 'split';

/** What keeps it from being saved, by field, but for a split that doesn't add up: it has its banner. */
export function errorsOf(state: FormState): Partial<Record<FormField, string>> {
  const errors: Partial<Record<FormField, string>> = {};
  if (!state.name.trim()) errors.name = 'Enter a name.';
  const total = amountCents(state);
  if (total === undefined) errors.amount = 'Enter an amount, like 12,50.';
  else if (!total) errors.amount = 'Enter an amount.';
  if (!state.date) errors.date = 'Enter a date, like 28/04/2026.';
  if (state.categoryId == null) errors.category = 'Pick a category.';
  if (state.envelopeId == null) errors.envelope = 'Pick an envelope.';
  if (state.envelopeId === SPLIT) {
    const rows = state.split.filter(hasContent);
    if (!rows.length) errors.split = 'Add the envelopes it’s split between.';
    else if (rows.some((r) => parseAmount(r.amount) === undefined))
      errors.split = 'Enter each amount like 12,50, without a sign.';
    else if (rows.some((r) => r.envelopeId == null))
      errors.split = 'Pick an envelope for each amount.';
    else if (rows.some((r) => !parseAmount(r.amount)))
      errors.split = 'Enter an amount for each envelope.';
  }
  return errors;
}

/** What to save. Only for a state with no errors and a split that adds up. */
export function toEdit(state: FormState): MovementEdit {
  const quantityCents = amountCents(state) ?? 0;
  if (!state.date || state.categoryId == null || state.envelopeId == null)
    throw new Error('The form has errors');
  return {
    movement: {
      name: state.name.trim(),
      concept: state.concept.trim() || null,
      quantityCents,
      isPositive: state.isPositive,
      date: state.date,
      categoryId: state.categoryId,
      envelopeIdMap:
        state.envelopeId === SPLIT
          ? new Map(
              state.split
                .filter(isComplete)
                .map((r) => [r.envelopeId as number, parseAmount(r.amount) as number]),
            )
          : new Map([[state.envelopeId, quantityCents]]),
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
      split:
        s.envelopeId === SPLIT
          ? s.split.filter(hasContent).map((r) => [r.envelopeId, r.amount])
          : [],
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

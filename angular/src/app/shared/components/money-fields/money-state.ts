import type { EnvelopeT, MovementT } from '@shared/types';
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

/** An amount and its envelopes, as they're being typed: the part the movement's form and the periodic's share. */
export interface MoneyState {
  /** As typed, sign included: "-12,50". It always agrees with `isPositive`. */
  amount: string;
  isPositive: boolean;
  /** `SPLIT`, when it's in the rows. */
  envelopeId: number | null;
  split: SplitRow[];
}

/** What's saved of it. */
export type MoneyEdit = Pick<MovementT, 'quantityCents' | 'isPositive' | 'envelopeIdMap'>;

let nextKey = 0;
const emptyRow = (): SplitRow => ({ key: nextKey++, envelopeId: null, amount: '' });

/** An expense in the default envelope. */
export const newMoney = (envelopes: EnvelopeT[]): MoneyState => ({
  amount: '-',
  isPositive: false,
  envelopeId: envelopes.find((e) => e.isDefault)?.id ?? null,
  split: [emptyRow()],
});

export function moneyOf(m: MoneyEdit, envelopeCount: number): MoneyState {
  const isSplit = m.envelopeIdMap.size > 1;
  const rows = [...m.envelopeIdMap].map(([envelopeId, cents]) => ({
    ...emptyRow(),
    envelopeId,
    amount: amountText(cents),
  }));
  return {
    amount: (m.isPositive ? '' : '-') + amountText(m.quantityCents),
    isPositive: m.isPositive,
    envelopeId: isSplit ? SPLIT : (rows[0]?.envelopeId ?? null),
    split: withFreeRow(isSplit ? rows : [], envelopeCount),
  };
}

const SIGN = /^\s*([-−+])?\s*/;
const unsigned = (text: string): string => text.replace(SIGN, '');

/** Typing the amount sets the type: with a minus it's an expense, otherwise an income. */
export function typeAmount(
  text: string,
  isPositive: boolean,
): Pick<MoneyState, 'amount' | 'isPositive'> {
  // Emptied, there's nothing to tell it by: it stays as it was.
  if (!text.trim()) return { amount: '', isPositive };
  const sign = SIGN.exec(text)?.[1];
  return { amount: text.replace('−', '-'), isPositive: sign !== '-' && sign !== '−' };
}

/** Choosing the type sets the amount's sign. */
export function chooseType(
  isPositive: boolean,
  text: string,
): Pick<MoneyState, 'amount' | 'isPositive'> {
  return { amount: (isPositive ? '' : '-') + unsigned(text), isPositive };
}

/** The amount in cents, without its sign: `null` if there's none yet, `undefined` if it isn't one. */
export const amountCents = (state: MoneyState): number | null | undefined =>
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
export function splitRest(state: MoneyState): number | null {
  const total = amountCents(state);
  const parts = state.split.map((r) => parseAmount(r.amount));
  if (state.envelopeId !== SPLIT || !total || parts.includes(undefined)) return null;
  return total - parts.reduce<number>((sum, p) => sum + (p ?? 0), 0);
}

export type MoneyErrors = Partial<Record<'amount' | 'envelope' | 'split', string>>;

/** What keeps it from being saved, but for a split that doesn't add up: `splitRest` tells that. */
export function moneyErrors(state: MoneyState): MoneyErrors {
  const errors: MoneyErrors = {};
  const total = amountCents(state);
  if (total === undefined) errors.amount = 'Enter an amount, like 12,50.';
  else if (!total) errors.amount = 'Enter an amount.';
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
export function moneyEdit(state: MoneyState): MoneyEdit {
  const quantityCents = amountCents(state) ?? 0;
  if (state.envelopeId == null) throw new Error('The form has errors');
  const split = state.split
    .filter(isComplete)
    .map((r): [number, number] => [r.envelopeId as number, parseAmount(r.amount) as number]);
  return {
    quantityCents,
    isPositive: state.isPositive,
    envelopeIdMap: new Map(
      state.envelopeId === SPLIT ? split : [[state.envelopeId, quantityCents]],
    ),
  };
}

/** What counts when comparing two states: not the free row, nor the rows of a split that isn't chosen. */
export const moneyContent = (s: MoneyState): object => ({
  amount: s.amount,
  isPositive: s.isPositive,
  envelopeId: s.envelopeId,
  split:
    s.envelopeId === SPLIT ? s.split.filter(hasContent).map((r) => [r.envelopeId, r.amount]) : [],
});

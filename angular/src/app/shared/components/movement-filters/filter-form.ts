import type { MovementFilter, TextMatchCondition, TextMatchField } from '@shared/types';
import type { MonthRef } from '../../utils';
import type { EntitySelection } from '../multi-select/multi-select.component';

/** What the filters panel holds while it's being edited. The amounts are as typed. */
export interface FilterForm {
  accountId: number | null;
  from: MonthRef | null;
  to: MonthRef | null;
  type: 'all' | 'income' | 'expense';
  envelopes: EntitySelection;
  categories: EntitySelection;
  tags: EntitySelection;
  amountFrom: string;
  amountTo: string;
  query: string;
  field: TextMatchField;
  condition: TextMatchCondition;
}

/** Nothing filtered but the account: there's always one. */
export function emptyForm(accountId: number | null): FilterForm {
  return {
    accountId,
    from: null,
    to: null,
    type: 'all',
    envelopes: 'all',
    categories: 'all',
    tags: 'all',
    amountFrom: '',
    amountTo: '',
    query: '',
    field: 'all',
    condition: 'contains',
  };
}

/** The groups of fields of the scrollable layout, besides the account. */
export type FilterSection = 'date' | 'amount' | 'entities' | 'text';

/** How many filters are set in each section. An amount range, or a text and how to match it, is one. */
export function setInSections(form: FilterForm): Record<FilterSection, number> {
  const count = (...set: boolean[]): number => set.filter(Boolean).length;
  return {
    date: count(!!form.from, !!form.to),
    amount: count(!!form.amountFrom.trim() || !!form.amountTo.trim(), form.type !== 'all'),
    entities: count(form.envelopes !== 'all', form.categories !== 'all', form.tags !== 'all'),
    text: count(!!form.query.trim()),
  };
}

const monthOf = (iso: string | undefined): MonthRef | null => {
  if (!iso) return null;
  const [year, month] = iso.split('-').map(Number);
  return { year, month: month - 1 };
};

const pad = (n: number): string => String(n).padStart(2, '0');
const firstDay = (m: MonthRef): string => `${m.year}-${pad(m.month + 1)}-01`;
const lastDay = (m: MonthRef): string =>
  `${m.year}-${pad(m.month + 1)}-${pad(new Date(m.year, m.month + 1, 0).getDate())}`;

const selectionOf = (ids: number[] | undefined): EntitySelection => (ids?.length ? ids : 'all');
const idsOf = (selection: EntitySelection): number[] | undefined =>
  selection === 'all' ? undefined : [...selection];

const typed = (cents: number | undefined): string =>
  cents == null ? '' : (cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',');

/** Cents from what was typed ("12", "12,5", "12.50"): `null` if it's empty, `undefined` if it isn't an amount. */
export function parseAmount(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return undefined;
  return Math.round(Number(t.replace(',', '.')) * 100);
}

/** Why the amounts can't be used, or `null`. */
export function amountError(form: FilterForm): string | null {
  const from = parseAmount(form.amountFrom);
  const to = parseAmount(form.amountTo);
  if (from === undefined || to === undefined) return 'Enter an amount, like 12,50.';
  if (from != null && to != null && from > to) return 'The first amount must be the smaller one.';
  return null;
}

/** The backend's filter. What doesn't filter is left out. */
export function toFilter(form: FilterForm): MovementFilter {
  const filter: MovementFilter = {};
  if (form.accountId != null) filter.accountId = form.accountId;
  if (form.from || form.to) {
    filter.date = {
      ...(form.from && { from: firstDay(form.from) }),
      ...(form.to && { to: lastDay(form.to) }),
    };
  }
  if (form.type !== 'all') filter.isPositive = form.type === 'income';
  const envelopeIds = idsOf(form.envelopes);
  if (envelopeIds) filter.envelopeIds = envelopeIds;
  const categoryIds = idsOf(form.categories);
  if (categoryIds) filter.categoryIds = categoryIds;
  const tagIds = idsOf(form.tags);
  if (tagIds) filter.tags = { ids: tagIds, matchAll: false };
  const from = parseAmount(form.amountFrom);
  const to = parseAmount(form.amountTo);
  if (from != null || to != null) {
    filter.amount = { ...(from != null && { from }), ...(to != null && { to }) };
  }
  const query = form.query.trim();
  if (query) filter.text = { query, field: form.field, condition: form.condition };
  return filter;
}

/** The form that shows a filter, to edit the one already applied. */
export function fromFilter(filter: MovementFilter, defaultAccountId: number | null): FilterForm {
  return {
    ...emptyForm(filter.accountId ?? defaultAccountId),
    from: monthOf(filter.date?.from),
    to: monthOf(filter.date?.to),
    type: filter.isPositive == null ? 'all' : filter.isPositive ? 'income' : 'expense',
    envelopes: selectionOf(filter.envelopeIds),
    categories: selectionOf(filter.categoryIds),
    tags: selectionOf(filter.tags?.ids),
    amountFrom: typed(filter.amount?.from),
    amountTo: typed(filter.amount?.to),
    ...(filter.text && {
      query: filter.text.query,
      field: filter.text.field,
      condition: filter.text.condition,
    }),
  };
}

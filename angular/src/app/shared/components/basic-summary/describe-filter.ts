import type { MovementFilter } from '@shared/types';
import {
  MONTHS_SHORT,
  type MonthRef,
  fmtMoney,
  fmtMonthYear,
  fmtMonthYearShort,
  monthIndex,
} from '../../utils';

/** One active filter, in words. */
export interface FilterLine {
  label: string;
  value: string;
  /** How a title calls it, when it isn't `value`. */
  short?: string;
}

interface Named {
  id: number;
  name: string;
}

/** The names of what a filter points to by id. */
export interface FilterNames {
  accounts: Named[];
  envelopes: Named[];
  categories: Named[];
  tags: Named[];
}

const FIELDS = { all: '', name: 'Name ', concept: 'Concept ', notes: 'Notes ' };
const CONDITIONS = {
  contains: 'contains',
  startsWith: 'starts with',
  endsWith: 'ends with',
  exact: 'is exactly',
};

const capitalised = (text: string): string => text[0].toUpperCase() + text.slice(1);

function monthOf(iso: string): MonthRef {
  const [year, month] = iso.split('-').map(Number);
  return { year, month: month - 1 };
}

/** "May 2026", "May – Dec 2026", "Dec 2025 – Jan 2026", "Since May 2026". */
function dateLine({ from, to }: NonNullable<MovementFilter['date']>): string | null {
  const start = from ? monthOf(from) : null;
  const end = to ? monthOf(to) : null;
  if (start && end) {
    if (monthIndex(start) === monthIndex(end)) return fmtMonthYear(start.year, start.month);
    const first =
      start.year === end.year
        ? MONTHS_SHORT[start.month]
        : fmtMonthYearShort(start.year, start.month);
    return `${first} – ${fmtMonthYearShort(end.year, end.month)}`;
  }
  if (start) return `Since ${fmtMonthYear(start.year, start.month)}`;
  return end ? `Until ${fmtMonthYear(end.year, end.month)}` : null;
}

function amountLine({ from, to }: NonNullable<MovementFilter['amount']>): string | null {
  if (from != null && to != null) return `${fmtMoney(from)} – ${fmtMoney(to)}`;
  if (from != null) return `At least ${fmtMoney(from)}`;
  return to == null ? null : `At most ${fmtMoney(to)}`;
}

/** The active filters of `app-movement-filters`, in its order. Dates in months, as it picks them. */
export function filterLines(filter: MovementFilter, names: FilterNames): FilterLine[] {
  const lines: FilterLine[] = [];
  const add = (label: string, value: string | null | undefined, short?: string): void => {
    if (value) lines.push({ label, value, short });
  };
  const addNames = (one: string, many: string, ids: number[] | undefined, all: Named[]): void => {
    if (!ids?.length) return;
    const found = all.filter((n) => ids.includes(n.id)).map((n) => n.name);
    const title = ids.length > 2 ? `${ids.length} ${many.toLowerCase()}` : found.join(' and ');
    add(ids.length === 1 ? one : many, found.join(', '), title);
  };

  add('Account', names.accounts.find((a) => a.id === filter.accountId)?.name);
  const date = filter.date && dateLine(filter.date);
  add(
    'Date',
    date,
    date?.replace(/^[SU]/, (first) => first.toLowerCase()),
  );
  if (filter.isPositive != null) add('Type', filter.isPositive ? 'Income' : 'Expenses');
  add('Amount', filter.amount && amountLine(filter.amount));
  addNames('Envelope', 'Envelopes', filter.envelopeIds, names.envelopes);
  addNames('Category', 'Categories', filter.categoryIds, names.categories);
  addNames('Tag', 'Tags', filter.tags?.ids, names.tags);
  if (filter.text) {
    const { query, field, condition } = filter.text;
    add('Text', capitalised(`${FIELDS[field]}${CONDITIONS[condition]} “${query}”`), `“${query}”`);
  }
  return lines;
}

/**
 * What a summary of these filters is of: the only one there is, with the dates if any ("Groceries, May – Dec
 * 2026"); the dates on their own; or "search results" for several. The account doesn't count: there's
 * always one.
 */
export function filterTitle(lines: FilterLine[]): string {
  const others = lines.filter((l) => l.label !== 'Account' && l.label !== 'Date');
  if (others.length > 1) return 'search results';
  const date = lines.filter((l) => l.label === 'Date');
  return [...others, ...date].map((l) => l.short ?? l.value).join(', ') || 'all movements';
}

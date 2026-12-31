import { foldText } from '@shared/text';

/** How many options a typeable select shows, besides the pinned ones. May become a user preference. */
export const SEARCH_OPTIONS_SHOWN = 6;

export interface SearchOption<T extends string | number = number> {
  value: T;
  label: string;
  color?: string | null;
  /** Always offered first, however many options there are. */
  pinned?: boolean;
}

/** The options in the order they're offered: the pinned ones first. */
export function orderedOptions<T extends string | number>(
  options: readonly SearchOption<T>[],
): SearchOption<T>[] {
  return [...options.filter((o) => o.pinned), ...options.filter((o) => !o.pinned)];
}

/**
 * The options to show: with nothing typed, the pinned ones and the first `limit` of the rest; when
 * typing, as many again, of those whose label contains the text (without case or accents).
 */
export function visibleOptions<T extends string | number>(
  options: readonly SearchOption<T>[],
  search: string,
  limit: number,
): { shown: SearchOption<T>[]; hidden: number } {
  const query = foldText(search.trim());
  const found = orderedOptions(options).filter((o) => foldText(o.label).includes(query));
  const shown = found.slice(0, limit + options.filter((o) => o.pinned).length);
  return { shown, hidden: found.length - shown.length };
}

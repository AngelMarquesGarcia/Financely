import { foldText } from '@shared/text';
import type { MovementFilter, MovementT, TagT } from '@shared/types';

/** What the backend does with the filter (`movement:getAll`), for the made-up movements. */
export function matches(m: MovementT, filter: MovementFilter, tags: TagT[] = []): boolean {
  const { date, amount, text } = filter;
  const day = [m.date.getFullYear(), m.date.getMonth() + 1, m.date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
  const texts = { name: m.name, concept: m.concept ?? '', notes: m.additionalNotes ?? '' };
  const found = (value: string): boolean => {
    const [a, b] = [foldText(value), foldText(text!.query)];
    if (text!.condition === 'exact') return a === b;
    if (text!.condition === 'startsWith') return a.startsWith(b);
    return text!.condition === 'endsWith' ? a.endsWith(b) : a.includes(b);
  };
  return (
    (!date?.from || day >= date.from) &&
    (!date?.to || day <= date.to) &&
    (amount?.from == null || m.quantityCents >= amount.from) &&
    (amount?.to == null || m.quantityCents <= amount.to) &&
    (filter.isPositive == null || m.isPositive === filter.isPositive) &&
    (filter.envelopeIds?.some((id) => m.envelopeIdMap.has(id)) ?? true) &&
    (filter.categoryIds?.includes(m.categoryId) ?? true) &&
    (filter.tags?.ids.some((id) => tags.some((t) => t.id === id)) ?? true) &&
    (!text || (text.field === 'all' ? Object.values(texts).some(found) : found(texts[text.field])))
  );
}

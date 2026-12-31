import { type SearchOption, visibleOptions } from './search-options';

const options: SearchOption<number>[] = [
  { value: 1, label: 'Café' },
  { value: 2, label: 'Default', pinned: true },
  { value: 3, label: 'Groceries' },
  { value: 4, label: 'Coffee beans' },
  { value: 5, label: 'Split', pinned: true },
  { value: 6, label: 'Rent' },
];
const labels = (search: string, limit: number) =>
  visibleOptions(options, search, limit).shown.map((o) => o.label);

describe('visibleOptions', () => {
  it('shows the pinned ones first, then the first of the rest', () => {
    expect(labels('', 2)).toEqual(['Default', 'Split', 'Café', 'Groceries']);
    expect(visibleOptions(options, '', 2).hidden).toBe(2);
  });

  it('finds without case or accents, the pinned ones too', () => {
    expect(labels('CAFE', 2)).toEqual(['Café']);
    expect(labels('spl', 2)).toEqual(['Split']);
    expect(labels('zzz', 2)).toEqual([]);
  });

  it('shows as many when typing', () => {
    expect(labels('e', 1)).toEqual(['Default', 'Café', 'Groceries']);
    expect(visibleOptions(options, 'e', 1).hidden).toBe(2);
  });
});

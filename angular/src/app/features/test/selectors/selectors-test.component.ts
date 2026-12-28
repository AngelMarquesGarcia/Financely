import { JsonPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type TemplateRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type { AccountT, EnvelopeT, MovementFilter } from '@shared/types';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { THEMES } from '../../../core/theme';
import { ModalImports, type ModalSize } from '../../../shared/components/modal/modal.component';
import { MonthSelectComponent } from '../../../shared/components/month-select/month-select.component';
import {
  type FiltersLayout,
  MovementFiltersComponent,
} from '../../../shared/components/movement-filters/movement-filters.component';
import {
  type EntitySelection,
  MultiSelectComponent,
  type PickableEntity,
} from '../../../shared/components/multi-select/multi-select.component';
import type { SearchOption } from '../../../shared/components/search-select/search-options';
import { SearchSelectComponent } from '../../../shared/components/search-select/search-select.component';
import { TagComponent } from '../../../shared/components/tag/tag.component';
import { type MonthRef, PALETTE } from '../../../shared/utils';
import { devTheme } from '../dev-theme';

const LONG = 'A very long name that doesn’t fit in its chip, nor in the list, nor anywhere else';

const entities = (names: string[], color?: string): PickableEntity[] =>
  names.map((name, i) => ({ id: i + 1, name, color: color ?? PALETTE[i % PALETTE.length] }));

const ENVELOPE_NAMES = [
  'Unassigned',
  'Groceries',
  'Rent',
  'Café',
  'Holidays',
  'Car',
  'Savings',
  'Health',
  'Gifts',
  'Books',
  'Clothes',
  LONG,
];
const ENVELOPES = entities(ENVELOPE_NAMES, 'var(--color-info)');
const CATEGORIES = entities(['Food', 'Home', 'Salary', 'Leisure', 'Transport', 'Uncategorized']);
const TAGS = entities(['work', 'japan trip', 'año nuevo', 'shared', 'to review', 'gift']);
const MANY = entities(
  Array.from({ length: 20 }, (_, i) => `Envelope ${i + 1}`),
  'var(--color-info)',
);

const account = (id: number, name: string): AccountT => ({
  id,
  name,
  isDefault: id === 1,
  startingBalance: 0,
  creationDate: new Date(2025, 0, 1),
});
const ACCOUNTS = [account(1, 'Main account'), account(2, 'Joint account')];
const envelope = (id: number, name: string, accountId: number): EnvelopeT => ({
  id,
  name,
  accountId,
  isDefault: name === 'Unassigned',
  startingBalance: 0,
  budgetCents: null,
  maxSavingsCents: null,
  overflowsTo: null,
  creationDate: new Date(2025, 0, 1),
});
const ACCOUNT_ENVELOPES = [
  ...ENVELOPE_NAMES.map((name, i) => envelope(i + 1, name, 1)),
  ...['Unassigned', 'House', 'Kids'].map((name, i) => envelope(i + 101, name, 2)),
];

type FormEnvelope = number | 'split';
/** As the movement form will use it: the default envelope and Split first. */
const FORM_OPTIONS: SearchOption<FormEnvelope>[] = [
  { value: 1, label: 'Unassigned (default)', pinned: true },
  { value: 'split', label: 'Split…', pinned: true },
  ...ENVELOPES.slice(1).map((e) => ({ value: e.id, label: e.name, color: e.color })),
];

/**
 * Dev-only page (route /test/selectors): the selectors and the movement filters, with made-up data. Works in
 * a plain browser, with no backend.
 */
@Component({
  selector: 'app-selectors-test',
  imports: [
    HlmButton,
    HlmPopoverImports,
    JsonPipe,
    ModalImports,
    MonthSelectComponent,
    MovementFiltersComponent,
    MultiSelectComponent,
    SearchSelectComponent,
    TagComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './selectors-test.component.html',
})
export class SelectorsTestComponent {
  private readonly dialog = inject(BrnDialogService);
  private readonly filtersModal = viewChild.required<TemplateRef<unknown>>('filtersModal');

  protected readonly themes = THEMES;
  protected readonly theme = devTheme();
  protected readonly long = LONG;
  protected readonly palette = PALETTE;

  protected readonly month = signal<MonthRef | null>({ year: 2026, month: 7 });
  protected readonly optionalMonth = signal<MonthRef | null>(null);
  protected readonly december: MonthRef = { year: 2026, month: 11 };

  protected readonly formOptions = FORM_OPTIONS;
  protected readonly envelope = signal<FormEnvelope | null>(null);
  protected readonly envelopes = ENVELOPES;
  protected readonly categories = CATEGORIES;
  protected readonly tags = TAGS;
  protected readonly many = MANY;
  protected readonly picked = signal<EntitySelection>([2, 3, 4]);
  protected readonly pickedLong = signal<EntitySelection>([12, 2]);
  protected readonly pickedMany = signal<EntitySelection>(MANY.map((e) => e.id));

  protected readonly accounts = ACCOUNTS;
  protected readonly accountEnvelopes = ACCOUNT_ENVELOPES;
  /** Each layout, with the modal size and the popover width that suit it. */
  protected readonly layouts: { name: FiltersLayout; modal: ModalSize; popover: number }[] = [
    { name: 'horizontal', modal: 'xl', popover: 960 },
    { name: 'scrollable', modal: 'md', popover: 380 },
  ];
  protected readonly layout = signal(this.layouts[1]);
  protected readonly filter = signal<MovementFilter>({});

  protected openFilters(): void {
    this.dialog.open(this.filtersModal());
  }
}

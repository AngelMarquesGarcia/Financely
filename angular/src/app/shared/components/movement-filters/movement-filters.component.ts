import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import type {
  AccountT,
  EnvelopeT,
  MovementFilter,
  TextMatchCondition,
  TextMatchField,
} from '@shared/types';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { NgTemplateOutlet } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmInput } from '@spartan-ng/helm/input';
import { type MonthRef, monthIndex } from '../../utils';
import { MonthSelectComponent } from '../month-select/month-select.component';
import { MultiSelectComponent, type PickableEntity } from '../multi-select/multi-select.component';
import { SelectMenuComponent, type SelectOption } from '../select-menu/select-menu.component';
import {
  type FilterForm,
  type FilterSection,
  amountError,
  emptyForm,
  fromFilter,
  setInSections,
  toFilter,
} from './filter-form';

const TYPES: SelectOption<FilterForm['type']>[] = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
];
const FIELDS: SelectOption<TextMatchField>[] = [
  { value: 'all', label: 'All fields' },
  { value: 'name', label: 'Name' },
  { value: 'concept', label: 'Concept' },
  { value: 'notes', label: 'Notes' },
];
const SECTIONS: { key: FilterSection; title: string }[] = [
  { key: 'date', title: 'Date' },
  { key: 'amount', title: 'Amount and type' },
  { key: 'entities', title: 'Envelopes, categories and tags' },
  { key: 'text', title: 'Text' },
];
const CONDITIONS: SelectOption<TextMatchCondition>[] = [
  { value: 'contains', label: 'contain' },
  { value: 'startsWith', label: 'start with' },
  { value: 'endsWith', label: 'end with' },
  { value: 'exact', label: 'exactly match' },
];

/**
 * `horizontal`: three wide rows. `scrollable`: a single narrow column that scrolls, with the
 * buttons always in view. Its sections can be closed.
 */
export type FiltersLayout = 'horizontal' | 'scrollable';

/**
 * Every filter for movements. Nothing changes until Apply, which gives the backend's filter.
 *
 * It doesn't know what it's in: whoever puts it in a modal or a popover closes it on `applied` and
 * `cancelled`.
 */
@Component({
  selector: 'app-movement-filters',
  imports: [
    CdkScrollable,
    HlmButton,
    HlmCollapsibleImports,
    HlmInput,
    NgIcon,
    NgTemplateOutlet,
    MonthSelectComponent,
    MultiSelectComponent,
    SelectMenuComponent,
  ],
  providers: [provideIcons({ lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './movement-filters.component.html',
  // A column, so in a limited height its fields shrink and scroll.
  host: { class: 'flex flex-col' },
})
export class MovementFiltersComponent {
  readonly accounts = input.required<AccountT[]>();
  /** Every account's: only the chosen account's are offered. */
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<PickableEntity[]>();
  readonly tags = input.required<PickableEntity[]>();
  /** The one applied now, to edit it. */
  readonly filter = input<MovementFilter>({});
  readonly layout = input<FiltersLayout>('horizontal');
  /** Its own buttons. Off in a modal, whose footer has them. */
  readonly buttons = input(true);
  readonly applied = output<MovementFilter>();
  readonly cancelled = output<void>();

  protected readonly types = TYPES;
  protected readonly fields = FIELDS;
  protected readonly conditions = CONDITIONS;
  protected readonly sections = SECTIONS;
  protected readonly id = `movement-filters-${nextId++}`;

  protected readonly form = linkedSignal(() => fromFilter(this.filter(), this.defaultAccountId()));
  protected readonly amountError = computed(() => amountError(this.form()));
  protected readonly setIn = computed(() => setInSections(this.form()));
  /**
   * The open sections: at first, the date and those with something set. Decided again only when another
   * filter comes in.
   */
  protected readonly open = linkedSignal<Record<FilterSection, boolean>>(() => {
    const set = setInSections(fromFilter(this.filter(), null));
    return { date: true, amount: !!set.amount, entities: !!set.entities, text: !!set.text };
  });
  readonly valid = computed(() => !this.amountError());

  private readonly defaultAccountId = computed(
    () => (this.accounts().find((a) => a.isDefault) ?? this.accounts()[0])?.id ?? null,
  );
  protected readonly accountOptions = computed(() =>
    this.accounts().map((a) => ({ value: String(a.id), label: a.name })),
  );
  /** Envelopes have no colour of their own: all of them take the info one for now. */
  protected readonly envelopeOptions = computed<PickableEntity[]>(() =>
    this.envelopes()
      .filter((e) => e.accountId === this.form().accountId)
      .map((e) => ({ id: e.id, name: e.name, color: 'var(--color-info)' })),
  );

  /** Empties every field but the account. Nothing is applied until Apply. */
  clear(): void {
    this.form.update((f) => emptyForm(f.accountId));
  }

  apply(): void {
    if (this.valid()) this.applied.emit(toFilter(this.form()));
  }

  protected set(change: Partial<FilterForm>): void {
    this.form.update((f) => ({ ...f, ...change }));
  }

  protected setOpen(section: FilterSection, open: boolean): void {
    this.open.update((o) => ({ ...o, [section]: open }));
  }

  /** The envelopes belong to an account, so changing it starts them again. */
  protected setAccount(id: string): void {
    this.set({ accountId: Number(id), envelopes: 'all' });
  }

  /** The other end follows when they would cross. */
  protected setFrom(from: MonthRef | null): void {
    const to = this.form().to;
    this.set({ from, to: from && to && monthIndex(from) > monthIndex(to) ? from : to });
  }

  protected setTo(to: MonthRef | null): void {
    const from = this.form().from;
    this.set({ to, from: from && to && monthIndex(from) > monthIndex(to) ? to : from });
  }

  protected textOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}

let nextId = 0;

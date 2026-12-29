import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  type OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideCircleAlert,
  lucideInfo,
  lucideSave,
  lucideTrash2,
  lucideTriangleAlert,
  lucideX,
} from '@ng-icons/lucide';
import { HlmAutocompleteImports } from '@spartan-ng/helm/autocomplete';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { HlmDatePickerImports } from '@spartan-ng/helm/date-picker';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import type {
  CategoryT,
  CompoundMovementT,
  EnvelopeT,
  MovementT,
  PeriodicMovementT,
  TagT,
} from '@shared/types';
import { filter } from 'rxjs';
import { NotificationService } from '../../../core/notifications/notification.service';
import { envelopeColor } from '../../chart-data';
import { fmtFullDate, fmtMoney, moneyColor } from '../../utils';
import { ModalImports } from '../modal/modal.component';
import { type EntitySelection, MultiSelectComponent } from '../multi-select/multi-select.component';
import type { SearchOption } from '../search-select/search-options';
import { SearchSelectComponent } from '../search-select/search-select.component';
import {
  type FormState,
  type MovementEdit,
  SPLIT,
  type SplitRow,
  chooseType,
  dateText,
  errorsOf,
  hasContent,
  newState,
  parseDate,
  sameContent,
  splitRest,
  stateOf,
  toEdit,
  typeAmount,
  upcomingState,
  withFreeRow,
} from './form-state';

let nextId = 0;

/**
 * Creates or edits a movement, in a modal: goes in a template opened with `BrnDialogService`. It only
 * gives what to save: whoever uses it saves it and closes the modal. It reads its data when it opens.
 * Usage: docs/functional/frontend/movements.md.
 */
@Component({
  selector: 'app-movement-form',
  imports: [
    HlmAutocompleteImports,
    HlmButtonImports,
    HlmCheckboxImports,
    HlmDatePickerImports,
    HlmInputGroupImports,
    HlmInputImports,
    HlmTextareaImports,
    HlmToggleGroupImports,
    ModalImports,
    MultiSelectComponent,
    NgIcon,
    NgTemplateOutlet,
    SearchSelectComponent,
  ],
  providers: [
    provideIcons({
      lucideCheck,
      lucideCircleAlert,
      lucideInfo,
      lucideSave,
      lucideTrash2,
      lucideTriangleAlert,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './movement-form.component.html',
  host: { class: 'block min-w-0' },
})
export class MovementFormComponent implements OnInit {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly notifications = inject(NotificationService);

  /** The one to edit. Without it, the form creates one. */
  readonly movement = input<MovementT | null>(null);
  /** The ones of the account, and every category and tag. */
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  readonly tags = input.required<TagT[]>();
  /** The movement's own tags. */
  readonly movementTags = input<TagT[]>([]);
  /** Where its periodic movement and its group are looked up. */
  readonly periodics = input<PeriodicMovementT[]>([]);
  readonly compounds = input<CompoundMovementT[]>([]);
  /** An instance that doesn't exist yet (`upcomingMovement`): only its date, amount and envelopes. */
  readonly upcoming = input(false);
  /** Names to offer for what's typed (`nameTyped`). */
  readonly nameSuggestions = input<string[]>([]);
  /** While it's being saved. */
  readonly busy = input(false);
  readonly today = input(new Date());
  /** It took the place of the movement's detail: Cancel, × and Esc go back to it (`cancelled`). */
  readonly fromDetail = input(false);

  /**
   * What to save. For a tentative movement, saving it also confirms it; for an upcoming one, it creates
   * it, and the user has already said yes.
   */
  readonly saved = output<MovementEdit>();
  /** The name so far, to look for others like it. */
  readonly nameTyped = output<string>();
  /** Back to the detail (`fromDetail`), once the user agreed to lose the changes, if any. */
  readonly cancelled = output<void>();

  protected readonly id = `movement-form-${nextId++}`;
  private readonly initial = signal<FormState | null>(null);
  protected readonly form = signal<FormState>(newState([], [], new Date()));
  /** Errors show once saving was tried. */
  private readonly tried = signal(false);

  protected readonly dirty = computed(() => {
    const initial = this.initial();
    return !!initial && !sameContent(initial, this.form());
  });
  private readonly found = computed(() => errorsOf(this.form()));
  protected readonly errors = computed(() => (this.tried() ? this.found() : {}));
  protected readonly rest = computed(() => splitRest(this.form()));
  protected readonly doesNotAddUp = computed(() => !!this.rest());

  protected readonly title = computed(() =>
    this.upcoming() ? 'Edit upcoming movement' : this.movement() ? 'Edit movement' : 'New movement',
  );
  protected readonly periodic = computed(() =>
    this.periodics().find((p) => p.id === this.movement()?.templateId),
  );
  protected readonly group = computed(() =>
    this.compounds().find((c) => c.id === this.movement()?.parentId),
  );
  protected readonly category = computed(() =>
    this.categories().find((c) => c.id === this.form().categoryId),
  );
  protected readonly amountColor = computed(() => moneyColor(this.form().isPositive ? 1 : -1));

  protected readonly categoryOptions = computed<SearchOption[]>(() =>
    this.categories().map((c) => ({
      value: c.id,
      label: `${c.emoji ?? ''} ${c.name}`.trim(),
      color: c.color,
    })),
  );
  private readonly envelopeList = computed<SearchOption[]>(() =>
    this.envelopes().map((e) => ({
      value: e.id,
      label: e.name,
      color: envelopeColor(this.envelopes(), e.id),
      pinned: e.isDefault,
    })),
  );
  /** A group's movements can't be split. */
  protected readonly envelopeOptions = computed<SearchOption[]>(() => [
    ...this.envelopeList(),
    ...(this.group() ? [] : [{ value: SPLIT, label: 'Split…', pinned: true }]),
  ]);

  /** The banner's text, for a split that doesn't add up. */
  protected readonly restText = computed(() => {
    const rest = this.rest();
    if (!rest) return '';
    return `Totals don’t add up. ${rest > 0 ? 'Missing' : 'Excess'} ${fmtMoney(Math.abs(rest))}`;
  });

  protected readonly back = computed(() =>
    this.fromDetail() ? () => this.cancelled.emit() : undefined,
  );

  protected readonly SPLIT = SPLIT;
  protected readonly fmtFullDate = fmtFullDate;
  protected readonly dateText = dateText;
  protected readonly parseDate = parseDate;
  protected readonly hasContent = hasContent;

  constructor() {
    // In the detail's place, the button that had the focus is gone.
    afterNextRender(() => {
      if (this.fromDetail()) this.element.nativeElement.querySelector('input')?.focus();
    });
  }

  ngOnInit(): void {
    const m = this.movement();
    const state = m
      ? this.stateToEdit(m)
      : newState(this.envelopes(), this.categories(), this.today());
    this.initial.set(state);
    this.form.set(state);
  }

  private stateToEdit(m: MovementT): FormState {
    const envelopeCount = this.envelopes().length;
    if (this.upcoming()) return upcomingState(m, envelopeCount, this.today());
    const tagIds = this.movementTags().map((t) => t.id);
    return stateOf(m, tagIds, envelopeCount);
  }

  protected set(changes: Partial<FormState>): void {
    this.form.update((f) => ({ ...f, ...changes }));
  }

  protected textOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected typeName(name: string | null | undefined): void {
    const input = this.element.nativeElement.querySelector<HTMLInputElement>(`#${this.id}-name`);
    // Not emptied by the user: spartan does it on Escape with the list closed. Keep it.
    if (name == null && input?.value) {
      const kept = this.form().name;
      this.set({ name: '' });
      afterNextRender(() => this.set({ name: kept }), { injector: this.injector });
      return;
    }
    if ((name ?? '') === this.form().name) return;
    this.set({ name: name ?? '' });
    this.nameTyped.emit(name ?? '');
  }

  protected typeAmount(event: Event): void {
    const text = this.textOf(event);
    const { isPositive } = this.form();
    // An upcoming movement's type is its periodic movement's.
    this.set(this.upcoming() ? chooseType(isPositive, text) : typeAmount(text, isPositive));
  }

  /** On entering the field, what's typed replaces the number and not its sign. */
  protected selectNumber(event: Event): void {
    const el = event.target as HTMLInputElement;
    el.setSelectionRange(/^[-+]/.test(el.value) ? 1 : 0, el.value.length);
  }

  protected setType(type: unknown): void {
    if (type === 'income' || type === 'expense')
      this.set(chooseType(type === 'income', this.form().amount));
  }

  protected setTags(tags: EntitySelection): void {
    if (tags !== 'all') this.set({ tagIds: [...tags] });
  }

  /** The envelopes a row can take: not the ones in the others. */
  protected optionsFor(row: SplitRow): SearchOption[] {
    const taken = new Set(this.form().split.map((r) => r.envelopeId));
    return this.envelopeList().filter((o) => o.value === row.envelopeId || !taken.has(o.value));
  }

  protected setRow(key: number, changes: Partial<SplitRow>): void {
    this.setRows(this.form().split.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  }

  protected deleteRow(key: number): void {
    this.setRows(this.form().split.filter((r) => r.key !== key));
  }

  private setRows(rows: SplitRow[]): void {
    this.set({ split: withFreeRow(rows, this.envelopes().length) });
  }

  protected save(): void {
    this.tried.set(true);
    if (Object.keys(this.found()).length) {
      afterNextRender(
        () =>
          this.element.nativeElement
            .querySelector<HTMLElement>('[data-matches-spartan-invalid="true"]')
            ?.focus(),
        { injector: this.injector },
      );
      return;
    }
    if (this.doesNotAddUp()) return;
    const edit = toEdit(this.form());
    if (this.upcoming()) this.askToCreate(edit);
    else this.saved.emit(edit);
  }

  /** Saying no leaves the form as it is. */
  private askToCreate(edit: MovementEdit): void {
    const { name, quantityCents, isPositive, date, envelopeIdMap } = edit.movement;
    const nameOf = (id: number) => this.envelopes().find((e) => e.id === id)?.name ?? '';
    const split = [...envelopeIdMap];
    const envelopes =
      split.length === 1
        ? `Envelope: ${nameOf(split[0][0])}`
        : `Envelopes: ${split.map(([id, cents]) => `${nameOf(id)} (${fmtMoney(cents)})`).join(', ')}`;
    this.notifications
      .confirm({
        title: 'Create this movement?',
        text: [
          `This will create an instance of the periodic movement “${this.periodic()?.name ?? name}” with:`,
          `Amount: ${fmtMoney(isPositive ? quantityCents : -quantityCents, { sign: true })}`,
          `Date: ${fmtFullDate(date)}`,
          envelopes,
        ].join('\n'),
        confirmText: 'Create movement',
      })
      .pipe(filter(Boolean))
      .subscribe(() => this.saved.emit(edit));
  }
}

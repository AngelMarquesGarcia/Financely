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
import { lucideInfo, lucideSave, lucideTriangleAlert, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import type { CategoryT, EnvelopeT, PeriodicMovementT, TagT } from '@shared/types';
import { currentMonth, fmtFullDate, fmtMonthYear } from '../../utils';
import { ModalImports } from '../modal/modal.component';
import { AmountFieldComponent } from '../money-fields/amount-field.component';
import { EnvelopeFieldComponent } from '../money-fields/envelope-field.component';
import { splitRest } from '../money-fields/money-state';
import { MonthSelectComponent } from '../month-select/month-select.component';
import { type EntitySelection, MultiSelectComponent } from '../multi-select/multi-select.component';
import type { SearchOption } from '../search-select/search-options';
import { SearchSelectComponent } from '../search-select/search-select.component';
import {
  type PeriodicEdit,
  type PeriodicFormErrors,
  type PeriodicFormState,
  dayOf,
  newPeriodicState,
  pastMovements,
  periodicErrorsOf,
  periodicStateOf,
  samePeriodicContent,
  toPeriodicEdit,
} from './periodic-form-state';

let nextId = 0;

/**
 * Creates or edits a periodic movement, in a modal: goes in a template opened with `BrnDialogService`.
 * It only gives what to save: whoever uses it saves it and closes the modal. It reads its data when it
 * opens. Usage: docs/functional/frontend/periodic-movements.md.
 */
@Component({
  selector: 'app-periodic-form',
  imports: [
    AmountFieldComponent,
    EnvelopeFieldComponent,
    HlmButtonImports,
    HlmInputGroupImports,
    HlmInputImports,
    HlmTextareaImports,
    ModalImports,
    MonthSelectComponent,
    MultiSelectComponent,
    NgIcon,
    NgTemplateOutlet,
    SearchSelectComponent,
  ],
  providers: [provideIcons({ lucideInfo, lucideSave, lucideTriangleAlert, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './periodic-form.component.html',
  host: { class: 'block min-w-0' },
})
export class PeriodicFormComponent implements OnInit {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The one to edit. Without it, the form creates one. */
  readonly periodic = input<PeriodicMovementT | null>(null);
  /** The ones of the account, and every category and tag. */
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  readonly tags = input.required<TagT[]>();
  /** The periodic movement's own tags. */
  readonly periodicTags = input<TagT[]>([]);
  /** While it's being saved. */
  readonly busy = input(false);
  readonly today = input(new Date());
  /** It took the place of the detail: Cancel, × and Esc go back to it (`cancelled`). */
  readonly fromDetail = input(false);

  readonly saved = output<PeriodicEdit>();
  /** Back to the detail (`fromDetail`), once the user agreed to lose the changes, if any. */
  readonly cancelled = output<void>();

  protected readonly id = `periodic-form-${nextId++}`;
  private readonly initial = signal<PeriodicFormState | null>(null);
  protected readonly form = signal<PeriodicFormState>(newPeriodicState([], [], new Date()));
  /** Errors show once saving was tried. */
  private readonly tried = signal(false);

  protected readonly dirty = computed(() => {
    const initial = this.initial();
    return !!initial && !samePeriodicContent(initial, this.form());
  });
  private readonly found = computed(() => periodicErrorsOf(this.form(), this.envelopes()));
  protected readonly errors = computed<PeriodicFormErrors>(() =>
    this.tried() ? this.found() : {},
  );
  protected readonly doesNotAddUp = computed(() => !!splitRest(this.form()));

  protected readonly categoryOptions = computed<SearchOption[]>(() =>
    this.categories().map((c) => ({
      value: c.id,
      label: `${c.emoji ?? ''} ${c.name}`.trim(),
      color: c.color,
    })),
  );
  protected readonly thisMonth = computed(() => currentMonth(this.today()));
  protected readonly startText = computed(() => {
    const { year, month } = this.form().startMonth;
    return fmtMonthYear(year, month);
  });
  /** Months that don't have that day use their last one. */
  protected readonly dayMayNotExist = computed(() => (dayOf(this.form()) ?? 0) > 28);
  /** What saving a new one creates with it. */
  protected readonly past = computed(() =>
    this.periodic() ? null : pastMovements(this.form(), this.today()),
  );

  protected readonly back = computed(() =>
    this.fromDetail() ? () => this.cancelled.emit() : undefined,
  );

  protected readonly fmtFullDate = fmtFullDate;

  constructor() {
    // In the detail's place, the button that had the focus is gone.
    afterNextRender(() => {
      if (this.fromDetail()) this.element.nativeElement.querySelector('input')?.focus();
    });
  }

  ngOnInit(): void {
    const p = this.periodic();
    const tagIds = this.periodicTags().map((t) => t.id);
    const state = p
      ? periodicStateOf(p, tagIds, this.envelopes().length)
      : newPeriodicState(this.envelopes(), this.categories(), this.today());
    this.initial.set(state);
    this.form.set(state);
  }

  protected set(changes: Partial<PeriodicFormState>): void {
    this.form.update((f) => ({ ...f, ...changes }));
  }

  protected setTags(tags: EntitySelection): void {
    if (tags !== 'all') this.set({ tagIds: [...tags] });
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
    if (!this.doesNotAddUp()) this.saved.emit(toPeriodicEdit(this.form()));
  }
}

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
  lucideInfo,
  lucideSave,
  lucideTriangleAlert,
  lucideX,
} from '@ng-icons/lucide';
import { HlmAutocompleteImports } from '@spartan-ng/helm/autocomplete';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { HlmDatePickerImports } from '@spartan-ng/helm/date-picker';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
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
import { fmtFullDate, fmtMoney } from '../../utils';
import { ModalImports } from '../modal/modal.component';
import { AmountFieldComponent } from '../money-fields/amount-field.component';
import { EnvelopeFieldComponent } from '../money-fields/envelope-field.component';
import { splitRest } from '../money-fields/money-state';
import { type EntitySelection, MultiSelectComponent } from '../multi-select/multi-select.component';
import type { SearchOption } from '../search-select/search-options';
import { SearchSelectComponent } from '../search-select/search-select.component';
import {
  type FormState,
  type MovementEdit,
  dateText,
  errorsOf,
  newState,
  parseDate,
  sameContent,
  stateOf,
  toEdit,
  upcomingState,
} from './form-state';

/** The group a new movement is created in, before it's saved. */
export interface NewMovementGroup {
  name: string;
  isCancelable: boolean;
  isAnomalous: boolean;
  /** The envelope every movement of a cancelable one shares. `null` while it has none. */
  envelopeId: number | null;
}

let nextId = 0;

/**
 * Creates or edits a movement, in a modal: goes in a template opened with `BrnDialogService`. It only
 * gives what to save: whoever uses it saves it and closes the modal. It reads its data when it opens.
 * Usage: docs/functional/frontend/movements.md.
 */
@Component({
  selector: 'app-movement-form',
  imports: [
    AmountFieldComponent,
    EnvelopeFieldComponent,
    HlmAutocompleteImports,
    HlmButtonImports,
    HlmCheckboxImports,
    HlmDatePickerImports,
    HlmInputImports,
    HlmTextareaImports,
    ModalImports,
    MultiSelectComponent,
    NgIcon,
    NgTemplateOutlet,
    SearchSelectComponent,
  ],
  providers: [
    provideIcons({
      lucideCheck,
      lucideInfo,
      lucideSave,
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
  /** Without `movement`: the group it will be created in, when that group is saved. */
  readonly newInGroup = input<NewMovementGroup | null>(null);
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
  protected readonly doesNotAddUp = computed(() => !!splitRest(this.form()));

  protected readonly title = computed(() =>
    this.upcoming() ? 'Edit upcoming movement' : this.movement() ? 'Edit movement' : 'New movement',
  );
  protected readonly periodic = computed(() =>
    this.periodics().find((p) => p.id === this.movement()?.templateId),
  );
  protected readonly group = computed(
    () =>
      this.newInGroup() ?? this.compounds().find((c) => c.id === this.movement()?.parentId) ?? null,
  );
  /** In a cancelable group, the envelope is the others'. The first of a new one can choose it. */
  protected readonly envelopeFixed = computed(() => {
    const newGroup = this.newInGroup();
    return !!this.group()?.isCancelable && (!newGroup || newGroup.envelopeId !== null);
  });
  protected readonly category = computed(() =>
    this.categories().find((c) => c.id === this.form().categoryId),
  );

  protected readonly categoryOptions = computed<SearchOption[]>(() =>
    this.categories().map((c) => ({
      value: c.id,
      label: `${c.emoji ?? ''} ${c.name}`.trim(),
      color: c.color,
    })),
  );
  protected readonly back = computed(() =>
    this.fromDetail() ? () => this.cancelled.emit() : undefined,
  );

  protected readonly fmtFullDate = fmtFullDate;
  protected readonly dateText = dateText;
  protected readonly parseDate = parseDate;

  constructor() {
    // In the detail's place, the button that had the focus is gone.
    afterNextRender(() => {
      if (this.fromDetail()) this.element.nativeElement.querySelector('input')?.focus();
    });
  }

  ngOnInit(): void {
    const m = this.movement();
    const state = m ? this.stateToEdit(m) : this.stateToCreate();
    this.initial.set(state);
    this.form.set(state);
  }

  private stateToCreate(): FormState {
    const state = newState(this.envelopes(), this.categories(), this.today());
    const group = this.newInGroup();
    return group?.isCancelable && group.envelopeId !== null
      ? { ...state, envelopeId: group.envelopeId }
      : state;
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

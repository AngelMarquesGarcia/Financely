import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  type OnInit,
  type TemplateRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideListPlus,
  lucidePlus,
  lucideSave,
  lucideTriangleAlert,
  lucideX,
} from '@ng-icons/lucide';
import { BrnDialogService, type BrnDialogRef } from '@spartan-ng/brain/dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import type {
  AccountT,
  CategoryT,
  CompoundMovementT,
  EnvelopeT,
  MovementFilter,
  MovementT,
  TagT,
  OwnerMonth,
  YearMonth,
} from '@shared/types';
import { monthOfOwner, sameYearMonth } from '@shared/year-month';
import { type Observable, map } from 'rxjs';
import { categoryColor } from '../../chart-data';
import { MoneyPipe } from '../../pipes/money.pipe';
import { fmtMonthYear, moneyColor } from '../../utils';
import { CutTextComponent } from '../cut-text/cut-text.component';
import { ModalImports } from '../modal/modal.component';
import type { MovementEdit } from '../movement-form/form-state';
import {
  MovementFormComponent,
  type NewMovementGroup,
} from '../movement-form/movement-form.component';
import { buildMovementRows } from '../movement-list/movement-rows';
import { MovementPickerComponent } from '../movement-picker/movement-picker.component';
import { SelectMenuComponent, type SelectOption } from '../select-menu/select-menu.component';
import { TagComponent } from '../tag/tag.component';
import {
  type CompoundEdit,
  type CompoundFormErrors,
  type CompoundFormState,
  canJoin,
  compoundErrorsOf,
  compoundStateOf,
  envelopeIdsOf,
  membersOf,
  mixesEnvelopes,
  monthsOf,
  newCompoundState,
  ownerMonthOf,
  sameCompoundContent,
  toCompoundEdit,
} from './compound-form-state';

const YEARLY = 'yearly';
const EACH_MONTH = 'each';
const ownerKeyOf = (owner: OwnerMonth): string => {
  if (owner === 'yearly') return YEARLY;
  return owner ? `${owner.year}-${owner.month}` : EACH_MONTH;
};
const monthName = ({ year, month }: YearMonth): string => fmtMonthYear(year, month);

/** What the user answers when leaving with movements created in the form. */
type LeaveAnswer = 'lose' | 'keep';

let nextId = 0;

/**
 * Creates or edits a group (compound movement), in a modal: goes in a template opened with
 * `BrnDialogService`. Its movements are chosen with the picker or created with the movement's form, which
 * open over it. It only gives what to save: whoever uses it saves it and closes the modal. It reads its
 * data when it opens. Usage: docs/functional/frontend/groups.md.
 */
@Component({
  selector: 'app-compound-form',
  imports: [
    CutTextComponent,
    HlmButtonImports,
    HlmCheckboxImports,
    HlmInputImports,
    HlmTableImports,
    HlmTextareaImports,
    ModalImports,
    MoneyPipe,
    MovementFormComponent,
    MovementPickerComponent,
    NgIcon,
    NgTemplateOutlet,
    SelectMenuComponent,
    TagComponent,
  ],
  providers: [
    provideIcons({ lucideListPlus, lucidePlus, lucideSave, lucideTriangleAlert, lucideX }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './compound-form.component.html',
  host: { class: 'block min-w-0' },
})
export class CompoundFormComponent implements OnInit {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(BrnDialogService);

  /** The one to edit. Without it, the form creates one. */
  readonly compound = input<CompoundMovementT | null>(null);
  /** All its movements; for a new one, those it starts with. */
  readonly movements = input<MovementT[]>([]);
  readonly account = input.required<AccountT>();
  /** The ones of the account, and every category and tag. */
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  readonly tags = input.required<TagT[]>();
  /** The account's movements that match the last `candidatesRequested`. The form leaves out those that can't be added. */
  readonly candidates = input<MovementT[]>([]);
  /** Names to offer for a new movement (`nameTyped`). */
  readonly nameSuggestions = input<string[]>([]);
  /** While it's being saved. */
  readonly busy = input(false);
  readonly today = input(new Date());
  /** It took the place of the group's detail: Cancel, × and Esc go back to it (`cancelled`). */
  readonly fromDetail = input(false);

  readonly saved = output<CompoundEdit>();
  /** Leaving without saving the group, but saving the movements created in it on their own. Then close it. */
  readonly newMovementsKept = output<MovementEdit[]>();
  /** Back to the detail (`fromDetail`), once the user agreed to lose the changes, if any. */
  readonly cancelled = output<void>();
  /** Load the account's movements that match, to choose from (`candidates`). */
  readonly candidatesRequested = output<MovementFilter>();
  /** The name so far of a new movement, to look for others like it. */
  readonly nameTyped = output<string>();

  private readonly picker = viewChild.required<TemplateRef<unknown>>('picker');
  private readonly newMovement = viewChild.required<TemplateRef<unknown>>('newMovement');
  private readonly leaving = viewChild.required<TemplateRef<unknown>>('leaving');

  protected readonly id = `compound-form-${nextId++}`;
  private readonly initial = signal<CompoundFormState | null>(null);
  protected readonly form = signal<CompoundFormState>(newCompoundState([]));
  /** Errors show once saving was tried. */
  private readonly tried = signal(false);
  protected readonly filter = signal<MovementFilter>({});
  private nextNewId = -1;
  private newMovementRef: BrnDialogRef | null = null;

  protected readonly dirty = computed(() => {
    const initial = this.initial();
    return !!initial && !sameCompoundContent(initial, this.form());
  });
  private readonly found = computed(() => compoundErrorsOf(this.form(), !this.compound()));
  protected readonly errors = computed<CompoundFormErrors>(() =>
    this.tried() ? this.found() : {},
  );
  protected readonly mixesEnvelopes = computed(() => mixesEnvelopes(this.form()));
  protected readonly rows = computed(() =>
    buildMovementRows(membersOf(this.form()), this.envelopes(), this.categories()),
  );
  /** Turning it off doesn't change the movements, which the group had marked. */
  protected readonly staysAnomalous = computed(
    () => !!this.compound()?.isAnomalous && !this.form().isAnomalous,
  );

  /** The stored month, if none of its movements was in it already. */
  private readonly untouchedMonth = computed(() => {
    const initial = this.initial();
    const stored = monthOfOwner(initial?.chosenMonth ?? null);
    if (!initial || !stored) return null;
    return monthsOf(initial).some((month) => sameYearMonth(month, stored)) ? null : stored;
  });
  protected readonly ownerMonth = computed(() => ownerMonthOf(this.form(), this.untouchedMonth()));
  protected readonly ownerKey = computed(() => ownerKeyOf(this.ownerMonth()));
  protected readonly ownerOptions = computed<SelectOption[]>(() => {
    const owner = monthOfOwner(this.ownerMonth());
    const months = monthsOf(this.form());
    if (owner && !months.some((month) => sameYearMonth(month, owner))) months.push(owner);
    return [
      ...months.map((month) => ({ value: ownerKeyOf(month), label: monthName(month) })),
      { value: YEARLY, label: 'Yearly' },
      { value: EACH_MONTH, label: 'Each month' },
    ];
  });
  /** The chosen month was left without movements, so it changed by itself. */
  protected readonly movedMonth = computed(() => {
    const chosenMonth = monthOfOwner(this.form().chosenMonth ?? null);
    const owner = monthOfOwner(this.ownerMonth());
    if (!chosenMonth || !owner || sameYearMonth(chosenMonth, owner)) return null;
    return { from: monthName(chosenMonth), to: monthName(owner) };
  });

  /** In a cancelable one, the envelope that the rest have to be in. */
  protected readonly onlyEnvelope = computed(() => {
    const ids = this.form().isCancelable ? envelopeIdsOf(this.form()) : [];
    return ids.length === 1 ? (this.envelopes().find((e) => e.id === ids[0]) ?? null) : null;
  });
  protected readonly newMovementGroup = computed<NewMovementGroup>(() => {
    const { name, isCancelable, isAnomalous } = this.form();
    return { name, isCancelable, isAnomalous, envelopeId: this.onlyEnvelope()?.id ?? null };
  });
  protected readonly joinable = computed(() =>
    this.candidates().filter((m) => canJoin(m, this.form(), this.compound()?.id ?? null)),
  );
  protected readonly pickableCategories = computed(() =>
    this.categories().map((c) => ({ id: c.id, name: c.name, color: categoryColor(c) })),
  );

  protected readonly back = computed(() =>
    this.fromDetail() ? () => this.cancelled.emit() : undefined,
  );
  protected readonly askToLeave = computed(() =>
    this.form().created.length ? () => this.askAboutNewMovements() : undefined,
  );

  protected readonly moneyColor = moneyColor;

  constructor() {
    // In the detail's place, the button that had the focus is gone.
    afterNextRender(() => {
      if (this.fromDetail()) this.element.nativeElement.querySelector('input')?.focus();
    });
  }

  ngOnInit(): void {
    const compound = this.compound();
    const state = compound
      ? compoundStateOf(compound, this.movements())
      : newCompoundState(this.movements());
    this.initial.set(state);
    this.form.set(state);
  }

  protected set(changes: Partial<CompoundFormState>): void {
    this.form.update((f) => ({ ...f, ...changes }));
  }

  protected chooseMonth(key: string): void {
    const month = monthsOf(this.form()).find((m) => ownerKeyOf(m) === key);
    this.set({ chosenMonth: key === YEARLY ? 'yearly' : (month ?? null) });
  }

  protected openPicker(): void {
    this.search({});
    this.dialog.open(this.picker());
  }

  protected search(filter: MovementFilter): void {
    this.filter.set(filter);
    this.candidatesRequested.emit(filter);
  }

  protected add(movements: MovementT[]): void {
    this.set({ existing: [...this.form().existing, ...movements] });
  }

  protected openNewMovement(): void {
    this.newMovementRef = this.dialog.open(this.newMovement());
  }

  protected addNew(edit: MovementEdit): void {
    this.set({ created: [...this.form().created, { id: this.nextNewId--, edit }] });
    this.newMovementRef?.close();
  }

  protected remove(id: number): void {
    const position = this.rows().findIndex((r) => r.id === id);
    const { existing, created } = this.form();
    this.set({
      existing: existing.filter((m) => m.id !== id),
      created: created.filter((c) => c.id !== id),
    });
    // The button that had the focus is gone: on to the next one.
    afterNextRender(
      () => {
        const buttons =
          this.element.nativeElement.querySelectorAll<HTMLElement>('[data-remove-movement]');
        (buttons[Math.min(position, buttons.length - 1)] ?? this.addButton())?.focus();
      },
      { injector: this.injector },
    );
  }

  protected save(): void {
    this.tried.set(true);
    const errors = this.found();
    if (Object.keys(errors).length) {
      afterNextRender(
        () => {
          const invalid = this.element.nativeElement.querySelector<HTMLElement>(
            '[data-matches-spartan-invalid="true"]',
          );
          (invalid ?? this.addButton())?.focus();
        },
        { injector: this.injector },
      );
      return;
    }
    if (this.mixesEnvelopes()) return;
    const storedIds = this.compound() ? this.initial()!.existing.map((m) => m.id) : [];
    this.saved.emit(toCompoundEdit(this.form(), storedIds, this.ownerMonth()));
  }

  private addButton(): HTMLElement | null {
    return this.element.nativeElement.querySelector('[data-add-movements]');
  }

  /** Whether to leave the form: only to lose them. To save them on their own, it stays until that worked. */
  private askAboutNewMovements(): Observable<boolean> {
    const ref = this.dialog.open<LeaveAnswer>(this.leaving(), undefined, undefined, {
      autoFocus: 'dialog',
    });
    return ref.closed$.pipe(
      map((answer) => {
        if (answer === 'keep') this.newMovementsKept.emit(this.form().created.map((c) => c.edit));
        return answer === 'lose';
      }),
    );
  }
}

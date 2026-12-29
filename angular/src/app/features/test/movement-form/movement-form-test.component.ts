import {
  ChangeDetectionStrategy,
  Component,
  type TemplateRef,
  computed,
  inject,
  input,
  type OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { foldText } from '@shared/text';
import type {
  CategoryT,
  CompoundMovementT,
  EnvelopeT,
  MovementT,
  PeriodicMovementT,
  TagT,
} from '@shared/types';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { NotificationService } from '../../../core/notifications/notification.service';
import { THEMES } from '../../../core/theme';
import { ModalPreview } from '../../../shared/components/modal/modal-preview.directive';
import { MovementDetailComponent } from '../../../shared/components/movement-detail/movement-detail.component';
import { upcomingMovement } from '../../../shared/components/movement-detail/upcoming-movement';
import type { MovementEdit } from '../../../shared/components/movement-form/form-state';
import { MovementFormComponent } from '../../../shared/components/movement-form/movement-form.component';
import { SelectMenuComponent } from '../../../shared/components/select-menu/select-menu.component';
import { fmtFullDate, fmtMoney } from '../../../shared/utils';
import { devTheme } from '../dev-theme';

const YEAR = new Date().getFullYear();
const IN_FIVE_DAYS = new Date(YEAR, new Date().getMonth(), new Date().getDate() + 5);
const ENVELOPES: EnvelopeT[] = [
  'Unassigned',
  'Groceries',
  'Transport',
  'Savings for the summer holidays',
  'Rent',
  'Gifts',
  'Café and restaurants',
  'Clothes',
  'Health',
  'Books',
].map((name, i) => ({
  id: i + 1,
  name,
  accountId: 1,
  isDefault: i === 0,
  startingBalance: 0,
  budgetCents: null,
  maxSavingsCents: null,
  overflowsTo: null,
  creationDate: new Date(YEAR - 1, 0, 1),
}));
const CATEGORIES: CategoryT[] = [
  { id: 1, name: 'Other', color: '#8a7f72', emoji: '📦', isDefault: true },
  { id: 2, name: 'Food', color: '#d23b2b', emoji: '🛒', isDefault: false },
  { id: 3, name: 'Income', color: '#1c8a4d', emoji: '💼', isDefault: false },
  { id: 4, name: 'Transport', color: '#3977d5', emoji: '🚗', isDefault: false },
];
const TAGS: TagT[] = [
  { id: 1, type: 'user', name: 'Work', color: '#6b4fd8' },
  { id: 2, type: 'user', name: 'Trip', color: '#0e8c99' },
  { id: 3, type: 'user', name: 'Shared', color: '#e5a321' },
];
const NAMES = ['Café Central', 'Groceries', 'Groceries for the party', 'Mercadona', 'Petrol'];

const PERIODIC: PeriodicMovementT = {
  id: 1,
  accountId: 1,
  name: 'Gas',
  concept: 'Bimonthly bill',
  quantityCents: 7_382,
  isPositive: false,
  dayOfMonth: 13,
  categoryId: 1,
  envelopeIdMap: new Map([[3, 7_382]]),
  additionalNotes: null,
  active: true,
  startMonth: { year: YEAR, month: 0 },
  lastCreatedMonth: null,
};
const group = (id: number, name: string, over: Partial<CompoundMovementT>): CompoundMovementT => ({
  id,
  accountId: 1,
  name,
  isCancelable: false,
  ownerMonth: null,
  isAnomalous: false,
  notes: null,
  ...over,
});
const COMPOUNDS = [
  group(1, 'Moving house', { isAnomalous: true }),
  group(2, 'Dinner paid back by Ana', { isCancelable: true }),
];
const movement = (id: number, name: string, over: Partial<MovementT>): MovementT => ({
  id,
  accountId: 1,
  name,
  concept: null,
  quantityCents: 1_000,
  isPositive: false,
  date: new Date(YEAR, 5, 13),
  categoryId: 2,
  envelopeIdMap: new Map([[2, over.quantityCents ?? 1_000]]),
  additionalNotes: null,
  templateId: null,
  isTentative: false,
  isAnomalous: false,
  parentId: null,
  ...over,
});

interface Example {
  key: string;
  label: string;
  movement: MovementT | null;
  tags: TagT[];
  upcoming?: boolean;
}
const EXAMPLES: Example[] = [
  { key: 'new', label: 'New', movement: null, tags: [] },
  {
    key: 'split',
    label: 'Split, with tags and notes',
    movement: movement(1, 'Salary June', {
      concept: 'ABC',
      quantityCents: 220_000,
      isPositive: true,
      categoryId: 3,
      envelopeIdMap: new Map([
        [2, 20_000],
        [4, 80_000],
        [1, 120_000],
      ]),
      additionalNotes: 'Includes the summer bonus.\nThe payslip is in the shared folder.',
    }),
    tags: [TAGS[0], TAGS[2]],
  },
  {
    key: 'tentative',
    label: 'Tentative, from a periodic movement',
    movement: movement(2, 'Gas June', {
      quantityCents: 7_382,
      envelopeIdMap: new Map([[3, 7_382]]),
      templateId: 1,
      isTentative: true,
    }),
    tags: [],
  },
  {
    key: 'group',
    label: 'In an anomalous group, long texts',
    movement: movement(
      3,
      'A movement whose name is far too long to fit in this field of the form',
      {
        concept: 'A concept that is much too long as well, with a reference',
        quantityCents: 12_345_678,
        envelopeIdMap: new Map([[4, 12_345_678]]),
        isAnomalous: true,
        parentId: 1,
      },
    ),
    tags: TAGS,
  },
  {
    key: 'cancelable',
    label: 'In a cancelable group: its envelope is fixed',
    movement: movement(4, 'Dinner', { quantityCents: 4_250, parentId: 2 }),
    tags: [],
  },
  {
    key: 'upcoming',
    label: 'Upcoming: only date, amount and envelopes',
    movement: upcomingMovement(PERIODIC, IN_FIVE_DAYS),
    tags: [],
    upcoming: true,
  },
];

type EditableExample = Example & { movement: MovementT };
const EDITABLE = EXAMPLES.filter((e): e is EditableExample => e.movement !== null);

const suggest = (typed: string): string[] => {
  const query = foldText(typed.trim());
  return query ? NAMES.filter((n) => foldText(n).includes(query)) : [];
};

/**
 * A movement's window as a page will put it together: the detail, which turns into the form with
 * Edit. Both go in the same dialog, since a modal can't open another. Keeps the changes only here.
 */
@Component({
  selector: 'app-movement-dialog-demo',
  imports: [MovementDetailComponent, MovementFormComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (editing()) {
      <app-movement-form
        [fromDetail]="true"
        [movement]="movement()"
        [movementTags]="movementTags()"
        [upcoming]="upcoming()"
        [envelopes]="envelopes"
        [categories]="categories"
        [tags]="tags"
        [periodics]="periodics"
        [compounds]="compounds"
        [nameSuggestions]="suggestions()"
        (nameTyped)="typed.set($event)"
        (cancelled)="editing.set(false)"
        (saved)="save($event)"
      />
    } @else {
      <app-movement-detail
        [movement]="movement()"
        [tags]="movementTags()"
        [upcoming]="upcoming()"
        [envelopes]="envelopes"
        [categories]="categories"
        [periodics]="periodics"
        [compounds]="compounds"
        (editRequested)="editing.set(true)"
        (confirmed)="update({ isTentative: false })"
        (received)="receive()"
      />
    }
  `,
  host: { class: 'block min-w-0' },
})
export class MovementDialogDemo implements OnInit {
  private readonly notifications = inject(NotificationService);

  readonly example = input.required<EditableExample>();
  readonly closed = output<void>();

  protected readonly envelopes = ENVELOPES;
  protected readonly categories = CATEGORIES;
  protected readonly tags = TAGS;
  protected readonly periodics = [PERIODIC];
  protected readonly compounds = COMPOUNDS;

  protected readonly movement = signal<MovementT>(EDITABLE[0].movement);
  protected readonly movementTags = signal<TagT[]>([]);
  protected readonly upcoming = computed(() => this.example().upcoming ?? false);
  protected readonly editing = signal(false);
  protected readonly typed = signal('');
  protected readonly suggestions = computed(() => suggest(this.typed()));

  ngOnInit(): void {
    this.movement.set(this.example().movement);
    this.movementTags.set(this.example().tags);
  }

  protected update(changes: Partial<MovementT>): void {
    this.movement.update((m) => ({ ...m, ...changes }));
  }

  protected save({ movement, tagIds }: MovementEdit): void {
    this.editing.set(false);
    if (this.upcoming()) {
      this.receive();
      return;
    }
    // Saving a tentative one confirms it.
    this.update({ ...movement, isTentative: false });
    this.movementTags.set(TAGS.filter((t) => tagIds.includes(t.id)));
  }

  protected receive(): void {
    this.notifications.popup('info', 'Would create the movement', this.movement().name);
    this.closed.emit();
  }
}

/**
 * Dev-only page (route /test/movement-form): the movement form in each case, in the page and as a
 * modal, with controls for its variants. Made-up data, and nothing is saved.
 */
@Component({
  selector: 'app-movement-form-test',
  imports: [
    HlmButton,
    ModalPreview,
    MovementDialogDemo,
    MovementFormComponent,
    SelectMenuComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1520px] flex-col gap-6 p-6">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Movement form</h1>
        </div>
        <div class="flex items-center gap-2">
          <span class="type-label">Theme</span>
          @for (t of themes; track t) {
            <button
              hlmBtn
              size="sm"
              [variant]="theme() === t ? 'secondary' : 'ghost'"
              (click)="theme.set(t)"
            >
              {{ t }}
            </button>
          }
        </div>
      </header>

      <p class="type-caption -mt-2">
        A form is always a modal; shown here in the page to see them side by side. Save says what it
        would save. Names to try: Café Central, Groceries, Mercadona, Petrol. × and Close only work
        in the modal.
      </p>

      <section class="flex flex-col gap-3">
        <h2 class="type-card-title">From the detail</h2>
        <p class="type-caption">
          As editing will work: Edit turns the detail into the form, in the same window. Cancel goes
          back; saving goes back too, with what you changed. In a modal, × and Esc go back as Cancel
          does, and a click outside closes it.
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <label for="example" class="type-label">Movement</label>
          <app-select-menu
            buttonId="example"
            [options]="detailOptions"
            [value]="shownKey()"
            (valueChange)="shownKey.set($event)"
          />
          <button hlmBtn size="sm" variant="outline" (click)="openDetail()">Open in a modal</button>
        </div>
        @for (e of [shown()]; track e.key) {
          <app-movement-dialog-demo appModalPreview class="w-140 max-w-full" [example]="e" />
        }
      </section>

      <h2 class="type-card-title">The form alone</h2>
      <div class="flex flex-wrap items-start gap-6">
        @for (e of examples; track e.key) {
          <section class="flex w-140 max-w-full flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="type-label">{{ e.label }}</span>
              <button hlmBtn size="sm" variant="outline" (click)="open(e)">Open in a modal</button>
            </div>
            <app-movement-form
              appModalPreview
              [movement]="e.movement"
              [movementTags]="e.tags"
              [upcoming]="e.upcoming ?? false"
              [envelopes]="envelopes"
              [categories]="categories"
              [tags]="tags"
              [periodics]="periodics"
              [compounds]="compounds"
              [nameSuggestions]="suggestions()"
              (nameTyped)="typed.set($event)"
              (saved)="save($event)"
            />
          </section>
        }
      </div>
    </main>

    <ng-template #detail>
      <app-movement-dialog-demo [example]="shown()" (closed)="close()" />
    </ng-template>

    <ng-template #modal>
      @if (opened(); as e) {
        <app-movement-form
          [movement]="e.movement"
          [movementTags]="e.tags"
          [upcoming]="e.upcoming ?? false"
          [envelopes]="envelopes"
          [categories]="categories"
          [tags]="tags"
          [periodics]="periodics"
          [compounds]="compounds"
          [nameSuggestions]="suggestions()"
          (nameTyped)="typed.set($event)"
          (saved)="save($event); close()"
        />
      }
    </ng-template>
  `,
})
export class MovementFormTestComponent {
  private readonly dialog = inject(BrnDialogService);
  private readonly notifications = inject(NotificationService);
  private readonly modal = viewChild.required<TemplateRef<unknown>>('modal');
  private readonly detail = viewChild.required<TemplateRef<unknown>>('detail');
  private ref: { close: () => void } | null = null;

  protected readonly themes = THEMES;
  protected readonly theme = devTheme();

  protected readonly examples = EXAMPLES;
  protected readonly envelopes = ENVELOPES;
  protected readonly categories = CATEGORIES;
  protected readonly tags = TAGS;
  protected readonly periodics = [PERIODIC];
  protected readonly compounds = COMPOUNDS;
  protected readonly typed = signal('');
  protected readonly suggestions = computed(() => suggest(this.typed()));
  protected readonly opened = signal<Example | null>(null);
  protected readonly detailOptions = EDITABLE.map((e) => ({ value: e.key, label: e.label }));
  protected readonly shownKey = signal(EDITABLE[0].key);
  protected readonly shown = computed(
    () => EDITABLE.find((e) => e.key === this.shownKey()) ?? EDITABLE[0],
  );

  protected open(example: Example): void {
    this.typed.set('');
    this.opened.set(example);
    this.ref = this.dialog.open(this.modal());
  }

  protected openDetail(): void {
    // The focus on the modal itself, as the detail asks (movements.md).
    this.ref = this.dialog.open(this.detail(), undefined, undefined, { autoFocus: 'dialog' });
  }

  protected close(): void {
    this.ref?.close();
  }

  protected save({ movement: m, tagIds }: MovementEdit): void {
    const split = [...m.envelopeIdMap]
      .map(([id, cents]) => `${ENVELOPES.find((e) => e.id === id)?.name} ${fmtMoney(cents)}`)
      .join(', ');
    this.notifications.popup(
      'info',
      `Would save “${m.name}”`,
      `${fmtMoney(m.isPositive ? m.quantityCents : -m.quantityCents, { sign: true })} on ${fmtFullDate(m.date)}, in ${split}. Tags: ${tagIds.length}.${m.isAnomalous ? ' Anomalous.' : ''}`,
    );
  }
}

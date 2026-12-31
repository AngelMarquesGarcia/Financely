import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  type TemplateRef,
  viewChild,
} from '@angular/core';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { AppError, AppErrorCode } from '@shared/error-codes';
import type { CategoryT, EnvelopeT, MovementT, PeriodicMovementT, TagT } from '@shared/types';
import { type Observable, of, throwError } from 'rxjs';
import { NotificationService } from '../../../core/notifications/notification.service';
import { THEMES } from '../../../core/theme';
import { ModalPreview } from '../../../shared/components/modal/modal-preview.directive';
import { MovementDetailComponent } from '../../../shared/components/movement-detail/movement-detail.component';
import { upcomingMovement } from '../../../shared/components/movement-detail/upcoming-movement';
import { PeriodicDetailComponent } from '../../../shared/components/periodic-detail/periodic-detail.component';
import { createAskingTentative } from '../../../shared/components/periodic-form/create-past-start';
import {
  type PeriodicEdit,
  pastMovements,
} from '../../../shared/components/periodic-form/periodic-form-state';
import { PeriodicFormComponent } from '../../../shared/components/periodic-form/periodic-form.component';
import {
  type TentativeItem,
  TentativeUpcomingListComponent,
  type UpcomingItem,
} from '../../../shared/components/tentative-upcoming-list/tentative-upcoming-list.component';
import { currentMonth, dayInMonth, shiftMonth } from '../../../shared/utils';
import { devTheme } from '../dev-theme';

const NOW = new Date();
const monthAt = (offset: number) => shiftMonth(currentMonth(NOW), offset);

const envelope = (id: number, name: string): EnvelopeT => ({
  id,
  name,
  accountId: 1,
  isDefault: id === 1,
  startingBalance: 0,
  budgetCents: null,
  maxSavingsCents: null,
  overflowsTo: null,
  creationDate: new Date(2020, 0, 1),
});
const NEW_ENVELOPE = 5;
const ENVELOPES = [
  envelope(1, 'Unassigned'),
  envelope(2, 'Car stuff'),
  envelope(3, 'Groceries'),
  envelope(4, 'Savings for the summer holidays'),
  {
    ...envelope(NEW_ENVELOPE, 'Created this month'),
    creationDate: new Date(NOW.getFullYear(), NOW.getMonth(), 1),
  },
];
const CATEGORIES: CategoryT[] = [
  { id: 1, name: 'Gas', color: '#3977d5', emoji: '⛽', isDefault: false },
  { id: 2, name: 'Income', color: '#1c8a4d', emoji: '💼', isDefault: true },
];
const TAGS: TagT[] = [
  { id: 1, type: 'user', name: 'Recurring', color: '#6b4fd8' },
  { id: 2, type: 'user', name: 'Shared', color: '#e5a321' },
  {
    id: 3,
    type: 'user',
    name: 'A tag with a name nobody should write, but that has to fit somewhere',
    color: '#d23b2b',
  },
];

const periodic = (
  id: number,
  name: string,
  split: [number, number][],
  start: number,
  last: number | null,
  over: Partial<PeriodicMovementT> = {},
): PeriodicMovementT => ({
  id,
  accountId: 1,
  name,
  concept: null,
  quantityCents: split.reduce((sum, [, cents]) => sum + cents, 0),
  isPositive: false,
  dayOfMonth: 1,
  categoryId: 1,
  envelopeIdMap: new Map(split),
  additionalNotes: null,
  active: true,
  startMonth: monthAt(start),
  lastCreatedMonth: last === null ? null : monthAt(last),
  ...over,
});

/** Its movements, by month from this one: a day, or several, `?` when tentative. */
function movementsOf(p: PeriodicMovementT, months: [number, ...(number | '?')[]][]): MovementT[] {
  return months.flatMap(([offset, ...days], i) => {
    const { year, month } = monthAt(offset);
    return days.map((day, j) => ({
      ...upcomingMovement(p, new Date(year, month, day === '?' ? 1 : day)),
      id: p.id * 1000 + i * 10 + j,
      isTentative: day === '?',
    }));
  });
}

interface Example {
  label: string;
  periodic: PeriodicMovementT;
  movements: MovementT[];
  tags: TagT[];
}

const example = (
  label: string,
  p: PeriodicMovementT,
  months: [number, ...(number | '?')[]][],
  tags: TagT[] = [],
): Example => ({ label, periodic: p, movements: movementsOf(p, months), tags });

const EXAMPLES: Example[] = [
  example(
    'Every mark',
    periodic(1, 'Gas', [[2, 7_382]], -14, 0, {
      concept: 'ABC',
      dayOfMonth: 17,
      additionalNotes: 'Estimated reading, it may change.',
    }),
    [
      [-14, 17],
      [-13, 17],
      [-12, 17],
      [-11, 17],
      [-10, 2, 17, 28],
      [-9, 17],
      [-8, 17],
      [-6, 17],
      [-5, 17, 20],
      [-4, 17],
      [-3, 17],
      [-2, 17],
      [-1, 3, '?'],
      [0, '?'],
    ],
    TAGS.slice(0, 2),
  ),
  example(
    'Income, split, on the 31st, started this year',
    periodic(
      2,
      'Salary',
      [
        [3, 20_000],
        [4, 65_000],
        [2, 15_000],
        [1, 120_000],
      ],
      -5,
      -1,
      { isPositive: true, categoryId: 2, concept: 'NOMINA', dayOfMonth: 31 },
    ),
    [
      [-5, 28],
      [-4, 28],
      [-3, 28],
      [-2, 28],
      [-1, 28],
    ],
  ),
  example(
    'Paused, long texts',
    periodic(
      3,
      'A periodic movement whose name is far too long to fit in only one line of this modal',
      [[4, 12_345_678]],
      -9,
      -5,
      {
        active: false,
        concept: 'A concept that is much too long as well, with a reference ES12-0000-9999',
        additionalNotes: 'A long note, to see how it looks when it takes several lines. '.repeat(6),
      },
    ),
    [
      [-9, 1],
      [-8, 1],
      [-7, 1],
      [-6, 1],
      [-5, 1],
    ],
    TAGS,
  ),
  example('New, without movements', periodic(4, 'Gym', [[1, 3_490]], 0, null), []),
];

/** The day the list of tentative and upcoming ones is seen on. */
const TODAY = new Date(2026, 11, 22);
const TENTATIVES: TentativeItem[] = [
  { movementId: 1, name: 'Karate fee', date: new Date(2026, 10, 5), signedCents: -4_500 },
  { movementId: 2, name: 'Monthly salary', date: new Date(2026, 11, 1), signedCents: 220_000 },
];
/** Overdue, today, tomorrow and later. */
const UPCOMING: UpcomingItem[] = [
  { templateId: 1, name: 'Gym', dueDate: new Date(2026, 11, 10), signedCents: -3_500 },
  { templateId: 2, name: 'Streaming subscription', dueDate: TODAY, signedCents: -1_299 },
  { templateId: 3, name: 'Rent', dueDate: new Date(2026, 11, 23), signedCents: -65_000 },
  { templateId: 4, name: 'Bonus', dueDate: new Date(2026, 11, 30), signedCents: 50_000 },
];

/**
 * Dev-only page (route /test/periodic-movement): the detail, the form and the list of tentative and upcoming ones, in the page
 * and as a modal. Nothing is saved: the changes stay in the page. With made-up data around today, so it works in a plain browser.
 */
@Component({
  selector: 'app-periodic-movement-test',
  imports: [
    HlmButton,
    HlmCheckbox,
    ModalPreview,
    MovementDetailComponent,
    PeriodicDetailComponent,
    PeriodicFormComponent,
    TentativeUpcomingListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1520px] flex-col gap-6 p-6">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Periodic movements</h1>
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

      <h2 class="type-card-title">Detail</h2>
      <p class="type-caption -mt-4">
        Always a modal; shown here in the page to see them side by side. In the modal, a month opens
        its movement and Edit opens the form, in the same window, and closing those goes back. Pause
        and Edit work, only in this page; Delete only says it was clicked.
      </p>

      <div class="flex flex-wrap items-start gap-6">
        @for (e of examples(); track e.periodic.id) {
          <section class="flex w-180 max-w-full flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="type-label">{{ e.label }}</span>
              <button hlmBtn size="sm" variant="outline" (click)="open(e.periodic.id)">
                Open in a modal
              </button>
            </div>
            <app-periodic-detail
              appModalPreview
              [periodic]="e.periodic"
              [movements]="e.movements"
              [tags]="e.tags"
              [envelopes]="envelopes"
              [categories]="categories"
              (movementOpened)="clicked('the movement of ' + $event.date.toLocaleDateString())"
              (editRequested)="open(e.periodic.id, true)"
              (activeChanged)="setActive(e.periodic.id, $event)"
              (deleted)="clicked('Delete, after saying yes')"
            />
          </section>
        }
      </div>

      <h2 class="type-card-title">Form</h2>
      <p class="type-caption -mt-4">
        Try a past month in “Starts in”, a day after 28, the envelope created this month with an
        earlier start, and Split. In the modal, saving a new one adds it above.
      </p>
      <section
        class="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border border-border bg-card p-4"
      >
        <button hlmBtn size="sm" variant="outline" (click)="openNew()">New, in a modal</button>
        <div class="flex items-center gap-2">
          <hlm-checkbox
            inputId="blocked"
            [checked]="blocked()"
            (checkedChange)="blocked.set($event)"
          />
          <label class="type-ui cursor-pointer" for="blocked">
            The account has an earlier tentative movement, so a past start can't be confirmed
          </label>
        </div>
      </section>
      <div class="flex flex-wrap items-start gap-6">
        @for (f of forms; track f.label) {
          <section class="flex w-140 max-w-full flex-col gap-2">
            <span class="type-label">{{ f.label }}</span>
            <app-periodic-form
              appModalPreview
              [periodic]="f.example?.periodic ?? null"
              [periodicTags]="f.example?.tags ?? []"
              [envelopes]="envelopes"
              [categories]="categories"
              [tags]="tags"
              (saved)="clicked('Save “' + $event.periodic.name + '”')"
            />
          </section>
        }
      </div>

      <h2 class="type-card-title">Tentative and upcoming</h2>
      <p class="type-caption -mt-4">
        Icons, text, busy, and nothing to show. The actions only say they were clicked.
      </p>
      <div class="grid grid-cols-3 items-start gap-4">
        @for (l of lists; track $index) {
          <app-tentative-upcoming-list
            [tentatives]="l.tentatives"
            [upcoming]="l.upcoming"
            [today]="today"
            [compact]="l.compact"
            [busy]="l.busy"
            (viewTentative)="clicked('View')"
            (viewUpcoming)="clicked('View')"
            (confirmTentative)="clicked('Confirm')"
            (cancelTentative)="clicked('Cancel')"
            (receiveUpcoming)="clicked('Received')"
            (skipUpcoming)="clicked('Skip')"
          />
        }
      </div>
    </main>

    <ng-template #create>
      <app-periodic-form
        [envelopes]="envelopes"
        [categories]="categories"
        [tags]="tags"
        (saved)="saveNew($event)"
      />
    </ng-template>

    <ng-template #detail>
      @if (opened(); as e) {
        @if (movement(); as m) {
          <app-movement-detail
            [movement]="m"
            [envelopes]="envelopes"
            [categories]="categories"
            [periodics]="[e.periodic]"
            [tags]="e.tags"
            [fromDetail]="true"
            (closed)="movementId.set(null)"
            (confirmed)="confirm(m.id)"
            (editRequested)="clicked('Edit')"
            (periodicOpened)="movementId.set(null)"
          />
        } @else if (editing()) {
          <app-periodic-form
            [fromDetail]="true"
            [periodic]="e.periodic"
            [periodicTags]="e.tags"
            [envelopes]="envelopes"
            [categories]="categories"
            [tags]="tags"
            (cancelled)="editing.set(false)"
            (saved)="save(e.periodic.id, $event)"
          />
        } @else {
          <app-periodic-detail
            [periodic]="e.periodic"
            [movements]="e.movements"
            [tags]="e.tags"
            [envelopes]="envelopes"
            [categories]="categories"
            [(year)]="year"
            (movementOpened)="movementId.set($event.id)"
            (editRequested)="editing.set(true)"
            (activeChanged)="setActive(e.periodic.id, $event)"
            (deleted)="clicked('Delete, after saying yes')"
          />
        }
      }
    </ng-template>
  `,
})
export class PeriodicMovementTestComponent {
  private readonly dialog = inject(BrnDialogService);
  private readonly notifications = inject(NotificationService);
  private readonly detail = viewChild.required<TemplateRef<unknown>>('detail');
  private readonly create = viewChild.required<TemplateRef<unknown>>('create');
  private ref: { close: () => void } | null = null;

  protected readonly themes = THEMES;
  protected readonly theme = devTheme();
  protected readonly envelopes = ENVELOPES;
  protected readonly categories = CATEGORIES;

  protected readonly tags = TAGS;
  protected readonly today = TODAY;
  protected readonly lists = [
    { tentatives: TENTATIVES, upcoming: UPCOMING, compact: true, busy: false },
    { tentatives: TENTATIVES, upcoming: UPCOMING, compact: false, busy: false },
    { tentatives: TENTATIVES, upcoming: UPCOMING, compact: true, busy: true },
    { tentatives: [], upcoming: [], compact: true, busy: false },
  ];
  protected readonly forms = [
    { label: 'New', example: null },
    { label: 'Editing one that is split, on the 31st', example: EXAMPLES[1] },
    { label: 'Editing one with long texts', example: EXAMPLES[2] },
  ];
  /** Refuses to create confirmed movements, as the backend would. */
  protected readonly blocked = signal(false);

  protected readonly examples = signal(EXAMPLES);
  private readonly openedId = signal<number | null>(null);
  protected readonly movementId = signal<number | null>(null);
  protected readonly editing = signal(false);
  protected readonly year = signal<number | undefined>(undefined);
  protected readonly opened = computed(() =>
    this.examples().find((e) => e.periodic.id === this.openedId()),
  );
  protected readonly movement = computed(() =>
    this.opened()?.movements.find((m) => m.id === this.movementId()),
  );

  protected open(id: number, editing = false): void {
    this.openedId.set(id);
    this.movementId.set(null);
    this.editing.set(editing);
    this.year.set(undefined);
    this.dialog.open(this.detail(), undefined, undefined, { autoFocus: 'dialog' });
  }

  protected openNew(): void {
    this.ref = this.dialog.open(this.create());
  }

  protected save(id: number, { periodic: changes, tagIds }: PeriodicEdit): void {
    this.change(id, (e) => ({
      ...e,
      periodic: { ...e.periodic, ...changes },
      tags: TAGS.filter((t) => tagIds.includes(t.id)),
    }));
    this.editing.set(false);
  }

  protected saveNew(edit: PeriodicEdit): void {
    createAskingTentative(this.notifications, (asTentative) =>
      this.fakeCreate(edit, asTentative),
    ).subscribe((created) => {
      this.examples.update((list) => [...list, created]);
      this.ref?.close();
      this.notifications.toast('success', `Created with ${created.movements.length} movements`);
    });
  }

  /** What the backend does with `periodicMovements.create`. */
  private fakeCreate(edit: PeriodicEdit, asTentative: boolean): Observable<Example> {
    const past = pastMovements(
      { startMonth: edit.startMonth, day: String(edit.periodic.dayOfMonth) },
      NOW,
    );
    if (past && this.blocked() && !asTentative)
      return throwError(() => new AppError(AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST));
    const id = this.examples().length + 1;
    const months = Array.from({ length: past?.count ?? 0 }, (_, i) =>
      shiftMonth(edit.startMonth, i),
    );
    const created: PeriodicMovementT = {
      ...edit.periodic,
      id,
      accountId: 1,
      active: true,
      startMonth: edit.startMonth,
      lastCreatedMonth: months.at(-1) ?? null,
    };
    return of({
      label: 'Created here',
      periodic: created,
      tags: TAGS.filter((t) => edit.tagIds.includes(t.id)),
      movements: months.map((month, i) => ({
        ...upcomingMovement(created, dayInMonth(month, created.dayOfMonth)),
        id: id * 1000 + i,
        isTentative: asTentative,
      })),
    });
  }

  protected setActive(id: number, active: boolean): void {
    this.change(id, (e) => ({ ...e, periodic: { ...e.periodic, active } }));
  }

  protected confirm(movementId: number): void {
    this.change(this.openedId(), (e) => ({
      ...e,
      movements: e.movements.map((m) => (m.id === movementId ? { ...m, isTentative: false } : m)),
    }));
  }

  private change(id: number | null, changed: (e: Example) => Example): void {
    this.examples.update((list) => list.map((e) => (e.periodic.id === id ? changed(e) : e)));
  }

  protected clicked(what: string): void {
    this.notifications.toast('info', `Clicked: ${what}`);
  }
}

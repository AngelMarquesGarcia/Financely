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
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import type {
  CategoryT,
  CompoundMovementT,
  EnvelopeT,
  MovementT,
  PeriodicMovementT,
  TagT,
} from '@shared/types';
import { NotificationService } from '../../../core/notifications/notification.service';
import { THEMES } from '../../../core/theme';
import { ModalPreview } from '../../../shared/components/modal/modal-preview.directive';
import { MovementCardComponent } from '../../../shared/components/movement-card/movement-card.component';
import { MovementCompactListComponent } from '../../../shared/components/movement-compact-list/movement-compact-list.component';
import { MovementDetailComponent } from '../../../shared/components/movement-detail/movement-detail.component';
import { upcomingMovement } from '../../../shared/components/movement-detail/upcoming-movement';
import { MovementListComponent } from '../../../shared/components/movement-list/movement-list.component';
import {
  type EntitySelection,
  MultiSelectComponent,
} from '../../../shared/components/multi-select/multi-select.component';
import { devTheme } from '../dev-theme';
import { MovementPickerDemoComponent } from './movement-picker-demo.component';

const envelope = (id: number, name: string): EnvelopeT => ({
  id,
  name,
  accountId: 1,
  isDefault: id === 1,
  startingBalance: 0,
  budgetCents: null,
  maxSavingsCents: null,
  overflowsTo: null,
  creationDate: new Date(2025, 0, 1),
});
const ENVELOPES = [
  envelope(1, 'Unassigned'),
  envelope(2, 'Groceries'),
  envelope(3, 'Transport'),
  envelope(4, 'Savings for the summer holidays'),
];
const CATEGORIES: CategoryT[] = [
  { id: 1, name: 'Food', color: '#d23b2b', emoji: '🛒', isDefault: false },
  { id: 2, name: 'Income', color: '#1c8a4d', emoji: '💼', isDefault: true },
  { id: 3, name: 'Transport', color: '#3977d5', emoji: '🚗', isDefault: false },
];
const WORK: TagT = { id: 1, type: 'user', name: 'Work', color: '#6b4fd8' };
const TRIP: TagT = { id: 2, type: 'user', name: 'Trip', color: '#0e8c99' };
const SHARED: TagT = { id: 3, type: 'user', name: 'Shared', color: '#e5a321' };
const LONG: TagT = {
  id: 4,
  type: 'user',
  name: 'A tag with a name nobody should write, but that has to fit somewhere',
  color: '#d23b2b',
};

/** `split`: envelope id → signed cents. */
const movement = (
  id: number,
  name: string,
  date: Date,
  categoryId: number,
  split: [number, number][],
  over: Partial<MovementT> = {},
): MovementT => {
  const total = split.reduce((sum, [, cents]) => sum + cents, 0);
  return {
    id,
    accountId: 1,
    name,
    concept: null,
    quantityCents: Math.abs(total),
    isPositive: total > 0,
    date,
    categoryId,
    envelopeIdMap: new Map(split.map(([envelopeId, cents]) => [envelopeId, Math.abs(cents)])),
    additionalNotes: null,
    templateId: null,
    isTentative: false,
    isAnomalous: false,
    parentId: null,
    ...over,
  };
};

const YEAR = new Date().getFullYear();
/** Out of order on purpose: the lists sort them. */
const MOVEMENTS = [
  movement(1, 'Train tickets', new Date(YEAR - 1, 11, 3), 3, [[3, -11_240]]),
  movement(2, 'Mercadona', new Date(YEAR, 3, 28), 1, [[2, -1_535]], { concept: 'Weekly shop' }),
  movement(3, 'Nómina Acme', new Date(YEAR, 3, 28), 2, [
    [1, 120_000],
    [4, 50_000],
  ]),
  movement(4, 'Spotify', new Date(YEAR, 3, 27), 1, [[1, -899]], { isTentative: true }),
  movement(5, 'Café Central', new Date(YEAR, 3, 27), 1, [[2, -520]]),
  movement(10, 'Hotel in Rome', new Date(YEAR, 3, 20), 3, [[1, -24_000]], { parentId: 1 }),
  movement(11, 'Flight to Rome', new Date(YEAR, 3, 18), 3, [[1, -18_650]], {
    parentId: 1,
    isAnomalous: true,
  }),
  movement(6, 'Repsol', new Date(YEAR, 3, 16), 3, [[3, -8_300]], {
    concept: 'Petrol',
    isTentative: true,
  }),
  movement(7, 'New laptop', new Date(YEAR, 3, 12), 1, [[1, -129_900]], { isAnomalous: true }),
  movement(
    8,
    'A movement whose name is far too long to fit in any of these lists',
    new Date(YEAR, 3, 10),
    1,
    [
      [4, -12_000_000],
      [2, -345_678],
    ],
    { isTentative: true, isAnomalous: true, concept: 'A concept that is much too long as well' },
  ),
  movement(12, 'Hypermarket and petrol', new Date(YEAR, 3, 26), 1, [
    [2, -4_250],
    [3, -5_000],
    [1, -1_000],
  ]),
  movement(9, 'Karate fee', new Date(YEAR, 3, 5), 1, [[1, -4_500]]),
];
/** It counts in May, so its movements of April are greyed out. */
const COMPOUNDS: CompoundMovementT[] = [
  {
    id: 1,
    accountId: 1,
    name: 'Weekend in Rome',
    isCancelable: false,
    ownerMonth: { year: YEAR, month: 4 },
    isAnomalous: false,
    notes: null,
  },
  {
    id: 2,
    accountId: 1,
    name: 'Moving house',
    isCancelable: false,
    ownerMonth: null,
    isAnomalous: true,
    notes: null,
  },
];
const periodic = (id: number, name: string): PeriodicMovementT => ({
  id,
  accountId: 1,
  name,
  concept: null,
  quantityCents: 1000,
  isPositive: false,
  dayOfMonth: 13,
  categoryId: 1,
  envelopeIdMap: new Map([[1, 1000]]),
  additionalNotes: null,
  active: true,
  startMonth: { year: YEAR, month: 0 },
  lastCreatedMonth: null,
});
const PERIODICS = [periodic(1, 'Gas'), periodic(2, 'Salary'), periodic(3, 'Internet')];
const TODAY = new Date();
/** A group's movements are never split, periodic or tentative, so no example has every section. */
const DETAILS: {
  label: string;
  /** A periodic movement's instance that doesn't exist yet. */
  upcoming?: boolean;
  movement: MovementT;
  tags: TagT[];
}[] = [
  {
    label: 'Single envelope, tentative and periodic',
    tags: [SHARED],
    movement: movement(21, 'Gas June', new Date(YEAR, 5, 13), 3, [[3, -7_382]], {
      concept: 'ABC',
      templateId: 1,
      additionalNotes: 'Estimated reading, it may change.',
      isTentative: true,
    }),
  },
  {
    label: 'In no group, so it can join one',
    tags: [],
    movement: movement(25, 'Karate fee', new Date(YEAR, 3, 5), 1, [[1, -4_500]]),
  },
  {
    label: 'Split envelope, periodic',
    tags: [WORK, SHARED],
    movement: movement(
      22,
      'Salary June',
      new Date(YEAR, 5, 13),
      2,
      [
        [2, 20_000],
        [4, 65_000],
        [3, 15_000],
        [1, 120_000],
      ],
      {
        concept: 'ABC',
        templateId: 2,
        additionalNotes: 'Includes the summer bonus.\nThe payslip is in the shared folder.',
      },
    ),
  },
  {
    label: 'In a group, no tags or notes',
    tags: [],
    movement: movement(23, 'Hotel in Rome', new Date(YEAR, 3, 20), 3, [[1, -24_000]], {
      parentId: 1,
    }),
  },
  {
    label: 'In an anomalous group, long texts',
    tags: [WORK, TRIP, SHARED, LONG],
    movement: movement(
      24,
      'A movement whose name is far too long to fit in only one line of this card or the modal',
      new Date(YEAR - 1, 10, 30),
      1,
      [[4, -12_345_678]],
      {
        concept: 'A concept that is much too long as well, with a reference ES12-0000-9999',
        parentId: 2,
        isAnomalous: true,
        additionalNotes: 'A long note, to see how it looks when it takes several lines. '.repeat(6),
      },
    ),
  },
];
DETAILS.push({
  label: 'Upcoming',
  movement: upcomingMovement(
    { ...PERIODICS[2], concept: 'Fibre 1 Gb', quantityCents: 4_590, categoryId: 1, dayOfMonth: 0 },
    new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + 5),
  ),
  tags: [],
  upcoming: true,
});
const TAGS: Record<number, TagT[]> = { 2: [SHARED], 3: [WORK], 7: [WORK, TRIP, SHARED] };

/**
 * Dev-only page (route /test/movement): the movement's detail, in the page and as a modal, the picker,
 * and the versions of the movement list, in boxes whose width can be changed. With made-up data, so it works
 * in a plain browser.
 */
@Component({
  selector: 'app-movement-test',
  imports: [
    HlmButton,
    HlmCard,
    HlmCheckbox,
    ModalPreview,
    MovementCardComponent,
    MovementCompactListComponent,
    MovementDetailComponent,
    MovementListComponent,
    MovementPickerDemoComponent,
    MultiSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1488px] flex-col gap-6 p-6">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Movements</h1>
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
        Always a modal; shown here in the page to see them side by side. Confirm changes the
        movement until the page is reloaded; Received only says so. Edit and the links say they were
        clicked. × and Close only work in the modal.
      </p>
      <div class="flex flex-wrap items-start gap-6">
        @for (d of details(); track d.movement.id) {
          <section class="flex w-140 max-w-full flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="type-label">{{ d.label }}</span>
              <button hlmBtn size="sm" variant="outline" (click)="openDetail(d.movement.id)">
                Open in a modal
              </button>
            </div>
            <app-movement-detail
              appModalPreview
              [tags]="d.tags"
              [upcoming]="d.upcoming ?? false"
              [movement]="d.movement"
              [envelopes]="envelopes"
              [categories]="categories"
              [periodics]="periodics"
              [compounds]="compounds"
              (confirmed)="change(d.movement.id, { isTentative: false })"
              (received)="clicked('Received, after saying yes')"
              (editRequested)="clicked('Edit')"
              (periodicOpened)="clicked($event.name)"
              (compoundOpened)="clicked($event.name)"
              (groupCreationRequested)="clicked('Create group')"
              (groupJoinRequested)="clicked('Add to existing group')"
            />
          </section>
        }
      </div>

      <h2 class="type-card-title mt-4">Picker</h2>
      <app-movement-picker-demo
        [examples]="examples"
        [envelopes]="envelopes"
        [categories]="categories"
        [compounds]="compounds"
        [tagsByMovement]="tags"
      />

      <h2 class="type-card-title mt-4">Lists and card</h2>
      <section
        class="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border border-border bg-card p-4"
      >
        <div class="flex items-center gap-3">
          <label for="box-width" class="type-label">Width of each box</label>
          <input
            #box
            id="box-width"
            type="range"
            min="200"
            max="1440"
            step="10"
            class="w-72 accent-(--brand)"
            [value]="width()"
            (input)="width.set(box.valueAsNumber)"
          />
          <span class="type-amount w-16">{{ width() }} px</span>
        </div>
        <div class="flex items-center gap-2">
          <hlm-checkbox
            inputId="no-movements"
            [checked]="empty()"
            (checkedChange)="empty.set($event)"
          />
          <label for="no-movements" class="type-ui cursor-pointer">No movements</label>
        </div>
        <div class="w-64">
          <app-multi-select
            label="Only these envelopes"
            [options]="pickable"
            [value]="only()"
            (valueChange)="only.set($event)"
          />
        </div>
        <span class="type-caption">The dashed line is the space each list is given.</span>
      </section>

      <div class="flex flex-wrap items-start gap-6">
        <section class="flex max-w-full flex-col gap-2" [style.width.px]="width()">
          <span class="type-label">V1 · Thin, name and amount</span>
          <div class="border border-dashed border-input">
            <app-movement-compact-list
              [movements]="movements()"
              [envelopes]="envelopes"
              [details]="false"
              [compounds]="compounds"
              [onlyEnvelopes]="onlyIds()"
              (movementOpened)="clicked($event.name)"
            />
          </div>
        </section>
        <section class="flex max-w-full flex-col gap-2" [style.width.px]="width()">
          <span class="type-label">V3 · Thin, with details</span>
          <div class="border border-dashed border-input">
            <app-movement-compact-list
              [movements]="movements()"
              [envelopes]="envelopes"
              [compounds]="compounds"
              [onlyEnvelopes]="onlyIds()"
              (movementOpened)="clicked($event.name)"
            />
          </div>
        </section>
        <section class="flex max-w-full flex-col gap-2" [style.width.px]="width()">
          <span class="type-label">V2 and V4 · Table, chosen columns</span>
          <div class="border border-dashed border-input">
            <app-movement-list
              [movements]="movements()"
              [envelopes]="envelopes"
              [categories]="categories"
              [tagsByMovement]="tags"
              [compounds]="compounds"
              storageKey="financely.test.movementList.columns"
              [onlyEnvelopes]="onlyIds()"
              (movementOpened)="clicked($event.name)"
            />
          </div>
        </section>
        <section class="flex max-w-full flex-col gap-2" [style.width.px]="width()">
          <span class="type-label">Movement card, on its own</span>
          <div class="flex flex-col gap-3 border border-dashed border-input p-3">
            @for (m of cards(); track m.id) {
              <div hlmCard>
                <app-movement-card
                  [movement]="m"
                  [envelopes]="envelopes"
                  [compounds]="compounds"
                  [onlyEnvelopes]="onlyIds()"
                  (movementOpened)="clicked($event.name)"
                />
              </div>
            }
          </div>
        </section>
      </div>
    </main>

    <ng-template #detail>
      @if (opened(); as d) {
        <app-movement-detail
          [tags]="d.tags"
          [upcoming]="d.upcoming ?? false"
          [movement]="d.movement"
          [envelopes]="envelopes"
          [categories]="categories"
          [periodics]="periodics"
          [compounds]="compounds"
          (confirmed)="change(d.movement.id, { isTentative: false })"
          (received)="clicked('Received, after saying yes')"
          (editRequested)="clicked('Edit')"
          (periodicOpened)="clicked($event.name)"
          (compoundOpened)="clicked($event.name)"
          (groupCreationRequested)="clicked('Create group')"
          (groupJoinRequested)="clicked('Add to existing group')"
        />
      }
    </ng-template>
  `,
})
export class MovementTestComponent {
  private readonly dialog = inject(BrnDialogService);
  private readonly notifications = inject(NotificationService);
  private readonly detail = viewChild.required<TemplateRef<unknown>>('detail');

  protected readonly themes = THEMES;
  protected readonly theme = devTheme();
  protected readonly width = signal(440);
  protected readonly empty = signal(false);
  protected readonly details = signal(DETAILS);
  private readonly openedId = signal<number | null>(null);
  protected readonly opened = computed(() =>
    this.details().find((d) => d.movement.id === this.openedId()),
  );
  protected readonly periodics = PERIODICS;
  protected readonly compounds = COMPOUNDS;
  protected readonly only = signal<EntitySelection>('all');
  protected readonly onlyIds = computed(() => {
    const only = this.only();
    return only === 'all' ? null : only;
  });
  protected readonly pickable = ENVELOPES.map((e) => ({
    id: e.id,
    name: e.name,
    color: 'var(--color-info)',
  }));
  /** Filtered as the backend would: movements with any of the envelopes. */
  protected readonly movements = computed(() => {
    const ids = this.onlyIds();
    if (this.empty()) return [];
    return ids ? MOVEMENTS.filter((m) => ids.some((id) => m.envelopeIdMap.has(id))) : MOVEMENTS;
  });
  /** A split one, tentative, in a group and anomalous, and a long one. */
  protected readonly cards = computed(() =>
    this.movements().filter((m) => [12, 4, 11, 8].includes(m.id)),
  );
  protected readonly examples = MOVEMENTS;
  protected readonly envelopes = ENVELOPES;
  protected readonly categories = CATEGORIES;
  protected readonly tags = TAGS;

  protected openDetail(id: number): void {
    this.openedId.set(id);
    this.dialog.open(this.detail(), undefined, undefined, { autoFocus: 'dialog' });
  }

  protected change(id: number, changes: Partial<MovementT>): void {
    this.details.update((list) =>
      list.map((d) =>
        d.movement.id === id ? { ...d, movement: { ...d.movement, ...changes } } : d,
      ),
    );
  }

  protected clicked(what: string): void {
    this.notifications.toast('info', `Clicked: ${what}`);
  }
}

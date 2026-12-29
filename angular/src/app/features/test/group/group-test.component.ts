import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  type TemplateRef,
  viewChild,
} from '@angular/core';
import { BrnDialogService, type BrnDialogRef } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import type {
  AccountT,
  CategoryT,
  CompoundMovementT,
  EnvelopeT,
  MovementFilter,
  MovementT,
  TagT,
} from '@shared/types';
import { NotificationService } from '../../../core/notifications/notification.service';
import { THEMES } from '../../../core/theme';
import { CompoundDetailComponent } from '../../../shared/components/compound-detail/compound-detail.component';
import {
  type CompoundEdit,
  canJoin,
  newCompoundState,
} from '../../../shared/components/compound-form/compound-form-state';
import { CompoundFormComponent } from '../../../shared/components/compound-form/compound-form.component';
import { CompoundPickerComponent } from '../../../shared/components/compound-picker/compound-picker.component';
import { ModalPreview } from '../../../shared/components/modal/modal-preview.directive';
import { MovementDetailComponent } from '../../../shared/components/movement-detail/movement-detail.component';
import type { MovementEdit } from '../../../shared/components/movement-form/form-state';
import { currentMonth, dayInMonth, shiftMonth } from '../../../shared/utils';
import { devTheme } from '../dev-theme';
import { matches } from '../matches';

const monthAt = (offset: number) => shiftMonth(currentMonth(), offset);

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
const ENVELOPES = [
  envelope(1, 'Unassigned'),
  envelope(2, 'Vacation'),
  envelope(3, 'Food'),
  envelope(4, 'Savings for the summer holidays'),
  envelope(5, 'Car stuff'),
];
const CATEGORIES: CategoryT[] = [
  { id: 1, name: 'Travel', color: '#3977d5', emoji: '✈️', isDefault: false },
  { id: 2, name: 'Housing', color: '#6b4fd8', emoji: '🏠', isDefault: false },
  { id: 3, name: 'Restaurants', color: '#e5a321', emoji: '🍽️', isDefault: false },
  { id: 4, name: 'Income', color: '#1c8a4d', emoji: '💼', isDefault: true },
];

const ACCOUNT: AccountT = {
  id: 1,
  name: 'Main',
  isDefault: true,
  startingBalance: 0,
  creationDate: new Date(2020, 0, 1),
};
const TAGS: TagT[] = [
  { id: 1, type: 'user', name: 'Work', color: '#6b4fd8' },
  { id: 2, type: 'user', name: 'Trip', color: '#0e8c99' },
];
const NAMES = ['Mercadona', 'Petrol', 'Café Central', 'Train tickets', 'Cinema', 'Pharmacy'];

interface Example {
  label: string;
  compound: CompoundMovementT;
  movements: MovementT[];
}

/** Name, cents (negative: expense), envelope, category, months from this one, day. */
type Row = [string, number, number, number, number, number];

const example = (
  id: number,
  label: string,
  name: string,
  over: Partial<CompoundMovementT>,
  rows: Row[],
): Example => ({
  label,
  compound: {
    id,
    accountId: 1,
    name,
    isCancelable: false,
    ownerMonth: null,
    isAnomalous: false,
    notes: null,
    ...over,
  },
  movements: rows.map(([title, cents, envelopeId, categoryId, offset, day], i) => ({
    id: id * 100 + i,
    accountId: 1,
    name: title,
    concept: null,
    quantityCents: Math.abs(cents),
    isPositive: cents > 0,
    date: dayInMonth(monthAt(offset), day),
    categoryId,
    envelopeIdMap: new Map([[envelopeId, Math.abs(cents)]]),
    additionalNotes: null,
    templateId: null,
    isTentative: false,
    isAnomalous: over.isAnomalous ?? false,
    parentId: id,
  })),
});

const LONG =
  'A group whose name is far too long to fit in only one line of this modal, whatever it is';
const EXAMPLES: Example[] = [
  example(
    1,
    'Several months and envelopes, with notes',
    'Japan Trip',
    {
      ownerMonth: monthAt(-1),
      notes: 'Six days in Tokyo and four in Kyoto.\nMissing: the insurance.',
    },
    [
      ['Plane 1', -70_000, 2, 1, -3, 12],
      ['Hotel', -23_100, 2, 2, -1, 4],
      ['Ramen', -2_430, 3, 3, -1, 5],
      ['Refund of the train pass', 21_710, 2, 1, 0, 1],
    ],
  ),
  example(
    2,
    'Cancelable, one envelope',
    'Dinner with friends',
    { ownerMonth: monthAt(0), isCancelable: true },
    [
      ['Dinner', -12_000, 3, 3, 0, 1],
      ['Bizum Ana', 5_000, 3, 4, 0, 2],
      ['Bizum Luis', 5_000, 3, 4, 0, 2],
    ],
  ),
  example(
    3,
    'Anomalous, yearly, many movements',
    'Summer holidays',
    { ownerMonth: 'yearly', isAnomalous: true },
    Array.from(
      { length: 24 },
      (_, i): Row => [
        `Expense ${i + 1}`,
        -(1_500 + i * 730),
        [2, 3, 5][i % 3],
        [1, 3, 2][i % 3],
        -5 - (i % 2),
        1 + i,
      ],
    ),
  ),
  example(
    4,
    'Long texts, cancelable and anomalous, adds up to 0',
    LONG,
    {
      ownerMonth: monthAt(-2),
      isCancelable: true,
      isAnomalous: true,
      notes: 'A long note, to see how it looks when it takes several lines. '.repeat(6),
    },
    [
      ['A movement with a name that is much too long for its column', -12_345_678, 4, 2, -2, 28],
      ['Given back', 12_345_678, 4, 4, -1, 3],
    ],
  ),
  example(5, 'Each month: every movement counts in its own', 'Running shoes, returned', {}, [
    ['Running shoes', -8_995, 5, 2, -2, 8],
    ['Refund', 8_995, 5, 4, -1, 7],
  ]),
];

const loose = (id: number, name: string, over: Partial<MovementT> = {}): MovementT => {
  const quantityCents = 350 + ((id * 1_373) % 9_000);
  return {
    id,
    accountId: 1,
    name,
    concept: null,
    quantityCents,
    isPositive: id % 11 === 0,
    date: dayInMonth(monthAt(-Math.floor((id % 100) / 10)), 28 - (id % 10) * 2),
    categoryId: (id % 3) + 1,
    envelopeIdMap: new Map([[(id % 4) + 1, quantityCents]]),
    additionalNotes: null,
    templateId: null,
    isTentative: false,
    isAnomalous: false,
    parentId: null,
    ...over,
  };
};
/** In no group. The first three can't be in one. */
const LOOSE: MovementT[] = [
  loose(9001, 'Split: never offered', {
    quantityCents: 1000,
    envelopeIdMap: new Map([
      [2, 400],
      [3, 600],
    ]),
  }),
  loose(9002, 'Periodic: never offered', { templateId: 1 }),
  loose(9003, 'Tentative: never offered', { isTentative: true }),
  ...Array.from({ length: 60 }, (_, i) => loose(9010 + i, NAMES[i % NAMES.length])),
];

/**
 * Dev-only page (route /test/group): the group's detail and form. What's saved lasts until the page is
 * reloaded. With made-up data around today, so it works in a plain browser.
 */
@Component({
  selector: 'app-group-test',
  imports: [
    HlmButton,
    CompoundDetailComponent,
    CompoundFormComponent,
    CompoundPickerComponent,
    ModalPreview,
    MovementDetailComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1520px] flex-col gap-6 p-6">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Groups</h1>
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

      <h2 class="type-card-title">Form</h2>
      <p class="type-caption -mt-4">
        Edit is in each group's modal, below. Saving changes this page's groups, until it's
        reloaded.
      </p>
      <div class="flex flex-wrap gap-3">
        <button hlmBtn (click)="openForm([])">New group</button>
        <button hlmBtn variant="outline" (click)="openForm([looseOne])">
          New group from a movement
        </button>
      </div>

      <h2 class="type-card-title">Adding a movement to an existing group</h2>
      <p class="type-caption -mt-4">
        What “Add to existing group” will open, for “{{ joining().name }}”.
      </p>
      <div class="flex flex-wrap gap-3">
        <button hlmBtn variant="outline" (click)="openPicker()">Add to existing group</button>
      </div>

      <h2 class="type-card-title">Detail</h2>
      <p class="type-caption -mt-4">
        Always a modal; shown here in the page to see them side by side. In the modal, a movement
        opens in the same window, and closing it goes back.
      </p>

      <div class="flex flex-wrap items-start gap-6">
        @for (e of examples(); track e.compound.id) {
          <section class="flex w-180 max-w-full flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="type-label">{{ e.label }}</span>
              <button hlmBtn size="sm" variant="outline" (click)="open(e.compound.id)">
                Open in a modal
              </button>
            </div>
            <app-compound-detail
              appModalPreview
              [compound]="e.compound"
              [movements]="e.movements"
              [envelopes]="envelopes"
              [categories]="categories"
              (movementOpened)="open(e.compound.id, $event.id)"
              (editRequested)="open(e.compound.id, null, true)"
              (deleted)="delete(e.compound.id, $event)"
            />
          </section>
        }
      </div>
    </main>

    <ng-template #detail>
      @if (opened(); as e) {
        @if (movement(); as m) {
          <app-movement-detail
            [movement]="m"
            [envelopes]="envelopes"
            [categories]="categories"
            [compounds]="[e.compound]"
            [fromDetail]="true"
            (closed)="movementId.set(null)"
            (editRequested)="clicked('Edit the movement')"
            (compoundOpened)="movementId.set(null)"
          />
        } @else if (editing()) {
          <app-compound-form
            [compound]="e.compound"
            [movements]="e.movements"
            [account]="account"
            [envelopes]="envelopes"
            [categories]="categories"
            [tags]="tags"
            [candidates]="candidates()"
            [nameSuggestions]="names()"
            [fromDetail]="true"
            (nameTyped)="typed.set($event)"
            (candidatesRequested)="filter.set($event)"
            (cancelled)="editing.set(false)"
            (newMovementsKept)="keep($event); editing.set(false)"
            (saved)="save($event, e); editing.set(false)"
          />
        } @else {
          <app-compound-detail
            [compound]="e.compound"
            [movements]="e.movements"
            [envelopes]="envelopes"
            [categories]="categories"
            (movementOpened)="movementId.set($event.id)"
            (editRequested)="editing.set(true)"
            (deleted)="delete(e.compound.id, $event)"
          />
        }
      }
    </ng-template>

    <ng-template #picker>
      <app-compound-picker
        [movement]="joining()"
        [options]="examples()"
        (picked)="join($event); ref?.close()"
      />
    </ng-template>

    <ng-template #form>
      <app-compound-form
        [movements]="startWith()"
        [account]="account"
        [envelopes]="envelopes"
        [categories]="categories"
        [tags]="tags"
        [candidates]="candidates()"
        [nameSuggestions]="names()"
        (nameTyped)="typed.set($event)"
        (candidatesRequested)="filter.set($event)"
        (newMovementsKept)="keep($event); ref?.close()"
        (saved)="save($event); ref?.close()"
      />
    </ng-template>
  `,
})
export class GroupTestComponent {
  private readonly dialog = inject(BrnDialogService);
  private readonly notifications = inject(NotificationService);
  private readonly detail = viewChild.required<TemplateRef<unknown>>('detail');
  private readonly picker = viewChild.required<TemplateRef<unknown>>('picker');
  private readonly form = viewChild.required<TemplateRef<unknown>>('form');

  protected readonly themes = THEMES;
  protected readonly theme = devTheme();
  protected readonly envelopes = ENVELOPES;
  protected readonly categories = CATEGORIES;
  protected readonly account = ACCOUNT;
  protected readonly tags = TAGS;
  protected readonly looseOne = LOOSE[3];

  protected readonly examples = signal(EXAMPLES);
  private readonly loose = signal(LOOSE);
  private nextId = 100_000;

  protected readonly filter = signal<MovementFilter>({});
  /** As the backend gives them: also the ones that can't be added. */
  protected readonly candidates = computed(() =>
    [...this.loose(), ...this.examples().flatMap((e) => e.movements)].filter((m) =>
      matches(m, this.filter()),
    ),
  );
  protected readonly typed = signal('');
  protected readonly names = computed(() =>
    this.typed() ? NAMES.filter((n) => n.toLowerCase().startsWith(this.typed().toLowerCase())) : [],
  );

  private readonly openedId = signal<number | null>(null);
  protected readonly movementId = signal<number | null>(null);
  protected readonly editing = signal(false);
  protected readonly startWith = signal<MovementT[]>([]);
  protected ref: BrnDialogRef | null = null;
  protected readonly opened = computed(() =>
    this.examples().find((e) => e.compound.id === this.openedId()),
  );
  protected readonly movement = computed(() =>
    this.opened()?.movements.find((m) => m.id === this.movementId()),
  );

  protected open(id: number, movementId: number | null = null, editing = false): void {
    this.openedId.set(id);
    this.movementId.set(movementId);
    this.editing.set(editing);
    this.ref = this.dialog.open(this.detail(), undefined, undefined, { autoFocus: 'dialog' });
  }

  protected openForm(movements: MovementT[]): void {
    this.startWith.set(movements);
    this.ref = this.dialog.open(this.form());
  }

  /** The first one that is in no group yet: each one added gives way to the next. */
  protected readonly joining = computed(
    () => this.loose().find((m) => canJoin(m, newCompoundState([]), null)) ?? LOOSE[3],
  );

  protected openPicker(): void {
    this.ref = this.dialog.open(this.picker());
  }

  protected join(compound: CompoundMovementT): void {
    const m = this.joining();
    this.loose.update((list) => list.filter((x) => x.id !== m.id));
    const isAnomalous = m.isAnomalous || compound.isAnomalous;
    this.examples.update((list) =>
      list.map((e) =>
        e.compound.id === compound.id
          ? { ...e, movements: [...e.movements, { ...m, isAnomalous, parentId: compound.id }] }
          : e,
      ),
    );
    this.notifications.toast('success', `“${m.name}” added to “${compound.name}”`);
  }

  /** As the backend would, with the group (`e`) or a new one. */
  protected save({ fields, members }: CompoundEdit, e?: Example): void {
    const id = e?.compound.id ?? this.nextId++;
    const isAnomalous = (m: MovementT): boolean => m.isAnomalous || fields.isAnomalous;
    const all = [...this.loose(), ...this.examples().flatMap((x) => x.movements)];
    const added = all.filter((m) => members.addIds.includes(m.id));
    const created = members.newChildren.map((c) =>
      this.create({ movement: { ...c, isAnomalous: !!c.isAnomalous }, tagIds: c.tagIds ?? [] }),
    );
    const kept = e?.movements.filter((m) => !members.removeIds.includes(m.id)) ?? [];
    const removed = e?.movements.filter((m) => members.removeIds.includes(m.id)) ?? [];
    const saved: Example = {
      label: e?.label ?? 'Created here',
      compound: { id, accountId: 1, ...fields, ownerMonth: fields.ownerMonth ?? null },
      movements: [...kept, ...added, ...created].map((m) => ({
        ...m,
        parentId: id,
        isAnomalous: isAnomalous(m),
      })),
    };
    this.examples.update((list) => (e ? list.map((x) => (x === e ? saved : x)) : [saved, ...list]));
    this.loose.update((list) => [
      ...list.filter((m) => !members.addIds.includes(m.id)),
      ...removed.map((m) => ({ ...m, parentId: null })),
    ]);
    this.notifications.toast('success', 'Group saved');
  }

  protected keep(edits: MovementEdit[]): void {
    this.loose.update((list) => [...list, ...edits.map((edit) => this.create(edit))]);
    this.notifications.toast('success', `Movements saved on their own: ${edits.length}`);
  }

  protected delete(id: number, movementsToo: boolean): void {
    const movements = this.examples().find((e) => e.compound.id === id)?.movements ?? [];
    this.examples.update((list) => list.filter((e) => e.compound.id !== id));
    if (!movementsToo)
      this.loose.update((list) => [...list, ...movements.map((m) => ({ ...m, parentId: null }))]);
    this.ref?.close();
    this.notifications.toast(
      'success',
      movementsToo ? 'Group and its movements deleted' : 'Group deleted, its movements kept',
    );
  }

  protected clicked(what: string): void {
    this.notifications.toast('info', `Clicked: ${what}`);
  }

  private create({ movement }: MovementEdit): MovementT {
    return {
      ...movement,
      id: this.nextId++,
      accountId: 1,
      templateId: null,
      isTentative: false,
      parentId: null,
    };
  }
}

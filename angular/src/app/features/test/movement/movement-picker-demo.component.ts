import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type TemplateRef,
  viewChild,
} from '@angular/core';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { foldText } from '@shared/text';
import type {
  AccountT,
  CategoryT,
  CompoundMovementT,
  EnvelopeT,
  MovementFilter,
  MovementT,
  TagT,
} from '@shared/types';
import { categoryColor } from '../../../shared/chart-data';
import { ModalImports } from '../../../shared/components/modal/modal.component';
import { MovementCardComponent } from '../../../shared/components/movement-card/movement-card.component';
import {
  MovementPickerComponent,
  PICKER_MOVEMENTS_SHOWN,
} from '../../../shared/components/movement-picker/movement-picker.component';

const ACCOUNTS: AccountT[] = [
  { id: 1, name: 'Main', isDefault: true, startingBalance: 0, creationDate: new Date(2025, 0, 1) },
];
const NAMES = ['Mercadona', 'Petrol', 'Café Central', 'Train tickets', 'Cinema', 'Pharmacy'];
/** The page's examples and these, one every three days, so there are more than the picker lists. */
const MORE: MovementT[] = Array.from({ length: 90 }, (_, i) => {
  const quantityCents = 350 + ((i * 1_373) % 9_000);
  return {
    id: 1000 + i,
    accountId: 1,
    name: NAMES[i % NAMES.length],
    concept: null,
    quantityCents,
    isPositive: i % 11 === 0,
    date: new Date(new Date().getFullYear(), 3, 1 - i * 3),
    categoryId: (i % 3) + 1,
    envelopeIdMap: new Map([[(i % 4) + 1, quantityCents]]),
    additionalNotes: null,
    templateId: null,
    isTentative: false,
    isAnomalous: false,
    parentId: null,
  };
});

/** What the backend does with the filter (`movement:getAll`), for the made-up movements. */
function matches(m: MovementT, filter: MovementFilter, tags: TagT[]): boolean {
  const { date, amount, text } = filter;
  const day = [m.date.getFullYear(), m.date.getMonth() + 1, m.date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
  const texts = { name: m.name, concept: m.concept ?? '', notes: m.additionalNotes ?? '' };
  const found = (value: string): boolean => {
    const [a, b] = [foldText(value), foldText(text!.query)];
    if (text!.condition === 'exact') return a === b;
    if (text!.condition === 'startsWith') return a.startsWith(b);
    return text!.condition === 'endsWith' ? a.endsWith(b) : a.includes(b);
  };
  return (
    (!date?.from || day >= date.from) &&
    (!date?.to || day <= date.to) &&
    (amount?.from == null || m.quantityCents >= amount.from) &&
    (amount?.to == null || m.quantityCents <= amount.to) &&
    (filter.isPositive == null || m.isPositive === filter.isPositive) &&
    (filter.envelopeIds?.some((id) => m.envelopeIdMap.has(id)) ?? true) &&
    (filter.categoryIds?.includes(m.categoryId) ?? true) &&
    (filter.tags?.ids.some((id) => tags.some((t) => t.id === id)) ?? true) &&
    (!text || (text.field === 'all' ? Object.values(texts).some(found) : found(texts[text.field])))
  );
}

/**
 * The movement picker on /test/movement, to choose one or several. It can open over another modal,
 * as it will from a group's form.
 */
@Component({
  selector: 'app-movement-picker-demo',
  imports: [HlmButton, ModalImports, MovementCardComponent, MovementPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <div class="flex flex-wrap items-center gap-x-8 gap-y-3">
        <div class="flex items-center gap-1" role="group" aria-label="To choose">
          <span class="type-label mr-1">To choose</span>
          @for (o of amounts; track o.label) {
            <button
              hlmBtn
              size="sm"
              [variant]="multiple() === o.value ? 'secondary' : 'ghost'"
              [attr.aria-pressed]="multiple() === o.value"
              (click)="multiple.set(o.value)"
            >
              {{ o.label }}
            </button>
          }
        </div>
        <div class="flex items-center gap-1" role="group" aria-label="Movements listed">
          <span class="type-label mr-1">Movements listed</span>
          @for (n of limits; track n) {
            <button
              hlmBtn
              size="sm"
              [variant]="limit() === n ? 'secondary' : 'ghost'"
              [attr.aria-pressed]="limit() === n"
              (click)="limit.set(n)"
            >
              {{ n }}
            </button>
          }
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <button hlmBtn (click)="open()">Open the picker</button>
        <button hlmBtn variant="outline" (click)="openForm()">Over another modal</button>
        <span class="type-caption"> Chosen: {{ chosenNames() || 'none yet' }} </span>
      </div>
    </div>

    <ng-template #picker>
      <app-movement-picker
        [accounts]="accounts"
        [envelopes]="envelopes()"
        [categories]="pickable()"
        [tags]="tags"
        [compounds]="compounds()"
        [filter]="filter()"
        [movements]="movements()"
        [multiple]="multiple()"
        [limit]="limit()"
        (filterApplied)="filter.set($event)"
        (picked)="chosen.set($event)"
      />
    </ng-template>

    <ng-template #form>
      <app-modal title="A form that needs movements" header="brand">
        <div class="flex flex-col gap-3">
          <ul class="rounded-md border border-border">
            @for (m of chosen(); track m.id) {
              <li class="border-b border-(--divider) last:border-b-0">
                <app-movement-card [movement]="m" [envelopes]="envelopes()" />
              </li>
            } @empty {
              <li class="px-4 py-2.5 text-muted-foreground">No movements chosen.</li>
            }
          </ul>
          <button hlmBtn type="button" class="modal-btn self-start" (click)="open()">
            Choose movements
          </button>
        </div>
      </app-modal>
    </ng-template>
  `,
})
export class MovementPickerDemoComponent {
  private readonly dialog = inject(BrnDialogService);
  private readonly picker = viewChild.required<TemplateRef<unknown>>('picker');
  private readonly form = viewChild.required<TemplateRef<unknown>>('form');

  readonly examples = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  readonly compounds = input.required<CompoundMovementT[]>();
  readonly tagsByMovement = input.required<Record<number, TagT[]>>();

  protected readonly accounts = ACCOUNTS;
  protected readonly pickable = computed(() =>
    this.categories().map((c) => ({ id: c.id, name: c.name, color: categoryColor(c) })),
  );
  protected readonly tags = [
    { id: 1, name: 'Work', color: '#6b4fd8' },
    { id: 2, name: 'Trip', color: '#0e8c99' },
    { id: 3, name: 'Shared', color: '#e5a321' },
  ];
  protected readonly amounts = [
    { value: false, label: 'One' },
    { value: true, label: 'Several' },
  ];
  protected readonly limits = [10, PICKER_MOVEMENTS_SHOWN, 100];
  protected readonly multiple = signal(true);
  protected readonly limit = signal(PICKER_MOVEMENTS_SHOWN);

  protected readonly filter = signal<MovementFilter>({});
  protected readonly movements = computed(() =>
    [...this.examples(), ...MORE].filter((m) =>
      matches(m, this.filter(), this.tagsByMovement()[m.id] ?? []),
    ),
  );
  protected readonly chosen = signal<MovementT[]>([]);
  protected readonly chosenNames = computed(() =>
    this.chosen()
      .map((m) => m.name)
      .join(', '),
  );

  protected open(): void {
    this.filter.set({});
    this.dialog.open(this.picker());
  }

  protected openForm(): void {
    this.dialog.open(this.form());
  }
}

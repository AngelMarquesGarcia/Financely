import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSlidersHorizontal } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import type { CategoryT, CompoundMovementT, EnvelopeT, MovementT, TagT } from '@shared/types';
import { MoneyPipe } from '../../pipes/money.pipe';
import { moneyColor } from '../../utils';
import { CutTextComponent } from '../cut-text/cut-text.component';
import { TagComponent } from '../tag/tag.component';
import { buildMovementRows, type MovementRow } from './movement-rows';

export type OptionalColumn = 'date' | 'category' | 'envelope' | 'tags' | 'concept';

/** `min`: the px it needs to be readable. A `fixed` column is that wide; the rest share what's left. */
const OPTIONAL_COLUMNS: { key: OptionalColumn; label: string; min: number; fixed?: boolean }[] = [
  { key: 'date', label: 'Date', min: 92, fixed: true },
  { key: 'category', label: 'Category', min: 120 },
  { key: 'envelope', label: 'Envelope', min: 120 },
  { key: 'tags', label: 'Tags', min: 130 },
  { key: 'concept', label: 'Concept', min: 120 },
];
const NAME_MIN = 140;
const AMOUNT_WIDTH = 132;
const DEFAULT_COLUMNS: OptionalColumn[] = ['envelope'];
let idSeq = 0;

/**
 * The movements as a table, most recent first. Name and Amount are always there; the user chooses
 * the other columns. It fills its container; for a narrow one, `app-movement-compact-list`.
 */
@Component({
  selector: 'app-movement-list',
  imports: [
    CutTextComponent,
    HlmButtonImports,
    HlmCardImports,
    HlmCheckboxImports,
    HlmPopoverImports,
    HlmTableImports,
    HlmTooltipImports,
    MoneyPipe,
    NgIcon,
    TagComponent,
  ],
  providers: [provideIcons({ lucideSlidersHorizontal })],
  templateUrl: './movement-list.component.html',
  host: { class: 'block min-w-0' },
})
export class MovementListComponent implements OnInit {
  readonly movements = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  /** Movement id → tags. Ids without tags may be absent. */
  readonly tagsByMovement = input<Record<number, TagT[]>>({});
  readonly heading = input('Movements');
  /** The account's groups, to grey out the movements whose group counts in another month. */
  readonly compounds = input<CompoundMovementT[]>([]);
  /**
   * The envelopes the list is about, when it's limited to some: a split movement shows only its part in
   * them. It doesn't filter the movements.
   */
  readonly onlyEnvelopes = input<readonly number[] | null>(null);
  /** localStorage key for the visible-column choice, so each list can remember its own. */
  readonly storageKey = input('financely.movementList.columns');
  /** The optional columns shown until the user picks others. */
  readonly defaultColumns = input<OptionalColumn[]>(DEFAULT_COLUMNS);

  /** A row was clicked, or Enter or Space pressed on it: open that movement. */
  readonly movementOpened = output<MovementT>();

  protected readonly optionalColumns = OPTIONAL_COLUMNS;
  protected readonly amountWidth = AMOUNT_WIDTH;
  protected readonly visible = signal<OptionalColumn[]>(DEFAULT_COLUMNS);
  protected readonly shownColumns = computed(() =>
    OPTIONAL_COLUMNS.filter((c) => this.visible().includes(c.key)),
  );
  /** Narrower than this, the table scrolls sideways instead of crushing its columns. */
  protected readonly minWidth = computed(() =>
    this.shownColumns().reduce((sum, c) => sum + c.min, NAME_MIN + AMOUNT_WIDTH),
  );
  protected readonly rows = computed(() =>
    buildMovementRows(
      this.movements(),
      this.envelopes(),
      this.categories(),
      this.tagsByMovement(),
      this.compounds(),
      this.onlyEnvelopes(),
    ),
  );

  protected amountColor(row: MovementRow): string {
    return row.muted ? 'var(--muted-foreground)' : moneyColor(row.signedCents);
  }
  protected readonly uid = `movement-list-${idSeq++}-`;

  protected open(id: number): void {
    const movement = this.movements().find((m) => m.id === id);
    if (movement) this.movementOpened.emit(movement);
  }

  ngOnInit(): void {
    this.visible.set(this.readStoredColumns());
  }

  protected toggleColumn(key: OptionalColumn): void {
    const next = this.visible().includes(key)
      ? this.visible().filter((k) => k !== key)
      : [...this.visible(), key];
    this.visible.set(next);
    localStorage.setItem(this.storageKey(), JSON.stringify(next));
  }

  private readStoredColumns(): OptionalColumn[] {
    const raw = localStorage.getItem(this.storageKey());
    if (!raw) return this.defaultColumns();
    try {
      const keys = JSON.parse(raw) as string[];
      return OPTIONAL_COLUMNS.map((c) => c.key).filter((k) => keys.includes(k));
    } catch {
      return this.defaultColumns();
    }
  }
}

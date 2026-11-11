import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import type { CategoryT, EnvelopeT, MovementT, TagT } from '@shared/types';
import { MoneyPipe } from '../../pipes/money.pipe';
import { categoryColor, envelopeColor } from '../../chart-data';
import { fmtShortDate, hexAlpha, moneyColor, signedCents } from '../../utils';

export type OptionalColumn = 'date' | 'category' | 'envelope' | 'tags' | 'concept';

const OPTIONAL_COLUMNS: { key: OptionalColumn; label: string; width: string }[] = [
  { key: 'date', label: 'Date', width: '58px' },
  { key: 'category', label: 'Category', width: 'minmax(0, 1fr)' },
  { key: 'envelope', label: 'Envelope', width: 'minmax(0, 1fr)' },
  { key: 'tags', label: 'Tags', width: 'minmax(0, 1.1fr)' },
  { key: 'concept', label: 'Concept', width: 'minmax(0, 1.1fr)' },
];
const DEFAULT_COLUMNS: OptionalColumn[] = ['envelope'];

interface EnvelopeShare {
  name: string;
  color: string;
  signedCents: number;
}

interface Row {
  id: number;
  name: string;
  tentative: boolean;
  anomalous: boolean;
  date: string;
  category: { label: string; color: string } | null;
  envelopes: EnvelopeShare[];
  tags: TagT[];
  concept: string;
  signedCents: number;
}

/** Movement table where Name and Amount are fixed and the other columns are user-toggleable. */
@Component({
  selector: 'app-movement-list',
  imports: [MoneyPipe],
  templateUrl: './movement-list.component.html',
  styleUrl: './movement-list.component.scss',
})
export class MovementListComponent implements OnInit {
  readonly movements = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  /** Movement id → tags. Ids without tags may be absent. */
  readonly tagsByMovement = input<Record<number, TagT[]>>({});
  readonly heading = input('Latest movements');
  /** localStorage key for the visible-column choice, so each list can remember its own. */
  readonly storageKey = input('financely.movementList.columns');

  protected readonly optionalColumns = OPTIONAL_COLUMNS;
  protected readonly visible = signal<OptionalColumn[]>(DEFAULT_COLUMNS);
  protected readonly configOpen = signal(false);
  /** Split-envelope popover. Fixed-positioned so the scrolling list body can't clip it. */
  protected readonly split = signal<{ shares: EnvelopeShare[]; top: number; left: number } | null>(
    null,
  );

  protected readonly moneyColor = moneyColor;
  protected readonly hexAlpha = hexAlpha;

  protected readonly gridTemplate = computed(() =>
    [
      'minmax(0, 1.6fr)',
      ...OPTIONAL_COLUMNS.filter((c) => this.isVisible(c.key)).map((c) => c.width),
      'auto',
    ].join(' '),
  );

  protected readonly rows = computed<Row[]>(() => {
    const envelopes = this.envelopes();
    const categories = this.categories();
    const tags = this.tagsByMovement();
    return this.movements().map((m) => {
      const cat = categories.find((c) => c.id === m.categoryId);
      return {
        id: m.id,
        name: m.name,
        tentative: m.isTentative,
        anomalous: m.isAnomalous,
        date: fmtShortDate(m.date),
        category: cat
          ? { label: `${cat.emoji ?? ''} ${cat.name}`.trim(), color: categoryColor(cat) }
          : null,
        envelopes: [...m.envelopeIdMap].map(([id, cents]) => ({
          name: envelopes.find((e) => e.id === id)?.name ?? `#${id}`,
          color: envelopeColor(envelopes, id),
          signedCents: m.isPositive ? cents : -cents,
        })),
        tags: tags[m.id] ?? [],
        concept: m.concept ?? '',
        signedCents: signedCents(m),
      };
    });
  });

  private readonly host = inject(ElementRef<HTMLElement>);

  ngOnInit(): void {
    this.visible.set(this.readStoredColumns());
  }

  protected isVisible(key: OptionalColumn): boolean {
    return this.visible().includes(key);
  }

  protected toggleColumn(key: OptionalColumn): void {
    const next = this.isVisible(key)
      ? this.visible().filter((k) => k !== key)
      : [...this.visible(), key];
    this.visible.set(next);
    localStorage.setItem(this.storageKey(), JSON.stringify(next));
  }

  protected showSplit(event: Event, shares: EnvelopeShare[]): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.split.set({ shares, top: rect.bottom + 6, left: rect.left });
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    const panel = this.host.nativeElement.querySelector('.ml-config');
    if (panel && !panel.contains(target as Node)) this.configOpen.set(false);
  }

  private readStoredColumns(): OptionalColumn[] {
    const raw = localStorage.getItem(this.storageKey());
    if (!raw) return DEFAULT_COLUMNS;
    try {
      const keys = JSON.parse(raw) as string[];
      return OPTIONAL_COLUMNS.map((c) => c.key).filter((k) => keys.includes(k));
    } catch {
      return DEFAULT_COLUMNS;
    }
  }
}

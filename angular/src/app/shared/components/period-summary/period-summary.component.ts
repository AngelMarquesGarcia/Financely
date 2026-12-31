import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight, lucideChevronRight, lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { type AmountCell, AmountComponent } from '../amount/amount.component';
import {
  type Figures,
  type FiguresRow,
  averageRow,
  excludeAnomaliesLabel,
  totalRow,
} from '../figures-table/figures';

/** An envelope's month, or an account's. */
export interface PeriodFigures {
  /** At the end of the month before. */
  startingBalanceCents: number;
  /** At the end of the month. */
  balanceCents: number;
  movements: Figures;
  /** `null` when none of them is anomalous. */
  movementsWithoutAnomalies: Figures | null;
  /** `null` for a whole account: it has neither transfers nor budget, so neither is shown. */
  transfers: Figures | null;
  /** The month's; `null` without one. */
  budgetCents: number | null;
}

/** `list`: a line for each thing, that opens. `columns`: a row for each, in three columns. */
export type PeriodView = 'list' | 'columns';

interface Line extends AmountCell {
  label: string;
  /** How many it adds up, and that in words. */
  count?: number;
  countLabel?: string;
}
/** A line that opens to others. Its figure is among them, so while open it has none. */
interface Group extends Line {
  children: Line[];
}

/** An envelope's month: its cash flow, budget, transfers and balance. */
@Component({
  selector: 'app-period-summary',
  imports: [
    AmountComponent,
    HlmCardImports,
    HlmCheckbox,
    HlmCollapsibleImports,
    HlmTooltipImports,
    NgIcon,
    NgTemplateOutlet,
  ],
  providers: [provideIcons({ lucideArrowRight, lucideChevronRight, lucideTriangleAlert })],
  templateUrl: './period-summary.component.html',
  host: { class: 'block min-w-0' },
})
export class PeriodSummaryComponent {
  /** The month, e.g. "January". */
  readonly title = input.required<string>();
  /** Whose it is. */
  readonly subtitle = input<string>();
  readonly figures = input.required<PeriodFigures>();
  /** Shows a warning icon, with this text on hover or focus. */
  readonly warning = input<string | null>(null);
  readonly view = input<PeriodView>('list');
  /** In a section, closed at first. */
  readonly averages = input(true);
  /** If there are anomalous movements, they're left out until a checkbox adds them. The balance always has them. */
  readonly anomalies = input(true);
  /** Without them, hovering an amount shows it whole. */
  readonly decimals = input(false);
  /** `columns`: an arrow before the last one. */
  readonly arrow = input(false);

  protected readonly id = `period-summary-${nextId++}`;
  protected readonly hideAnomalies = signal(true);
  protected readonly averagesOpen = signal(false);
  private readonly opened = signal<ReadonlySet<string>>(new Set());

  protected readonly movements = computed(() => {
    const f = this.figures();
    return (this.anomalies() && this.hideAnomalies() && f.movementsWithoutAnomalies) || f.movements;
  });
  protected readonly anomaliesLabel = computed(() => {
    const { movements, movementsWithoutAnomalies } = this.figures();
    if (!this.anomalies() || !movementsWithoutAnomalies) return null;
    return excludeAnomaliesLabel(movements, movementsWithoutAnomalies);
  });
  protected readonly hasMovements = computed(() => this.movements().count > 0);
  /** `null` for a whole account. */
  protected readonly hasTransfers = computed(() => {
    const { transfers } = this.figures();
    return transfers && transfers.count > 0;
  });
  /** What there's none of: it's said, not left out. */
  protected readonly none = computed(() => [
    ...(this.hasMovements()
      ? []
      : [this.figures().movements.count ? 'No other movements' : 'No movements']),
    ...(this.hasTransfers() === false ? ['No transfers'] : []),
  ]);

  /**
   * The month's, spent and remaining: this last one green within the budget, red over it. Spent is what the
   * cash flow says is out, so without the anomalous ones unless asked (`DEC-29`). `null` for a whole account.
   */
  protected readonly budget = computed<FiguresRow | null>(() => {
    const { transfers, budgetCents } = this.figures();
    if (!transfers) return null;
    const spent = this.movements().outCents;
    const remaining = budgetCents == null ? null : budgetCents - spent;
    return {
      label: 'Budget',
      cells: [
        { cents: budgetCents },
        { cents: 0 - spent, color: 'var(--foreground)' },
        {
          cents: remaining,
          color: remaining != null && remaining >= 0 ? 'var(--color-positive)' : undefined,
        },
      ],
    };
  });

  protected readonly groups = computed<Group[]>(() => {
    const { transfers } = this.figures();
    const groups: Group[] = [];
    if (this.hasMovements()) groups.push(inAndOut('Cash flow', 'movement', this.movements()));
    const budget = this.budget();
    if (budget) {
      const [monthly, spent, remaining] = budget.cells;
      groups.push({
        ...remaining,
        label: 'Budget',
        children: [
          { label: 'Monthly', ...monthly },
          { label: 'Spent', ...spent },
          { label: 'Remaining', ...remaining },
        ],
      });
    }
    if (transfers && this.hasTransfers()) groups.push(inAndOut('Transfers', 'transfer', transfers));
    return groups;
  });

  protected readonly rows = computed<FiguresRow[]>(() => {
    const { transfers } = this.figures();
    const budget = this.budget();
    const rows = [
      ...(this.hasMovements() ? [totalRow('Cash flow', this.movements())] : []),
      ...(budget ? [budget] : []),
      ...(transfers && this.hasTransfers() ? [totalRow('Transfers', transfers)] : []),
    ];
    // The last column, in the text's colour: the result, apart from what makes it up.
    return rows.map(({ label, cells: [first, second, total] }) => ({
      label,
      cells: [first, second, { ...total, color: 'var(--foreground)' }],
    }));
  });

  protected readonly averageRows = computed<FiguresRow[]>(() => {
    const { transfers } = this.figures();
    return [
      ...(this.hasMovements() ? [averageRow('Movement', this.movements())] : []),
      ...(transfers && this.hasTransfers() ? [averageRow('Transfer', transfers)] : []),
    ];
  });

  /** From the starting balance to the ending one, so with the transfers. Always with every movement, like them. */
  protected readonly change = computed<AmountCell>(() => {
    const { balanceCents, startingBalanceCents } = this.figures();
    return { cents: balanceCents - startingBalanceCents, signed: true };
  });

  protected isOpen(label: string): boolean {
    return this.opened().has(label);
  }

  /** The line above that one, or none. */
  protected before(index: number): string {
    return this.groups()[index - 1]?.label ?? '';
  }

  protected toggle(label: string): void {
    this.opened.update((open) => {
      const next = new Set(open);
      if (!next.delete(label)) next.add(label);
      return next;
    });
  }
}

function inAndOut(label: string, one: string, f: Figures): Group {
  const line = (name: string, cents: number, count: number, kind: string): Line => ({
    label: name,
    cents,
    signed: true,
    count,
    countLabel: `${count} ${kind} ${count === 1 ? one : one + 's'}`,
  });
  return {
    label,
    cents: f.netCents,
    signed: true,
    children: [
      line('In', f.inCents, f.inCount, 'incoming'),
      line('Out', -f.outCents, f.count - f.inCount, 'outgoing'),
      line('Total', f.netCents, f.count, 'total'),
    ],
  };
}

let nextId = 0;

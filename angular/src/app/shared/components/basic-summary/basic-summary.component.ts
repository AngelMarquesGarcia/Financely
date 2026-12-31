import { Component, computed, input, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { FiguresTableComponent } from '../figures-table/figures-table.component';
import {
  type Figures,
  averageRow,
  excludeAnomaliesLabel,
  totalRow,
} from '../figures-table/figures';
import { type FilterLine, filterTitle } from './describe-filter';

/** What some movements add up to: in, out and total, and their averages. */
@Component({
  selector: 'app-basic-summary',
  imports: [
    FiguresTableComponent,
    HlmCardImports,
    HlmCheckbox,
    HlmPopoverImports,
    HlmTooltipImports,
    NgIcon,
  ],
  providers: [provideIcons({ lucideTriangleAlert })],
  templateUrl: './basic-summary.component.html',
  host: { class: 'block min-w-0' },
})
export class BasicSummaryComponent {
  readonly figures = input.required<Figures>();
  /** The same without the anomalous movements. If given, a checkbox shows these. */
  readonly withoutAnomalies = input<Figures | null>(null);
  /** The active filters: a click on the title shows them. */
  readonly filters = input<FilterLine[]>([]);
  /** What it's of: "Summary for …". Without it, it comes from the filters. */
  readonly title = input<string>();
  /** Shows a warning icon, with this text on hover or focus. */
  readonly warning = input<string | null>(null);
  readonly decimals = input(true);

  protected readonly id = `basic-summary-${nextId++}`;
  protected readonly hideAnomalies = signal(false);
  protected readonly anomaliesLabel = computed(() => {
    const without = this.withoutAnomalies();
    return without && excludeAnomaliesLabel(this.figures(), without);
  });
  protected readonly subject = computed(() => this.title() ?? filterTitle(this.filters()));
  protected readonly shown = computed(
    () => (this.hideAnomalies() && this.withoutAnomalies()) || this.figures(),
  );
  protected readonly rows = computed(() => [
    totalRow('Total', this.shown()),
    averageRow('Average', this.shown()),
  ]);
}

let nextId = 0;

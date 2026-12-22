import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';
import { THEMES } from '../../../core/theme';
import { DonutChartComponent } from '../../../shared/components/donut-chart/donut-chart.component';
import { StackedBarChartComponent } from '../../../shared/components/stacked-bar-chart/stacked-bar-chart.component';
import { currentMonth, isInMonth, monthsEndingAt } from '../../../shared/utils';
import { devTheme } from '../dev-theme';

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
  envelope(4, 'Leisure'),
  envelope(5, 'Savings for the summer holidays'),
];
const CATEGORIES: CategoryT[] = [
  { id: 1, name: 'Food', color: '#d23b2b', emoji: '🛒', isDefault: false },
  { id: 2, name: 'Income', color: '#1c8a4d', emoji: '💼', isDefault: true },
  { id: 3, name: 'Transport', color: '#3977d5', emoji: '🚗', isDefault: false },
  { id: 4, name: 'Going out', color: '#e5a321', emoji: '🍻', isDefault: false },
];

/** [name, category, envelope, signed cents]: one month's usual movements. */
const MONTHLY: [string, number, number, number][] = [
  ['Nómina Acme', 2, 1, 180_000],
  ['Rent', 1, 1, -65_000],
  ['Mercadona', 1, 2, -9_850],
  ['Lidl', 1, 2, -6_420],
  ['Train pass', 3, 3, -5_460],
  ['Petrol', 3, 3, -4_800],
  ['Cinema', 4, 4, -1_890],
  ['Dinner out', 4, 4, -5_600],
  ['To the holidays', 1, 5, -20_000],
];

const THIS_MONTH = currentMonth();
const MONTHS = monthsEndingAt(THIS_MONTH, 6);

/** Six months of movements, each month's amounts nudged so the bars differ. */
const MOVEMENTS: MovementT[] = MONTHS.flatMap((ref, m) =>
  MONTHLY.map(([name, categoryId, envelopeId, cents], i) => {
    const nudge = cents > 0 ? 1 : 1 + (((m * 7 + i * 3) % 9) - 4) / 10;
    const total = Math.round(cents * nudge);
    return {
      id: m * 100 + i,
      accountId: 1,
      name,
      concept: null,
      quantityCents: Math.abs(total),
      isPositive: total > 0,
      date: new Date(ref.year, ref.month, 1 + ((i * 3) % 27)),
      categoryId,
      envelopeIdMap: new Map([[envelopeId, Math.abs(total)]]),
      additionalNotes: null,
      templateId: null,
      isTentative: false,
      isAnomalous: false,
      parentId: null,
    };
  }),
);
const MONTH_MOVEMENTS = MOVEMENTS.filter((m) => isInMonth(m.date, THIS_MONTH));

/** Dev page: every chart, with and without data. */
@Component({
  selector: 'app-charts-test',
  imports: [DonutChartComponent, HlmButton, StackedBarChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1488px] flex-col gap-6 p-6">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Charts</h1>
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

      <section class="flex flex-col gap-3">
        <span class="type-label">With data</span>
        <div class="grid grid-cols-2 items-start gap-4">
          <app-donut-chart
            [movements]="monthMovements"
            [envelopes]="envelopes"
            [categories]="categories"
          />
          <app-stacked-bar-chart
            [movements]="movements"
            [months]="months"
            [envelopes]="envelopes"
            [categories]="categories"
          />
        </div>
      </section>

      <section class="flex flex-col gap-3">
        <span class="type-label">No data</span>
        <div class="grid grid-cols-2 items-start gap-4">
          <app-donut-chart [movements]="[]" [envelopes]="envelopes" [categories]="categories" />
          <app-stacked-bar-chart
            [movements]="[]"
            [months]="months"
            [envelopes]="envelopes"
            [categories]="categories"
          />
        </div>
      </section>
    </main>
  `,
})
export class ChartsTestComponent {
  protected readonly themes = THEMES;
  protected readonly theme = devTheme();
  protected readonly envelopes = ENVELOPES;
  protected readonly categories = CATEGORIES;
  protected readonly movements = MOVEMENTS;
  protected readonly monthMovements = MONTH_MOVEMENTS;
  protected readonly months = MONTHS;
}

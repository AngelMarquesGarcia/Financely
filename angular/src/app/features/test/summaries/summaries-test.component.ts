import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import type { MovementFilter } from '@shared/types';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { THEMES } from '../../../core/theme';
import { BasicSummaryComponent } from '../../../shared/components/basic-summary/basic-summary.component';
import {
  type FilterNames,
  filterLines,
} from '../../../shared/components/basic-summary/describe-filter';
import type { Figures } from '../../../shared/components/figures-table/figures';
import {
  type PeriodFigures,
  PeriodSummaryComponent,
  type PeriodView,
} from '../../../shared/components/period-summary/period-summary.component';
import { SelectMenuComponent } from '../../../shared/components/select-menu/select-menu.component';
import { devTheme } from '../dev-theme';

/** The figures of these amounts: positive ones are in, negative ones out. */
function add(...amounts: number[]): Figures {
  const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);
  const average = (list: number[]): number =>
    list.length ? Math.round(sum(list) / list.length) : 0;
  const ins = amounts.filter((a) => a > 0);
  const outs = amounts.filter((a) => a < 0).map((a) => -a);
  return {
    count: amounts.length,
    inCount: ins.length,
    inCents: sum(ins),
    outCents: sum(outs),
    netCents: sum(amounts),
    avgInCents: average(ins),
    avgOutCents: average(outs),
    avgCents: average([...ins, ...outs]),
  };
}

const WARNING = 'Includes 1 tentative movement, so it may still change.';
const NAMES: FilterNames = {
  accounts: [{ id: 1, name: 'Everyday account' }],
  envelopes: [
    { id: 1, name: 'Unassigned' },
    { id: 2, name: 'Monthly Expenses' },
    { id: 3, name: 'Savings for the summer holidays' },
  ],
  categories: [
    { id: 1, name: 'Groceries' },
    { id: 2, name: 'Eating out with friends and family' },
    { id: 3, name: 'Transport' },
  ],
  tags: [{ id: 1, name: 'Japan trip' }],
};
const YEAR = { from: '2026-01-01', to: '2026-12-31' };

interface BasicExample {
  label: string;
  title?: string;
  filter: MovementFilter;
  figures: Figures;
  withoutAnomalies?: Figures;
  warning?: string;
}
const BASIC: BasicExample[] = [
  {
    label: 'One filter: its name',
    filter: { accountId: 1, date: YEAR, categoryIds: [1] },
    figures: add(-4_532, -6_120, -3_875, -12_040, 1_250),
  },
  {
    label: 'Several: search results',
    filter: {
      accountId: 1,
      date: YEAR,
      isPositive: false,
      amount: { from: 1_000, to: 50_000 },
      categoryIds: [1, 2, 3],
      tags: { ids: [1], matchAll: false },
      text: { query: 'dinner', field: 'name', condition: 'contains' },
    },
    figures: add(-4_532, -6_120, -48_000, -12_040),
    withoutAnomalies: add(-4_532, -6_120, -12_040),
    warning: WARNING,
  },
  {
    label: 'Only the dates',
    filter: { accountId: 1, date: { from: '2026-12-01', to: '2026-12-31' } },
    figures: add(220_000, -65_000, -4_532),
  },
  {
    label: 'Long and big',
    filter: { accountId: 1, categoryIds: [2], date: YEAR },
    figures: add(123_456_789, -98_765_432, -1_234),
  },
  {
    label: 'Given a title; nothing found',
    title: 'the trip to Lisbon',
    filter: {},
    figures: add(),
  },
];

interface PeriodExample {
  subtitle: string;
  warning?: string;
  figures: Omit<PeriodFigures, 'startingBalanceCents'>;
}
const PERIODS: Record<string, PeriodExample> = {
  drawing: {
    subtitle: 'Monthly Expenses',
    figures: {
      balanceCents: 12_300,
      movements: add(32_800, -25_000, -25_000, -4_300),
      movementsWithoutAnomalies: add(32_800, -25_000, -4_300),
      transfers: add(15_000, 5_000, -4_300),
      budgetCents: 30_000,
    },
  },
  within: {
    subtitle: 'Groceries',
    warning: WARNING,
    figures: {
      balanceCents: 8_412,
      movements: add(-4_532, -6_120, -3_875),
      movementsWithoutAnomalies: null,
      transfers: add(20_000),
      budgetCents: 20_000,
    },
  },
  noBudget: {
    subtitle: 'Savings, with no budget and no transfers',
    figures: {
      balanceCents: 1_460_000,
      movements: add(170_000),
      movementsWithoutAnomalies: null,
      transfers: add(),
      budgetCents: null,
    },
  },
  account: {
    subtitle: 'Everyday account',
    figures: {
      balanceCents: 1_583_400,
      movements: add(220_000, 5_000, -65_000, -4_532, -12_040),
      movementsWithoutAnomalies: add(220_000, 5_000, -4_532, -12_040),
      transfers: null,
      budgetCents: null,
    },
  },
  empty: {
    subtitle: 'Nothing this month',
    figures: {
      balanceCents: 12_345,
      movements: add(),
      movementsWithoutAnomalies: null,
      transfers: add(),
      budgetCents: 10_000,
    },
  },
  big: {
    subtitle: 'An envelope with a very long name that doesn’t fit in the card',
    warning: WARNING,
    figures: {
      balanceCents: -123_456_789,
      movements: add(98_765_432, -222_222_222),
      movementsWithoutAnomalies: null,
      transfers: add(12_345_678, -12_345_677),
      budgetCents: 100_000_000,
    },
  },
};

/** With the balance it must have started with. */
const EXAMPLES = Object.fromEntries(
  Object.entries(PERIODS).map(([key, { figures, ...rest }]) => [
    key,
    {
      ...rest,
      figures: {
        ...figures,
        startingBalanceCents:
          figures.balanceCents - figures.movements.netCents - (figures.transfers?.netCents ?? 0),
      },
    },
  ]),
);

/**
 * Dev-only page (route /test/summaries): the basic summary and the period summary, with made-up data.
 * Works in a plain browser, with no backend.
 */
@Component({
  selector: 'app-summaries-test',
  imports: [
    BasicSummaryComponent,
    HlmButton,
    HlmCheckbox,
    PeriodSummaryComponent,
    SelectMenuComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1680px] flex-col gap-6 p-6">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Summaries</h1>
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

      <h2 class="type-card-title">Period summary</h2>
      <section
        class="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-border bg-card p-4"
      >
        <div class="flex items-center gap-2">
          <span class="type-ui">Example</span>
          <app-select-menu
            ariaLabel="Example"
            [options]="exampleOptions"
            [value]="example()"
            (valueChange)="example.set($event)"
          />
        </div>
        @for (o of options; track o.id) {
          <div class="flex items-center gap-2">
            <hlm-checkbox [inputId]="o.id" [checked]="o.on()" (checkedChange)="o.on.set($event)" />
            <label class="type-ui cursor-pointer" [for]="o.id">{{ o.label }}</label>
          </div>
        }
      </section>
      <div class="grid grid-cols-3 items-start gap-6">
        @for (v of views; track v.view) {
          <section class="flex min-w-0 flex-col gap-2">
            <span class="type-label">{{ v.label }}</span>
            <app-period-summary
              title="January"
              [subtitle]="subtitles() ? shown().subtitle : undefined"
              [warning]="shown().warning ?? null"
              [figures]="shown().figures"
              [view]="v.view"
              [averages]="averages()"
              [arrow]="arrow()"
              [anomalies]="anomalies()"
              [decimals]="decimals()"
            />
          </section>
        }
      </div>

      <h2 class="type-card-title">Basic summary</h2>
      <section
        class="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-border bg-card p-4"
      >
        <div class="flex items-center gap-2">
          <hlm-checkbox
            inputId="basic-decimals"
            [checked]="basicDecimals()"
            (checkedChange)="basicDecimals.set($event)"
          />
          <label class="type-ui cursor-pointer" for="basic-decimals">Decimals</label>
        </div>
      </section>
      <div class="grid grid-cols-3 items-start gap-6">
        @for (b of basic; track b.label) {
          <section class="flex min-w-0 flex-col gap-2">
            <span class="type-label">{{ b.label }}</span>
            <app-basic-summary
              [title]="b.title"
              [filters]="b.filters"
              [figures]="b.figures"
              [withoutAnomalies]="b.withoutAnomalies ?? null"
              [warning]="b.warning ?? null"
              [decimals]="basicDecimals()"
            />
          </section>
        }
      </div>
    </main>
  `,
})
export class SummariesTestComponent {
  protected readonly themes = THEMES;
  protected readonly theme = devTheme();

  protected readonly basic = BASIC.map((b) => ({ ...b, filters: filterLines(b.filter, NAMES) }));
  protected readonly basicDecimals = signal(true);

  protected readonly views: { view: PeriodView; label: string }[] = [
    { view: 'columns', label: 'Columns' },
    { view: 'list', label: 'List' },
  ];
  protected readonly exampleOptions = [
    { value: 'drawing', label: 'Like the drawing' },
    { value: 'within', label: 'Within budget' },
    { value: 'noBudget', label: 'No budget nor transfers' },
    { value: 'account', label: 'A whole account' },
    { value: 'empty', label: 'Nothing this month' },
    { value: 'big', label: 'Long and big' },
  ];
  protected readonly example = signal('drawing');
  protected readonly shown = computed(() => EXAMPLES[this.example()]);
  protected readonly averages = signal(true);
  protected readonly arrow = signal(false);
  protected readonly anomalies = signal(true);
  protected readonly decimals = signal(false);
  protected readonly subtitles = signal(true);
  protected readonly options = [
    { id: 'arrow', label: 'Columns: arrow before the last', on: this.arrow },
    { id: 'averages', label: 'Averages', on: this.averages },
    { id: 'anomalies', label: 'Offer to exclude anomalies', on: this.anomalies },
    { id: 'decimals', label: 'Decimals', on: this.decimals },
    { id: 'subtitles', label: 'Whose it is', on: this.subtitles },
  ];
}

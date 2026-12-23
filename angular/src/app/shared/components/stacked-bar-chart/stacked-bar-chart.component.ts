import { Component, computed, input, linkedSignal, signal } from '@angular/core';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { barY, defineChart, text } from '@tanstack/charts';
import { Chart } from '@tanstack/charts/angular';
import { scaleBand } from '@tanstack/charts/scales/band';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { tooltip } from '@tanstack/charts/tooltip';
import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';
import {
  CHART_GROUP_LABELS,
  CHART_VAR_LABELS,
  type ChartGroup,
  type ChartVar,
  barData,
} from '../../chart-data';
import {
  CHART_THEME,
  GRID,
  TICK_LABELS,
  type ChartLook,
  DIM_OTHERS,
  type LookToggle,
  readableOn,
  readLook,
  saveLook,
  tanstackLegend,
} from '../../chart-look';
import { type MonthRef, fmtMoney } from '../../utils';
import { ChartSettingsComponent } from '../chart-settings/chart-settings.component';
import { CutTextComponent } from '../cut-text/cut-text.component';
import { SelectMenuComponent, type SelectOption } from '../select-menu/select-menu.component';

type BarVar = Exclude<ChartVar, 'cashflow'>;

/** How the bars look: the options in their settings. */
export interface BarLook extends ChartLook {
  /** The top of each stack. */
  rounded: boolean;
  /** A line in the card's colour between the segments of a bar. */
  separators: boolean;
  /** Each bar's total above it. */
  totals: boolean;
  /** Amounts inside the segments tall enough to hold them. */
  amounts: boolean;
  grid: boolean;
  /** Fade the other months on hover. */
  dim: boolean;
  /** Axis text in the text colour instead of the muted one. */
  strongAxis: boolean;
}

export const BAR_LOOK: BarLook = {
  rounded: true,
  separators: true,
  totals: true,
  amounts: false,
  grid: true,
  dim: true,
  strongAxis: false,
  thickness: 'medium',
  legend: 'ours',
  legendPosition: 'side',
};
export const BAR_LOOK_KEY = 'financely.stackedBarChart.look';

const TOGGLES: LookToggle<BarLook>[] = [
  { key: 'rounded', label: 'Rounded tops' },
  { key: 'separators', label: 'Separating lines' },
  { key: 'totals', label: 'Totals above the bars' },
  { key: 'amounts', label: 'Amounts in the segments' },
  { key: 'grid', label: 'Grid lines' },
  { key: 'strongAxis', label: 'Darker axis text' },
  { key: 'dim', label: 'Fade the others on hover' },
];
/** The gap between bars, as a share of each month's space. */
const GAP = { thin: 0.5, medium: 0.35, thick: 0.1 };

/** One stack segment: a group's value in a month. */
interface BarRow {
  month: string;
  key: string;
  label: string;
  color: string;
  value: number;
}

const VAR_OPTIONS: SelectOption<BarVar>[] = (['expense', 'income', 'count'] as BarVar[]).map(
  (v) => ({
    value: v,
    label: CHART_VAR_LABELS[v],
  }),
);
const GROUP_OPTIONS: SelectOption<ChartGroup>[] = (
  ['envelope', 'category', 'none'] as ChartGroup[]
).map((g) => ({ value: g, label: CHART_GROUP_LABELS[g] }));

/**
 * Spending, income or the number of movements per month, stacked by envelope or category, drawn by
 * TanStack Charts. It takes Financely's data and owns its selectors and its settings; `chart-data.ts` turns the data
 * into per-month values. Usage: docs/functional/frontend/charts.md.
 */
@Component({
  selector: 'app-stacked-bar-chart',
  imports: [Chart, ChartSettingsComponent, CutTextComponent, HlmCardImports, SelectMenuComponent],
  templateUrl: './stacked-bar-chart.component.html',
  host: { class: 'block min-w-0' },
})
export class StackedBarChartComponent {
  readonly movements = input.required<MovementT[]>();
  /** The months to show, oldest first. */
  readonly months = input.required<MonthRef[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();

  protected readonly toggles = TOGGLES;
  protected readonly look = signal(readLook(BAR_LOOK_KEY, BAR_LOOK));

  protected readonly varOptions = VAR_OPTIONS;
  protected readonly groupOptions = GROUP_OPTIONS;
  protected readonly variable = signal<BarVar>('expense');
  protected readonly group = signal<ChartGroup>('envelope');

  private readonly data = computed(() =>
    barData(this.movements(), this.variable(), this.group(), this.months(), {
      envelopes: this.envelopes(),
      categories: this.categories(),
    }),
  );
  /** Groups shown: the clickable legend can hide some. Reset when the groups change. */
  protected readonly visible = linkedSignal(() => this.data().groups.map((g) => g.key));
  protected readonly legend = computed(() => (this.group() === 'none' ? [] : this.data().groups));
  protected readonly isEmpty = computed(() => this.data().groups.length === 0);

  /** Rebuilt as a whole on every change: the chart only updates when `options` is a new object. */
  protected readonly options = computed(() => {
    const look = this.look();
    const { periods, groups, max } = this.data();
    const months = periods.map((p) => p.label);
    // Only the clickable legend shows what's hidden and can bring it back: with any other, all are shown.
    const visible = new Set(
      look.legend === 'interactive' ? this.visible() : groups.map((g) => g.key),
    );
    const rows: BarRow[] = groups.flatMap((g) =>
      months.map((month, i) => ({
        month,
        key: g.key,
        label: g.label,
        color: g.color,
        value: g.values[i],
      })),
    );
    const fmt = (value: number) => this.fmt(value);
    // About 4 steps on the axis, fewer when they'd be under one movement or one euro.
    const step = this.variable() === 'count' ? 1 : 100;
    const ticks = Math.max(1, Math.min(4, Math.floor(max / step)));

    // Labels are placed by hand: totals over the visible stack, amounts in the middle of their segment.
    const shownRows = rows.filter((r) => visible.has(r.key));
    const totals = months.map((month) => ({
      month,
      total: shownRows.filter((r) => r.month === month).reduce((s, r) => s + r.value, 0),
    }));
    const below = new Map<string, number>();
    const amounts = shownRows.flatMap((r) => {
      const base = below.get(r.month) ?? 0;
      below.set(r.month, base + r.value);
      return r.value >= max * 0.12 ? [{ ...r, mid: base + r.value / 2 }] : [];
    });

    // Scales are passed built: from a function, TanStack would work out their domain itself.
    const definition = defineChart({
      marks: [
        barY(shownRows, {
          id: 'bars',
          x: 'month',
          y: 'value',
          color: 'key',
          key: (r: BarRow) => `${r.key}|${r.month}`,
          radius: look.rounded ? { end: 4 } : undefined,
          stroke: look.separators ? 'var(--card)' : undefined,
          strokeWidth: look.separators ? 1.5 : undefined,
          states: look.dim ? DIM_OTHERS : undefined,
        }),
        ...(look.amounts
          ? [
              text(amounts, {
                id: 'amounts',
                x: 'month',
                y: 'mid',
                // Without the €, so it fits in thin bars.
                text: (r) => fmt(r.value).replace(/\s*€$/, ''),
                key: (r) => `${r.key}|${r.month}`,
                fill: (r) => readableOn(r.color),
                fontSize: 11,
                fontWeight: 600,
              }),
            ]
          : []),
        ...(look.totals
          ? [
              text(totals, {
                id: 'totals',
                x: 'month',
                y: 'total',
                text: (t) => fmt(t.total),
                key: 'month',
                dy: -10,
                fill: 'var(--foreground)',
                fontSize: 12,
                fontWeight: 600,
              }),
            ]
          : []),
      ],
      scales: {
        x: {
          scale: scaleBand<string>().domain(months).padding(GAP[look.thickness]),
          axis: { tickLabels: TICK_LABELS },
        },
        y: {
          // With totals, room above the tallest bar for its own; without, up to the next round value.
          scale: scaleLinear().domain([0, look.totals ? max * 1.1 : max]),
          nice: !look.totals,
          grid: look.grid && GRID,
          axis: { ticks: { count: ticks, format: (v: number) => fmt(v) }, tickLabels: TICK_LABELS },
        },
      },
      color: {
        domain: groups.map((g) => g.key),
        range: groups.map((g) => g.color),
        legend: tanstackLegend(
          look.legend,
          new Map(groups.map((g) => [g.key, g.label])),
          this.visible,
        ),
      },
      theme: look.strongAxis ? { ...CHART_THEME, muted: 'var(--foreground)' } : CHART_THEME,
      focus: 'group-x',
    });
    return {
      definition: defineChart(definition, {
        tooltip: {
          use: tooltip,
          formatGroup: (points: readonly { datum: unknown; xValue: unknown; markId: string }[]) =>
            [
              String(points[0]?.xValue ?? ''),
              ...points
                .filter((p) => p.markId === 'bars')
                .map((p) => p.datum as BarRow)
                .filter((r) => r.value > 0)
                .map((r) => `${r.label}: ${fmt(r.value)}`),
            ].join('\n'),
        },
      }),
      ariaLabel: `${CHART_VAR_LABELS[this.variable()]} per month`,
      height: look.legend === 'tanstack' || look.legend === 'interactive' ? 280 : 240,
    };
  });

  /** Saved only on a change, so whoever never touched the settings follows the defaults. */
  protected setLook(look: BarLook): void {
    this.look.set(look);
    saveLook(BAR_LOOK_KEY, look);
  }

  protected fmt(value: number): string {
    return this.variable() === 'count' ? String(value) : fmtMoney(value, { decimals: false });
  }
}

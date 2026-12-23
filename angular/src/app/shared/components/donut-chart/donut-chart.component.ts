import { Component, computed, input, linkedSignal, signal } from '@angular/core';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { defineChart } from '@tanstack/charts';
import { Chart } from '@tanstack/charts/angular';
import { pie, polar, radialArc, radialText } from '@tanstack/charts/polar';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { tooltip } from '@tanstack/charts/tooltip';
import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';
import {
  CHART_GROUP_LABELS,
  CHART_VAR_LABELS,
  type ChartGroup,
  type ChartVar,
  groupTotals,
} from '../../chart-data';
import {
  type ChartLook,
  DIM_OTHERS,
  type LookToggle,
  readableOn,
  readLook,
  saveLook,
  tanstackLegend,
} from '../../chart-look';
import { fmtMoney, moneyColor } from '../../utils';
import { ChartSettingsComponent } from '../chart-settings/chart-settings.component';
import { CutTextComponent } from '../cut-text/cut-text.component';
import { SelectMenuComponent, type SelectOption } from '../select-menu/select-menu.component';

type DonutVar = Exclude<ChartVar, 'count'>;

/** How the donut looks: the options in its settings. */
export interface DonutLook extends ChartLook {
  /** A line in the card's colour between slices. */
  separators: boolean;
  rounded: boolean;
  /** Percentages on the slices big enough to hold them. */
  labels: boolean;
  /** Fade the other slices on hover. */
  dim: boolean;
}

export const DONUT_LOOK: DonutLook = {
  separators: true,
  rounded: false,
  labels: false,
  dim: true,
  thickness: 'medium',
  legend: 'ours',
  legendPosition: 'side',
};
export const DONUT_LOOK_KEY = 'financely.donutChart.look';

const TOGGLES: LookToggle<DonutLook>[] = [
  { key: 'separators', label: 'Separating lines' },
  { key: 'rounded', label: 'Rounded corners' },
  { key: 'labels', label: 'Percentages on the slices' },
  { key: 'dim', label: 'Fade the others on hover' },
];
/** The hole's radius, as a share of the donut's. */
const HOLE = { thin: 0.76, medium: 0.62, thick: 0.5 };

type DonutGroup = Exclude<ChartGroup, 'none'>;

interface Slice {
  key: string;
  label: string;
  color: string;
  /** Slice size: |signed|, so cash flow still draws. */
  value: number;
  signed: number;
  pct: number;
}

const VAR_OPTIONS: SelectOption<DonutVar>[] = (['expense', 'income', 'cashflow'] as DonutVar[]).map(
  (v) => ({
    value: v,
    label: CHART_VAR_LABELS[v],
  }),
);
const GROUP_OPTIONS: SelectOption<DonutGroup>[] = (['envelope', 'category'] as DonutGroup[]).map(
  (g) => ({
    value: g,
    label: CHART_GROUP_LABELS[g],
  }),
);

/**
 * Spending, income or cash flow per envelope or category, as a donut drawn by TanStack Charts. It
 * takes Financely's data and owns its selectors and its settings; `chart-data.ts` turns the data into totals.
 * Usage: docs/functional/frontend/charts.md.
 */
@Component({
  selector: 'app-donut-chart',
  imports: [Chart, ChartSettingsComponent, CutTextComponent, HlmCardImports, SelectMenuComponent],
  templateUrl: './donut-chart.component.html',
  host: { class: 'block min-w-0' },
})
export class DonutChartComponent {
  readonly movements = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();

  protected readonly toggles = TOGGLES;
  protected readonly look = signal(readLook(DONUT_LOOK_KEY, DONUT_LOOK));

  protected readonly varOptions = VAR_OPTIONS;
  protected readonly groupOptions = GROUP_OPTIONS;
  protected readonly variable = signal<DonutVar>('expense');
  protected readonly group = signal<DonutGroup>('envelope');

  protected readonly slices = computed<Slice[]>(() => {
    const totals = groupTotals(this.movements(), this.variable(), this.group(), {
      envelopes: this.envelopes(),
      categories: this.categories(),
    });
    const sum = totals.reduce((s, t) => s + Math.abs(t.value), 0);
    return totals.map((t) => ({
      key: t.key,
      label: t.label,
      color: t.color,
      value: Math.abs(t.value),
      signed: t.value,
      pct: Math.round((Math.abs(t.value) / sum) * 100),
    }));
  });
  /** Slices shown: the clickable legend can hide some. Reset when the slices change. */
  protected readonly visible = linkedSignal(() => this.slices().map((s) => s.key));
  private readonly shown = computed(() => {
    // Only the clickable legend shows what's hidden and can bring it back: with any other, all are shown.
    if (this.look().legend !== 'interactive') return this.slices();
    const visible = new Set(this.visible());
    return this.slices().filter((s) => visible.has(s.key));
  });
  protected readonly total = computed(() => this.shown().reduce((s, x) => s + x.signed, 0));
  protected readonly isCashFlow = computed(() => this.variable() === 'cashflow');
  protected readonly centerLabel = computed(() => CHART_VAR_LABELS[this.variable()]);

  /** Rebuilt as a whole on every change: the chart only updates when `options` is a new object. */
  protected readonly options = computed(() => {
    const look = this.look();
    const all = this.slices();
    const shown = this.shown();
    const fmt = (cents: number) => this.fmt(cents);
    const hole = HOLE[look.thickness];
    const arcs = pie(shown, { value: 'value' });
    const arc = radialArc(arcs, {
      innerRadius: ({ radius }) => radius * hole,
      cornerRadius: look.rounded ? 4 : 0,
      stroke: look.separators ? 'var(--card)' : undefined,
      strokeWidth: look.separators ? 2 : undefined,
      color: 'key',
      key: 'key',
      states: look.dim ? DIM_OTHERS : undefined,
    });
    // The labels need the angle and radius scales; TanStack refuses them when no mark uses them.
    const donut = look.labels
      ? polar({
          radiusRatio: 1,
          marks: [
            arc,
            radialText(
              arcs.filter((a) => a.fraction >= 0.08),
              {
                angleScale: 'angle',
                radiusScale: 'radius',
                angle: 'angle',
                radius: (1 + hole) / 2,
                text: (a) => `${Math.round(a.fraction * 100)}%`,
                key: 'key',
                fill: (a) => readableOn(a.color),
                fontSize: 11,
                fontWeight: 600,
              },
            ),
          ],
          scales: {
            angle: { scale: scaleLinear().domain([0, 2 * Math.PI]) },
            radius: { scale: scaleLinear().domain([0, 1]) },
          },
        })
      : polar({ radiusRatio: 1, marks: [arc], scales: { angle: null, radius: null } });
    const definition = defineChart({
      marks: [donut],
      scales: { x: null, y: null },
      color: {
        domain: all.map((s) => s.key),
        range: all.map((s) => s.color),
        legend: tanstackLegend(
          look.legend,
          new Map(all.map((s) => [s.key, s.label])),
          this.visible,
        ),
      },
    });
    return {
      definition: defineChart(definition, {
        tooltip: {
          use: tooltip,
          format: (point: { datum: unknown }) => {
            const s = point.datum as Slice;
            return `${s.label}: ${fmt(s.signed)}`;
          },
        },
      }),
      ariaLabel: `${this.centerLabel()} per ${CHART_GROUP_LABELS[this.group()].toLowerCase()}`,
      height: look.legend === 'tanstack' || look.legend === 'interactive' ? 260 : 168,
    };
  });

  /** Saved only on a change, so whoever never touched the settings follows the defaults. */
  protected setLook(look: DonutLook): void {
    this.look.set(look);
    saveLook(DONUT_LOOK_KEY, look);
  }

  protected fmt(cents: number): string {
    return fmtMoney(cents, { sign: this.isCashFlow(), decimals: false });
  }

  protected valueColor(cents: number): string | null {
    return this.isCashFlow() ? moneyColor(cents) : null;
  }
}

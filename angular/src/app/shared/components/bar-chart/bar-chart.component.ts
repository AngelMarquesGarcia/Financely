import { Component, computed, input, signal } from '@angular/core';
import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';
import {
  CHART_GROUP_LABELS,
  CHART_VAR_LABELS,
  ChartGroup,
  ChartVar,
  barData,
} from '../../chart-data';
import { MonthRef, fmtMoney } from '../../utils';
import { SelectMenuComponent, SelectOption } from '../select-menu/select-menu.component';

type BarVar = Exclude<ChartVar, 'cashflow'>;

const VAR_OPTIONS: SelectOption[] = (['expense', 'income', 'count'] as BarVar[]).map((v) => ({
  value: v,
  label: CHART_VAR_LABELS[v],
}));
const GROUP_OPTIONS: SelectOption[] = (['envelope', 'category', 'none'] as ChartGroup[]).map(
  (g) => ({
    value: g,
    label: CHART_GROUP_LABELS[g],
  }),
);

/** Plot area height in px; bar segments are scaled against it. */
const PLOT_HEIGHT = 188;

/** Stacked monthly bars. Basic version: fixed month window supplied by the parent. */
@Component({
  selector: 'app-bar-chart',
  imports: [SelectMenuComponent],
  templateUrl: './bar-chart.component.html',
  styleUrl: './bar-chart.component.scss',
})
export class BarChartComponent {
  readonly movements = input.required<MovementT[]>();
  readonly months = input.required<MonthRef[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();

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

  protected readonly bars = computed(() => {
    const d = this.data();
    return d.periods.map((p, i) => ({
      label: p.label,
      segments: d.groups
        .map((g) => ({
          key: g.key,
          color: g.color,
          h: Math.round((g.values[i] / d.max) * PLOT_HEIGHT),
          title: `${g.label}: ${this.fmt(g.values[i])}`,
        }))
        .filter((s) => s.h > 0),
    }));
  });

  protected readonly yTicks = computed(() => {
    const max = this.data().max;
    return [3, 2, 1, 0].map((i) => this.fmt(Math.round((max * i) / 3)));
  });

  protected readonly legend = computed(() => (this.group() === 'none' ? [] : this.data().groups));
  protected readonly isEmpty = computed(() => this.data().groups.length === 0);

  protected fmt(value: number): string {
    return this.variable() === 'count' ? String(value) : fmtMoney(value, { decimals: false });
  }

  protected setVariable(v: string): void {
    this.variable.set(v as BarVar);
  }

  protected setGroup(g: string): void {
    this.group.set(g as ChartGroup);
  }
}

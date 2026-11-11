import { Component, computed, input, signal } from '@angular/core';
import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';
import {
  CHART_GROUP_LABELS,
  CHART_VAR_LABELS,
  ChartGroup,
  ChartVar,
  donutSlices,
  groupTotals,
} from '../../chart-data';
import { fmtMoney, moneyColor } from '../../utils';
import { SelectMenuComponent, SelectOption } from '../select-menu/select-menu.component';

type PieVar = Exclude<ChartVar, 'count'>;
type PieGroup = Exclude<ChartGroup, 'none'>;

const VAR_OPTIONS: SelectOption[] = (['expense', 'income', 'cashflow'] as PieVar[]).map((v) => ({
  value: v,
  label: CHART_VAR_LABELS[v],
}));
const GROUP_OPTIONS: SelectOption[] = (['envelope', 'category'] as PieGroup[]).map((g) => ({
  value: g,
  label: CHART_GROUP_LABELS[g],
}));

/** Donut of spending / income / cash flow split per envelope or per category. */
@Component({
  selector: 'app-pie-chart',
  imports: [SelectMenuComponent],
  templateUrl: './pie-chart.component.html',
  styleUrl: './pie-chart.component.scss',
})
export class PieChartComponent {
  readonly movements = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();

  protected readonly varOptions = VAR_OPTIONS;
  protected readonly groupOptions = GROUP_OPTIONS;
  protected readonly variable = signal<PieVar>('expense');
  protected readonly group = signal<PieGroup>('envelope');

  protected readonly slices = computed(() =>
    donutSlices(
      groupTotals(this.movements(), this.variable(), this.group(), {
        envelopes: this.envelopes(),
        categories: this.categories(),
      }),
    ),
  );
  protected readonly total = computed(() => this.slices().reduce((s, x) => s + x.value, 0));
  protected readonly isCashFlow = computed(() => this.variable() === 'cashflow');
  protected readonly centerLabel = computed(() => CHART_VAR_LABELS[this.variable()]);

  protected fmt(cents: number): string {
    return fmtMoney(cents, { sign: this.isCashFlow(), decimals: false });
  }

  protected valueColor(cents: number): string {
    return this.isCashFlow() ? moneyColor(cents) : 'var(--ink-soft)';
  }

  protected setVariable(v: string): void {
    this.variable.set(v as PieVar);
  }

  protected setGroup(g: string): void {
    this.group.set(g as PieGroup);
  }
}

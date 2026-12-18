import { Component, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { MoneyPipe } from '../../pipes/money.pipe';
import { moneyColor } from '../../utils';

export interface EnvelopeFigures {
  envelopeId: number;
  name: string;
  isDefault: boolean;
  cashFlowCents: number;
  /** Balance at the end of the month. */
  balanceCents: number;
  /** What's left of the month's budget (negative when overspent), or null without one. */
  budgetLeftCents: number | null;
  /** Why the figures may still change (tentative movements), or null. Shown on hovering the row. */
  warning: string | null;
}

/** Each envelope's month: cash flow, balance and what's left of its budget. */
@Component({
  selector: 'app-envelope-summary',
  imports: [HlmCardImports, HlmTableImports, HlmTooltipImports, MoneyPipe, NgIcon],
  providers: [provideIcons({ lucideTriangleAlert })],
  templateUrl: './envelope-summary.component.html',
  host: { class: 'block min-w-0' },
})
export class EnvelopeSummaryComponent {
  readonly monthLabel = input.required<string>();
  readonly envelopes = input.required<EnvelopeFigures[]>();

  protected readonly moneyColor = moneyColor;

  /** A balance or a budget is only coloured when it's negative. */
  protected levelColor(cents: number | null): string {
    return moneyColor(Math.min(cents ?? 0, 0));
  }
}

import { Component, input } from '@angular/core';
import { MoneyPipe } from '../../pipes/money.pipe';
import { moneyColor } from '../../utils';

export interface PeriodFigures {
  cashFlowCents: number;
  endingBalanceCents: number;
}

/** One month at a glance: the account ("Global") and its default envelope. */
@Component({
  selector: 'app-period-summary-card',
  imports: [MoneyPipe],
  templateUrl: './period-summary-card.component.html',
  styleUrl: './period-summary-card.component.scss',
})
export class PeriodSummaryCardComponent {
  readonly monthLabel = input.required<string>();
  readonly year = input<number>();
  readonly global = input.required<PeriodFigures>();
  readonly defaultEnvelope = input<(PeriodFigures & { name: string }) | null>(null);
  /** The month holds unreviewed movements, so its figures may still change. */
  readonly tentative = input(false);

  protected readonly moneyColor = moneyColor;
}

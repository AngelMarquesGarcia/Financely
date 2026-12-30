import { Component, computed, input } from '@angular/core';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { figureColor, fmtMoney } from '../../utils';

/** An amount as the summaries take it. `null` shows "—". */
export interface AmountCell {
  cents: number | null;
  /** A change: "+" and coloured by sign. A level (a balance, a budget) is only red when negative. */
  signed?: boolean;
  /** In place of the one that follows from the figure. */
  color?: string;
}

/** An amount, coloured. Without decimals, hovering it shows it whole. */
@Component({
  selector: 'app-amount',
  imports: [HlmTooltipImports],
  template: `<span
    class="type-amount whitespace-nowrap"
    [style.color]="color()"
    [hlmTooltip]="whole()"
    [tooltipDisabled]="decimals() || amount().cents === null"
    >{{ text() }}</span
  >`,
})
export class AmountComponent {
  readonly amount = input.required<AmountCell>();
  readonly decimals = input(true);

  protected readonly color = computed(() => {
    const { cents, signed = false, color } = this.amount();
    return color ?? figureColor(cents, signed);
  });
  protected readonly whole = computed(() => this.format(true));
  protected readonly text = computed(() => this.format(this.decimals()));

  private format(decimals: boolean): string {
    const { cents, signed = false } = this.amount();
    return cents == null ? '—' : fmtMoney(cents, { sign: signed, decimals });
  }
}

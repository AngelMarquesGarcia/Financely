import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { figureColor, fmtMoney } from '../../utils';
import { type StripeColor, stripeColor } from '../stat-card/stripe';

/** A name and its figure, with nothing to click: `app-stat-card` has a breakdown. */
@Component({
  selector: 'app-simple-stat-card',
  imports: [HlmCardImports, HlmTooltipImports, NgIcon],
  providers: [provideIcons({ lucideTriangleAlert })],
  templateUrl: './simple-stat-card.component.html',
  host: { class: 'block min-w-0' },
})
export class SimpleStatCardComponent {
  readonly title = input.required<string>();
  /** `null` shows "—". */
  readonly valueCents = input<number | null>(null);
  /** Small text after the figure, e.g. "of 300 €". */
  readonly valueNote = input<string>();
  /** A change (income, expense, cash flow) is coloured by sign, with a "+"; a balance is neither. */
  readonly signed = input(true);
  /** Shows a warning icon, with this text on hover or focus. */
  readonly warning = input<string | null>(null);
  readonly stripe = input<StripeColor>('brand');
  /** The figure under the name, not beside it. */
  readonly stacked = input(false);
  /** The highlighted look: brand surface, with no stripe. */
  readonly highlight = input(false);

  protected readonly valueText = computed(() => {
    const v = this.valueCents();
    return v == null ? '—' : fmtMoney(v, { sign: this.signed(), decimals: false });
  });
  protected readonly valueColor = computed(() => figureColor(this.valueCents(), this.signed()));
  protected readonly stripeColor = computed(() => stripeColor(this.stripe()));
}

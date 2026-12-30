import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { MoneyPipe } from '../../pipes/money.pipe';
import { figureColor } from '../../utils';
import type { StatRow } from '../stat-card/stat-card.component';
import { type StripeColor, stripeColor } from '../stat-card/stripe';

/** A name and its figure, that open in place to show what it's made of. `app-stat-card` does it in a modal. */
@Component({
  selector: 'app-collapsible-stat-card',
  imports: [HlmCardImports, HlmCollapsibleImports, HlmTooltipImports, MoneyPipe, NgIcon],
  providers: [provideIcons({ lucideChevronRight, lucideTriangleAlert })],
  templateUrl: './collapsible-stat-card.component.html',
  host: { class: 'block min-w-0' },
})
export class CollapsibleStatCardComponent {
  readonly title = input.required<string>();
  /** `null` shows "—". */
  readonly valueCents = input<number | null>(null);
  /** A change (income, expense, cash flow) is coloured by sign, with a "+"; a balance is neither. */
  readonly signed = input(true);
  /** Shows a warning icon, with this text on hover or focus. */
  readonly warning = input<string | null>(null);
  readonly rows = input<StatRow[]>([]);
  /** The figure again at the end; off when the rows don't add up to it. */
  readonly total = input(true);
  readonly stripe = input<StripeColor>('brand');

  protected readonly stripeColor = computed(() => stripeColor(this.stripe()));

  protected colorOf(cents: number | null): string {
    return figureColor(cents, this.signed());
  }
}

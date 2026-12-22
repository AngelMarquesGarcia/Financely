import { Component, TemplateRef, computed, inject, input, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { MoneyPipe } from '../../pipes/money.pipe';
import { fmtMoney, moneyColor } from '../../utils';
import { ModalImports } from '../modal/modal.component';

export interface StatRow {
  label: string;
  /** null renders as "—" (e.g. an envelope without a budget). */
  cents: number | null;
  bold?: boolean;
}

/** Metric card: one figure and what it covers. Clicking opens a modal with the breakdown `rows`. */
@Component({
  selector: 'app-stat-card',
  imports: [HlmCardImports, HlmTooltipImports, ModalImports, MoneyPipe, NgIcon],
  providers: [provideIcons({ lucideTriangleAlert })],
  templateUrl: './stat-card.component.html',
  host: { class: 'block min-w-0' },
})
export class StatCardComponent {
  readonly title = input.required<string>();
  /** What the figure covers, e.g. "Account · Dec 2026". Also the modal's description. */
  readonly subtitle = input.required<string>();
  readonly valueCents = input<number | null>(null);
  /** Small text after the value, e.g. "of 300 €". */
  readonly valueNote = input<string>();
  /** A change (income, expense, cash flow) is coloured by sign, with a "+"; a balance is neither. */
  readonly signed = input(true);
  /** The highlighted look: brand surface and a bigger figure. */
  readonly highlight = input(false);
  /** Shows a warning icon, with this text on hover. */
  readonly warning = input<string | null>(null);
  readonly rows = input<StatRow[]>([]);
  /** What the figures mean, in the modal's footer. */
  readonly footnote = input<string>();
  /** The sum at the end of the breakdown; off when the rows don't add up to the card's figure. */
  readonly total = input(true);

  private readonly dialog = inject(BrnDialogService);
  private readonly breakdown = viewChild.required<TemplateRef<unknown>>('breakdown');

  protected readonly valueText = computed(() => {
    const v = this.valueCents();
    return v == null ? '—' : fmtMoney(v, { sign: this.signed(), decimals: false });
  });
  protected readonly valueColor = computed(() => this.colorOf(this.valueCents()));

  protected open(): void {
    this.dialog.open(this.breakdown());
  }

  /** Negative balances and budgets are still red: the sign and the colour always agree. */
  protected colorOf(cents: number | null): string {
    return cents == null || (!this.signed() && cents > 0) ? 'var(--foreground)' : moneyColor(cents);
  }
}

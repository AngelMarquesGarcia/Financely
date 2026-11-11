import { Component, HostListener, computed, input, signal } from '@angular/core';
import { MoneyPipe } from '../../pipes/money.pipe';
import { fmtMoney, hexAlpha, moneyColor } from '../../utils';

export interface StatRow {
  label: string;
  /** null renders as "—" (e.g. an envelope without a budget). */
  cents: number | null;
  bold?: boolean;
  /** Prefix positives with "+". Default true. */
  sign?: boolean;
}

/** Metric card with a coloured left stripe. Clicking opens a modal with the breakdown `rows`. */
@Component({
  selector: 'app-stat-card',
  imports: [MoneyPipe],
  templateUrl: './stat-card.component.html',
  styleUrl: './stat-card.component.scss',
})
export class StatCardComponent {
  readonly title = input.required<string>();
  readonly sublabel = input<string>();
  /** Hex colour (tints are derived from it). */
  readonly accent = input('#2f6bf6');
  readonly valueCents = input<number | null>(null);
  readonly showSign = input(true);
  /** Render the value in ink instead of green/red. */
  readonly neutral = input(false);
  readonly modalTitle = input<string>();
  readonly rows = input<StatRow[]>([]);
  readonly footnote = input<string>();

  protected readonly open = signal(false);

  protected readonly tint = computed(() => hexAlpha(this.accent(), 0.07));
  protected readonly borderColor = computed(() => hexAlpha(this.accent(), 0.16));
  protected readonly valueText = computed(() => {
    const v = this.valueCents();
    return v == null ? '—' : fmtMoney(v, { sign: this.showSign() });
  });
  protected readonly valueColor = computed(() => {
    const v = this.valueCents();
    return this.neutral() || v == null ? 'var(--ink)' : moneyColor(v);
  });

  protected rowColor(row: StatRow): string {
    return row.bold || row.cents == null ? 'var(--ink)' : moneyColor(row.cents);
  }

  @HostListener('document:keydown.escape')
  protected close(): void {
    this.open.set(false);
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }
}

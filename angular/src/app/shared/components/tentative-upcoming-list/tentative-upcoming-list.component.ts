import { Component, input, output } from '@angular/core';
import { MoneyPipe } from '../../pipes/money.pipe';
import { fmtShortDate, moneyColor } from '../../utils';

/** A generated periodic instance awaiting review. */
export interface TentativeItem {
  movementId: number;
  name: string;
  date: Date;
  signedCents: number;
}

/** A periodic template whose instance for this month hasn't been generated, received or skipped. */
export interface UpcomingItem {
  templateId: number;
  name: string;
  dueDate: Date;
  signedCents: number;
}

const DAY_MS = 86_400_000;

@Component({
  selector: 'app-tentative-upcoming-list',
  imports: [MoneyPipe],
  templateUrl: './tentative-upcoming-list.component.html',
  styleUrl: './tentative-upcoming-list.component.scss',
})
export class TentativeUpcomingListComponent {
  readonly tentatives = input.required<TentativeItem[]>();
  readonly upcoming = input.required<UpcomingItem[]>();
  /** Disables every action while one is in flight. */
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly today = input(new Date());

  /** Movement id. */
  readonly confirmTentative = output<number>();
  /** Movement id — deletes the tentative instance. */
  readonly cancelTentative = output<number>();
  /** Template id — creates this month's instance now, confirmed. */
  readonly receiveUpcoming = output<number>();
  /** Template id — marks this month as not happening. */
  readonly skipUpcoming = output<number>();

  protected readonly moneyColor = moneyColor;
  protected readonly fmtShortDate = fmtShortDate;

  protected dueLabel(due: Date): string {
    const t = this.today();
    const start = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
    const days = Math.round((due.getTime() - start) / DAY_MS);
    const when =
      days === 0 ? 'today' : days === 1 ? 'tomorrow' : days > 1 ? `in ${days} days` : 'overdue';
    return `Due ${fmtShortDate(due)} · ${when}`;
  }
}

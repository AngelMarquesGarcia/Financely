import { NgTemplateOutlet } from '@angular/common';
import { Component, input, model, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideSearch, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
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

/** Periodic movements that need an answer: the generated ones to confirm, and the ones still to come. */
@Component({
  selector: 'app-tentative-upcoming-list',
  imports: [
    HlmButtonImports,
    HlmCardImports,
    HlmCheckboxImports,
    HlmTooltipImports,
    MoneyPipe,
    NgIcon,
    NgTemplateOutlet,
  ],
  providers: [provideIcons({ lucideCheck, lucideSearch, lucideX })],
  templateUrl: './tentative-upcoming-list.component.html',
  host: { class: 'block min-w-0' },
})
export class TentativeUpcomingListComponent {
  readonly tentatives = input.required<TentativeItem[]>();
  readonly upcoming = input.required<UpcomingItem[]>();
  /** Disables every action while one is in flight. */
  readonly busy = input(false);
  /** The actions as icons (a tick and an ×, with tooltips) instead of text, for narrow places. */
  readonly compact = model(false);
  readonly today = input(new Date());

  /** Movement id — opens its detail. */
  readonly viewTentative = output<number>();
  /** Template id — opens the detail of the movement it will create. */
  readonly viewUpcoming = output<number>();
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

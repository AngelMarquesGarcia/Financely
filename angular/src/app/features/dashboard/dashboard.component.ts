import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, forkJoin, map, switchMap } from 'rxjs';
import type {
  AccountT,
  CategoryT,
  EnvelopeT,
  MovementT,
  PeriodSummaryT,
  PeriodicMovementT,
  TagT,
} from '@shared/types';
import { ElectronService } from '../../core/services/electron.service';
import { ErrorTextService } from '../../core/services/error-text.service';
import { BarChartComponent } from '../../shared/components/bar-chart/bar-chart.component';
import { MovementListComponent } from '../../shared/components/movement-list/movement-list.component';
import { PeriodSummaryCardComponent } from '../../shared/components/period-summary-card/period-summary-card.component';
import { PieChartComponent } from '../../shared/components/pie-chart/pie-chart.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import {
  TentativeItem,
  TentativeUpcomingListComponent,
} from '../../shared/components/tentative-upcoming-list/tentative-upcoming-list.component';
import {
  MONTHS,
  MonthRef,
  currentMonth,
  fmtMonthYear,
  isInMonth,
  monthIndex,
  monthsEndingAt,
  shiftMonth,
  signedCents,
} from '../../shared/utils';
import { buildMonthFigures, buildStatCards, byDateDesc, upcomingPeriodics } from './dashboard-data';

interface DashboardData {
  account: AccountT;
  /** The account's envelopes, default first. */
  envelopes: EnvelopeT[];
  categories: CategoryT[];
  summaries: PeriodSummaryT[];
  /** Every movement of the account, all months. */
  movements: MovementT[];
  periodics: PeriodicMovementT[];
  tags: Record<number, TagT[]>;
}

const CHART_MONTHS = 6;

@Component({
  selector: 'app-dashboard',
  imports: [
    StatCardComponent,
    PeriodSummaryCardComponent,
    PieChartComponent,
    TentativeUpcomingListComponent,
    MovementListComponent,
    BarChartComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(ElectronService);
  private readonly errors = inject(ErrorTextService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly available = this.api.available;
  protected readonly today = new Date();
  protected readonly month = signal<MonthRef>(currentMonth(this.today));
  protected readonly data = signal<DashboardData | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly isCurrentMonth = computed(
    () => monthIndex(this.month()) === monthIndex(currentMonth(this.today)),
  );
  protected readonly monthTitle = computed(() =>
    fmtMonthYear(this.month().year, this.month().month),
  );

  /** Everything the template renders for the selected month, or null until data arrives. */
  protected readonly view = computed(() => {
    const d = this.data();
    if (!d) return null;
    const ref = this.month();
    const chartMonths = monthsEndingAt(ref, CHART_MONTHS);
    const first = monthIndex(chartMonths[0]);
    const last = monthIndex(ref);
    const tentatives: TentativeItem[] = d.movements
      .filter((m) => m.isTentative)
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .map((m) => ({ movementId: m.id, name: m.name, date: m.date, signedCents: signedCents(m) }));

    return {
      d,
      monthName: MONTHS[ref.month],
      statCards: buildStatCards(d.account, d.envelopes, d.summaries, ref),
      figures: buildMonthFigures(d.account, d.envelopes, d.summaries, ref),
      monthMovements: d.movements.filter((m) => isInMonth(m.date, ref)).sort(byDateDesc),
      chartMonths,
      chartMovements: d.movements.filter((m) => {
        const i = monthIndex({ year: m.date.getFullYear(), month: m.date.getMonth() });
        return i >= first && i <= last;
      }),
      tentatives,
      upcoming: upcomingPeriodics(d.periodics, d.account.id, ref, this.today),
    };
  });

  ngOnInit(): void {
    if (this.available) this.load();
  }

  protected stepMonth(delta: number): void {
    if (delta > 0 && this.isCurrentMonth()) return;
    this.month.set(shiftMonth(this.month(), delta));
  }

  protected load(): void {
    forkJoin({
      accounts: this.api.getAccounts(),
      envelopes: this.api.getEnvelopes(),
      categories: this.api.getCategories(),
      summaries: this.api.getPeriodSummaries(),
      movements: this.api.getMovements(),
      periodics: this.api.getPeriodicMovements(),
    })
      .pipe(
        switchMap((base) => {
          const account = base.accounts.find((a) => a.isDefault) ?? base.accounts[0];
          const movements = base.movements.filter((m) => m.accountId === account.id);
          const envelopes = base.envelopes
            .filter((e) => e.accountId === account.id)
            .sort(
              (a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name),
            );
          return this.api.getTagsForMovements(movements.map((m) => m.id)).pipe(
            map((tags) => ({
              account,
              envelopes,
              categories: base.categories,
              summaries: base.summaries,
              movements,
              periodics: base.periodics,
              tags,
            })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (d) => {
          this.data.set(d);
          this.loadError.set(null);
        },
        error: (e: unknown) => this.loadError.set(this.errorText(e)),
      });
  }

  protected onConfirm(movementId: number): void {
    this.run(this.api.confirmMovement(movementId));
  }

  protected onCancel(movementId: number): void {
    const name = this.data()?.movements.find((m) => m.id === movementId)?.name ?? 'this movement';
    if (
      !window.confirm(
        `Cancel “${name}”? The tentative movement is deleted and won't be generated again.`,
      )
    )
      return;
    this.run(this.api.deleteMovement(movementId));
  }

  protected onReceive(templateId: number): void {
    this.run(this.api.receivePeriodicEarly(templateId));
  }

  protected onSkip(templateId: number): void {
    const name = this.data()?.periodics.find((p) => p.id === templateId)?.name ?? 'this movement';
    if (
      !window.confirm(`Skip “${name}” for ${this.monthTitle()}? It won't be generated this month.`)
    )
      return;
    this.run(this.api.skipPeriodicThisMonth(templateId));
  }

  private run(action: Observable<unknown>): void {
    this.busy.set(true);
    this.actionError.set(null);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.actionError.set(this.errorText(e));
      },
    });
  }

  private errorText(e: unknown): string {
    return this.errors.resolve(e instanceof Error ? e.message : String(e));
  }
}

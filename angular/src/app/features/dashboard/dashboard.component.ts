import {
  Component,
  DestroyRef,
  OnInit,
  type TemplateRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight } from '@ng-icons/lucide';
import { type BrnDialogRef, BrnDialogService } from '@spartan-ng/brain/dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { Observable, filter, forkJoin, map, switchMap } from 'rxjs';
import type {
  Account,
  Category,
  CompoundMovement,
  Envelope,
  Movement,
  PeriodSummary,
  PeriodicMovement,
  Tag,
} from '@shared/domain';
import { NotificationService } from '../../core/notifications/notification.service';
import { ElectronService } from '../../core/services/electron.service';
import { ErrorTextService } from '../../core/services/error-text.service';
import type { Theme } from '../../core/theme';
import { DonutChartComponent } from '../../shared/components/donut-chart/donut-chart.component';
import { EnvelopeSummaryComponent } from '../../shared/components/envelope-summary/envelope-summary.component';
import { MovementDetailComponent } from '../../shared/components/movement-detail/movement-detail.component';
import { upcomingMovement } from '../../shared/components/movement-detail/upcoming-movement';
import { MovementListComponent } from '../../shared/components/movement-list/movement-list.component';
import { StackedBarChartComponent } from '../../shared/components/stacked-bar-chart/stacked-bar-chart.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import {
  TentativeItem,
  TentativeUpcomingListComponent,
} from '../../shared/components/tentative-upcoming-list/tentative-upcoming-list.component';
import {
  MonthRef,
  currentMonth,
  fmtMonthName,
  fmtMonthYear,
  fmtMonthYearShort,
  isInMonth,
  monthIndex,
  monthsEndingAt,
  shiftMonth,
  signedCents,
} from '../../shared/utils';
import { buildEnvelopeFigures, buildStatCards, upcomingPeriodics } from './dashboard-data';

interface DashboardData {
  account: Account;
  /** The account's envelopes, default first. */
  envelopes: Envelope[];
  categories: Category[];
  summaries: PeriodSummary[];
  /** Every movement of the account, all months. */
  movements: Movement[];
  periodics: PeriodicMovement[];
  /** The account's groups. */
  compounds: CompoundMovement[];
  tags: Record<number, Tag[]>;
}

/** What the detail modal shows: a movement, or what an upcoming periodic movement will create. */
type Opened = { movementId: number } | { templateId: number };

const CHART_MONTHS = 6;

/** Temporary theme selector, until there's a theme setting. It lasts until the page is reloaded. */
const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'cafe', label: 'Café' },
  { value: 'neon', label: 'Neon' },
];

@Component({
  selector: 'app-dashboard',
  imports: [
    HlmButtonImports,
    HlmCardImports,
    HlmSpinnerImports,
    NgIcon,
    StatCardComponent,
    EnvelopeSummaryComponent,
    DonutChartComponent,
    TentativeUpcomingListComponent,
    MovementListComponent,
    MovementDetailComponent,
    StackedBarChartComponent,
  ],
  providers: [provideIcons({ lucideChevronLeft, lucideChevronRight })],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(ElectronService);
  private readonly errors = inject(ErrorTextService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(BrnDialogService);
  private readonly detailTemplate = viewChild.required<TemplateRef<unknown>>('detailModal');
  private detailRef: BrnDialogRef | null = null;

  protected readonly themeOptions = THEME_OPTIONS;
  protected readonly theme = signal(document.documentElement.dataset['theme']);
  protected readonly available = this.api.available;
  protected readonly today = new Date();
  protected readonly month = signal<MonthRef>(currentMonth(this.today));
  protected readonly data = signal<DashboardData | null>(null);
  protected readonly loadError = signal<string | null>(null);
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
      statCards: buildStatCards(d.account, d.envelopes, d.summaries, d.movements, ref),
      monthLabel: fmtMonthYearShort(ref.year, ref.month),
      movementsTitle: `${fmtMonthName(ref.year, ref.month, this.today)}'s movements`,
      envelopeFigures: buildEnvelopeFigures(d.account, d.envelopes, d.summaries, d.movements, ref),
      monthMovements: d.movements.filter((m) => isInMonth(m.date, ref)),
      chartMonths,
      chartMovements: d.movements.filter((m) => {
        const i = monthIndex({ year: m.date.getFullYear(), month: m.date.getMonth() });
        return i >= first && i <= last;
      }),
      tentatives,
      upcoming: upcomingPeriodics(d.periodics, d.account.id, ref, this.today),
    };
  });

  private readonly opened = signal<Opened | null>(null);
  /** The detail's movement, kept in step with the data; null once it's gone (received, deleted). */
  protected readonly detail = computed(() => {
    const v = this.view();
    const o = this.opened();
    if (!v || !o) return null;
    const { d } = v;
    const common = {
      envelopes: d.envelopes,
      categories: d.categories,
      periodics: d.periodics,
      compounds: d.compounds,
    };
    if ('movementId' in o) {
      const movement = d.movements.find((m) => m.id === o.movementId);
      return movement
        ? { ...common, movement, upcoming: false, tags: d.tags[movement.id] ?? [] }
        : null;
    }
    const item = v.upcoming.find((u) => u.templateId === o.templateId);
    const template = d.periodics.find((p) => p.id === o.templateId);
    return item && template
      ? { ...common, movement: upcomingMovement(template, item.dueDate), upcoming: true, tags: [] }
      : null;
  });

  constructor() {
    effect(() => (document.documentElement.dataset['theme'] = this.theme()));
    // What the modal showed no longer exists (an upcoming one was received): close it.
    effect(() => {
      if (!this.detail()) this.detailRef?.close();
    });
  }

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
      compounds: this.api.getCompoundMovements(),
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
              compounds: base.compounds.filter((c) => c.accountId === account.id),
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

  protected openDetail(opened: Opened): void {
    this.opened.set(opened);
    // The focus starts on the modal itself: on its first button, a second Enter would confirm a
    // tentative movement nobody has read.
    const ref = this.dialog.open(this.detailTemplate(), undefined, undefined, {
      autoFocus: 'dialog',
    });
    this.detailRef = ref;
    ref.closed$.subscribe(() => {
      this.detailRef = null;
      this.opened.set(null);
    });
  }

  /** Edit, and the detail's links to its periodic movement and its group. */
  protected notImplemented(): void {
    this.notifications.toast('info', 'Not implemented yet');
  }

  protected onConfirm(movementId: number): void {
    this.run(this.api.confirmMovement(movementId), `“${this.movementName(movementId)}” confirmed`);
  }

  protected onCancel(movementId: number): void {
    const name = this.movementName(movementId);
    this.notifications
      .confirm({
        title: `Cancel “${name}”?`,
        text: "The tentative movement is deleted and won't be generated again.",
        confirmText: 'Delete movement',
        cancelText: 'Keep it',
        destructive: true,
      })
      .pipe(filter(Boolean), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.run(this.api.deleteMovement(movementId), `“${name}” cancelled`));
  }

  protected onReceive(templateId: number): void {
    this.run(
      this.api.receivePeriodicEarly(templateId),
      `“${this.periodicName(templateId)}” received`,
    );
  }

  protected onSkip(templateId: number): void {
    const name = this.periodicName(templateId);
    this.notifications
      .confirm({
        title: `Skip “${name}” this month?`,
        text: `It won't be generated in ${this.monthTitle()}.`,
        confirmText: 'Skip',
      })
      .pipe(filter(Boolean), takeUntilDestroyed(this.destroyRef))
      .subscribe(() =>
        this.run(this.api.skipPeriodicThisMonth(templateId), `“${name}” skipped this month`),
      );
  }

  private movementName(id: number): string {
    return this.data()?.movements.find((m) => m.id === id)?.name ?? 'This movement';
  }

  private periodicName(id: number): string {
    return this.data()?.periodics.find((p) => p.id === id)?.name ?? 'This movement';
  }

  /** `done`: the toast shown once it's saved. */
  private run(action: Observable<unknown>, done: string): void {
    this.busy.set(true);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.toastSuccess(done);
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.notifications.notifyError(e);
      },
    });
  }

  private errorText(e: unknown): string {
    return this.errors.describe(e);
  }
}

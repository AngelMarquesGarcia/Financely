import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { THEMES } from '../../../core/theme';
import {
  type EnvelopeFigures,
  EnvelopeSummaryComponent,
} from '../../../shared/components/envelope-summary/envelope-summary.component';
import {
  StatCardComponent,
  type StatRow,
} from '../../../shared/components/stat-card/stat-card.component';
import {
  type TentativeItem,
  TentativeUpcomingListComponent,
  type UpcomingItem,
} from '../../../shared/components/tentative-upcoming-list/tentative-upcoming-list.component';
import { devTheme } from '../dev-theme';

interface DemoCard {
  title: string;
  subtitle: string;
  valueCents: number | null;
  valueNote?: string;
  signed: boolean;
  highlight?: boolean;
  warning?: string;
  rows: StatRow[];
  total: boolean;
  footnote?: string;
}

const row = (label: string, cents: number, bold = false): StatRow => ({ label, cents, bold });
const WARNING = 'Includes 1 tentative movement, so it may still change.';

/** The dashboard's five cards, with everyday amounts. */
const USUAL: DemoCard[] = [
  {
    title: 'Balance',
    subtitle: 'Account · Dec 2026',
    valueCents: 1_583_400,
    signed: false,
    highlight: true,
    warning: WARNING,
    rows: [
      row('Unassigned', 35_000, true),
      row('Monthly Expenses', 88_400),
      row('Savings', 1_460_000),
    ],
    total: true,
    footnote:
      'Ending balance at the end of the month, carried forward from the last month with activity.',
  },
  {
    title: 'Budget',
    subtitle: 'Unassigned · Dec 2026',
    valueCents: 30_000,
    valueNote: 'of 300 €',
    signed: false,
    rows: [row('Unassigned (default)', 30_000, true), row('Monthly Expenses', -500)],
    total: false,
    footnote:
      'Budget minus this month’s expenses. There is no account-level budget, so the card shows the default envelope; this list shows every envelope with a budget.',
  },
  {
    title: 'Cash flow',
    subtitle: 'Account · Dec 2026',
    valueCents: 215_500,
    signed: true,
    warning: WARNING,
    rows: [row('Unassigned', 0), row('Monthly Expenses', 45_500), row('Savings', 170_000)],
    total: true,
    footnote: 'Income minus expenses per envelope for the month (internal transfers excluded).',
  },
  {
    title: 'Income',
    subtitle: 'Account · Dec 2026',
    valueCents: 220_000,
    signed: true,
    rows: [row('Unassigned', 0), row('Monthly Expenses', 50_000), row('Savings', 170_000)],
    total: true,
    footnote: 'Money in, attributed to each envelope for the month.',
  },
  {
    title: 'Expenses',
    subtitle: 'Account · Dec 2026',
    valueCents: -4_500,
    signed: true,
    warning: WARNING,
    rows: [row('Unassigned', 0), row('Monthly Expenses', -4_500), row('Savings', 0)],
    total: true,
    footnote: 'Money out, attributed to each envelope for the month.',
  },
];

/** What could break them. */
const EXTREMES: DemoCard[] = [
  {
    title: 'Seven figures',
    subtitle: 'Account · Dec 2026',
    valueCents: 123_456_789,
    signed: false,
    highlight: true,
    warning: WARNING,
    rows: [row('Unassigned', 123_456_789, true)],
    total: true,
    footnote: 'A single envelope.',
  },
  {
    title: 'Over budget',
    subtitle: 'An envelope with a very long name · Dec 2026',
    valueCents: -125_000,
    valueNote: 'of 1 250 €',
    signed: false,
    rows: [
      row(
        'An envelope with a very long name that doesn’t fit in its row, not even in a modal',
        -125_000,
      ),
    ],
    total: false,
    footnote: 'A long subtitle and a long envelope name.',
  },
  {
    title: 'Twenty envelopes',
    subtitle: 'Account · Dec 2026',
    valueCents: 11_215_500,
    signed: true,
    warning: WARNING,
    rows: Array.from({ length: 20 }, (_, i) => row(`Envelope ${i + 1}`, 560_775)),
    total: true,
    footnote: 'The list scrolls; the footer stays in place.',
  },
  {
    title: 'No data',
    subtitle: 'Account · Dec 2026',
    valueCents: null,
    signed: true,
    rows: [],
    total: false,
    footnote: 'No figure and no envelopes.',
  },
  {
    title: 'No explanation',
    subtitle: 'Account · Dec 2026',
    valueCents: -11_215_500,
    signed: true,
    warning: WARNING,
    rows: [row('Monthly Expenses', -11_215_500)],
    total: true,
  },
];

const envelope = (
  envelopeId: number,
  name: string,
  cashFlowCents: number,
  balanceCents: number,
  budgetLeftCents: number | null,
  warning: string | null = null,
): EnvelopeFigures => ({
  envelopeId,
  name,
  isDefault: envelopeId === 1,
  cashFlowCents,
  balanceCents,
  budgetLeftCents,
  warning,
});
/** The default one, one that may change, overspent, long, and enough to scroll. */
const ENVELOPES: EnvelopeFigures[] = [
  envelope(1, 'Unassigned', 0, 35_000, 30_000),
  envelope(
    2,
    'Monthly Expenses',
    45_500,
    88_400,
    -500,
    'Includes 2 tentative movements (1 from this month), so these figures may still change.',
  ),
  envelope(3, 'Overdrawn', -12_000, -4_300, null),
  envelope(4, 'An envelope with a very long name that doesn’t fit', 170_000, 123_456_789, null),
  ...Array.from({ length: 6 }, (_, i) => envelope(5 + i, `Envelope ${5 + i}`, 0, 10_000, null)),
];

const TODAY = new Date(2026, 11, 22);
const TENTATIVES: TentativeItem[] = [
  { movementId: 1, name: 'Karate fee', date: new Date(2026, 10, 5), signedCents: -4_500 },
  { movementId: 2, name: 'Monthly salary', date: new Date(2026, 11, 1), signedCents: 220_000 },
];
/** Overdue, today, tomorrow and later. */
const UPCOMING: UpcomingItem[] = [
  { templateId: 1, name: 'Gym', dueDate: new Date(2026, 11, 10), signedCents: -3_500 },
  { templateId: 2, name: 'Streaming subscription', dueDate: TODAY, signedCents: -1_299 },
  { templateId: 3, name: 'Rent', dueDate: new Date(2026, 11, 23), signedCents: -65_000 },
  { templateId: 4, name: 'Bonus', dueDate: new Date(2026, 11, 30), signedCents: 50_000 },
];

/**
 * Dev-only page (route /test/dashboard-cards): the stat cards, the envelope table and the tentative and
 * upcoming list, with made-up data. Works in a plain browser, with no backend; the list's actions do nothing.
 */
@Component({
  selector: 'app-dashboard-cards-test',
  imports: [HlmButton, EnvelopeSummaryComponent, StatCardComponent, TentativeUpcomingListComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1488px] flex-col gap-6 p-6">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Dashboard cards</h1>
        </div>
        <div class="flex items-center gap-2">
          <span class="type-label">Theme</span>
          @for (t of themes; track t) {
            <button
              hlmBtn
              size="sm"
              [variant]="theme() === t ? 'secondary' : 'ghost'"
              (click)="theme.set(t)"
            >
              {{ t }}
            </button>
          }
        </div>
      </header>

      @for (group of groups; track group.title) {
        <section class="flex flex-col gap-3">
          <span class="type-label">{{ group.title }}</span>
          <div class="grid grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))] gap-4">
            @for (c of group.cards; track c.title) {
              <app-stat-card
                [title]="c.title"
                [subtitle]="c.subtitle"
                [valueCents]="c.valueCents"
                [valueNote]="c.valueNote"
                [signed]="c.signed"
                [highlight]="c.highlight ?? false"
                [warning]="c.warning ?? null"
                [rows]="c.rows"
                [footnote]="c.footnote"
                [total]="c.total"
              />
            }
          </div>
        </section>
      }

      <section class="flex flex-col gap-3">
        <span class="type-label">Envelope table</span>
        <app-envelope-summary class="max-w-[560px]" monthLabel="Dec 2026" [envelopes]="envelopes" />
      </section>

      <section class="flex flex-col gap-3">
        <span class="type-label"
          >Tentative and upcoming: icons, text, busy, and nothing to show</span
        >
        <div class="grid grid-cols-3 items-start gap-4">
          <app-tentative-upcoming-list
            [tentatives]="tentatives"
            [upcoming]="upcoming"
            [today]="today"
          />
          <app-tentative-upcoming-list
            [tentatives]="tentatives"
            [upcoming]="upcoming"
            [today]="today"
            [compact]="false"
          />
          <app-tentative-upcoming-list
            [tentatives]="tentatives"
            [upcoming]="upcoming"
            [today]="today"
            [busy]="true"
          />
          <app-tentative-upcoming-list [tentatives]="[]" [upcoming]="[]" [today]="today" />
        </div>
      </section>
    </main>
  `,
})
export class DashboardCardsTestComponent {
  protected readonly themes = THEMES;
  protected readonly theme = devTheme();
  protected readonly groups = [
    { title: 'Stat cards, as in the dashboard', cards: USUAL },
    { title: 'Stat cards, extremes', cards: EXTREMES },
  ];
  protected readonly envelopes = ENVELOPES;
  protected readonly today = TODAY;
  protected readonly tentatives = TENTATIVES;
  protected readonly upcoming = UPCOMING;
}

import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { THEMES } from '../../../core/theme';
import { CollapsibleStatCardComponent } from '../../../shared/components/collapsible-stat-card/collapsible-stat-card.component';
import {
  type EnvelopeFigures,
  EnvelopeSummaryComponent,
} from '../../../shared/components/envelope-summary/envelope-summary.component';
import {
  StatCardComponent,
  type StatRow,
} from '../../../shared/components/stat-card/stat-card.component';
import type { StripeColor } from '../../../shared/components/stat-card/stripe';
import { SelectMenuComponent } from '../../../shared/components/select-menu/select-menu.component';
import { SimpleStatCardComponent } from '../../../shared/components/simple-stat-card/simple-stat-card.component';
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
      'Budget minus this month’s expenses, except the anomalous ones. There is no account-level budget, so the card shows the default envelope; this list shows every envelope with a budget.',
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

/**
 * Dev-only page (route /test/dashboard-cards): the stat cards and the envelope table, with made-up data.
 * Works in a plain browser, with no backend.
 */
@Component({
  selector: 'app-dashboard-cards-test',
  imports: [
    HlmButton,
    EnvelopeSummaryComponent,
    StatCardComponent,
    SelectMenuComponent,
    SimpleStatCardComponent,
    CollapsibleStatCardComponent,
  ],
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
        <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span class="type-label">Simple and collapsible stat cards</span>
          <span class="type-ui">Stripe</span>
          <app-select-menu
            ariaLabel="Stripe colour"
            [options]="stripes"
            [value]="stripe()"
            (valueChange)="stripe.set($event)"
          />
        </div>

        @for (look of looks; track look.title) {
          <span class="type-caption">{{ look.title }}</span>
          <div class="grid grid-cols-5 gap-4">
            @for (c of simple; track c.title) {
              <app-simple-stat-card
                [title]="c.title"
                [valueCents]="c.valueCents"
                [valueNote]="c.valueNote"
                [signed]="c.signed"
                [warning]="c.warning ?? null"
                [highlight]="look.highlight"
                [stripe]="stripe()"
                [stacked]="look.stacked"
              />
            }
          </div>
        }

        <span class="type-caption">Collapsible: click to open</span>
        <div class="grid grid-cols-4 items-start gap-4">
          @for (c of collapsible; track c.title) {
            <app-collapsible-stat-card
              [title]="c.title"
              [valueCents]="c.valueCents"
              [signed]="c.signed"
              [warning]="c.warning ?? null"
              [rows]="c.rows"
              [total]="c.total"
              [stripe]="stripe()"
            />
          }
        </div>
      </section>

      <section class="flex flex-col gap-3">
        <span class="type-label">Envelope table: as it is, and with the totals</span>
        <div class="grid grid-cols-2 gap-4">
          <app-envelope-summary monthLabel="Dec 2026" [envelopes]="envelopes" />
          <app-envelope-summary monthLabel="Dec 2026" [envelopes]="envelopes" [showTotal]="true" />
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
  /** The usual ones, then a big figure, a long name and no data. */
  protected readonly simple = [...USUAL.slice(1), ...EXTREMES.slice(0, 2), EXTREMES[3]];
  protected readonly collapsible = [
    {
      title: 'Total movements',
      subtitle: 'Account · Dec 2026',
      valueCents: 4_250,
      signed: true,
      rows: [row('Income', 5_000), row('Expenses', -750)],
      total: true,
      footnote: 'Income minus expenses.',
    } as DemoCard,
    USUAL[2],
    EXTREMES[1],
    EXTREMES[3],
  ];
  protected readonly looks = [
    { title: 'Simple, on one line', highlight: false, stacked: false },
    { title: 'Simple, on two lines', highlight: false, stacked: true },
    { title: 'Simple, filled, on one line', highlight: true, stacked: false },
    { title: 'Simple, filled, on two lines', highlight: true, stacked: true },
  ];

  protected readonly stripe = signal<StripeColor>('brand');
  protected readonly stripes = [
    { value: 'brand', label: 'Brand' },
    { value: 'info', label: 'Info' },
    { value: 'var(--color-envelope-4)', label: 'Any other colour' },
  ];
  protected readonly envelopes = ENVELOPES;
}

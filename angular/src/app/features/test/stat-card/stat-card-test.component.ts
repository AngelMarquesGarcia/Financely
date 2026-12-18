import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { THEMES } from '../../../core/theme';
import {
  StatCardComponent,
  type StatRow,
} from '../../../shared/components/stat-card/stat-card.component';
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

/**
 * Dev-only page (route /test/stat-card): the stat cards with made-up data. Works in a plain browser, with no backend.
 */
@Component({
  selector: 'app-stat-card-test',
  imports: [HlmButton, StatCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1488px] flex-col gap-6 p-6">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Stat cards</h1>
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
    </main>
  `,
})
export class StatCardTestComponent {
  protected readonly themes = THEMES;
  protected readonly theme = devTheme();
  protected readonly groups = [
    { title: 'As in the dashboard', cards: USUAL },
    { title: 'Extremes', cards: EXTREMES },
  ];
}

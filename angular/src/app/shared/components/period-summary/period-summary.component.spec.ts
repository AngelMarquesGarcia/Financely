import { TestBed } from '@angular/core/testing';
import type { Figures } from '../figures-table/figures';
import { type PeriodFigures, PeriodSummaryComponent } from './period-summary.component';

function add(...amounts: number[]): Figures {
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const average = (list: number[]) => (list.length ? sum(list) / list.length : 0);
  const ins = amounts.filter((a) => a > 0);
  const outs = amounts.filter((a) => a < 0).map((a) => -a);
  return {
    count: amounts.length,
    inCount: ins.length,
    inCents: sum(ins),
    outCents: sum(outs),
    netCents: sum(amounts),
    avgInCents: average(ins),
    avgOutCents: average(outs),
    avgCents: average([...ins, ...outs]),
  };
}

/** Its text, with a space between elements. */
function words(e: Element): string {
  const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  let text = '';
  while (walker.nextNode()) text += ` ${walker.currentNode.textContent}`;
  return text.replace(/\s+/g, ' ').trim();
}

const figures: PeriodFigures = {
  startingBalanceCents: 10_000,
  balanceCents: 5_000,
  movements: add(20_000, -30_000, -10_000),
  movementsWithoutAnomalies: null,
  transfers: add(15_000),
  budgetCents: 30_000,
};

function render(changes: Partial<PeriodFigures> = {}, inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(PeriodSummaryComponent);
  const all = { title: 'January', figures: { ...figures, ...changes }, ...inputs };
  for (const [name, value] of Object.entries(all)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (name: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim().startsWith(name))!;
  return {
    el,
    button,
    text: (e: Element = el) => words(e),
    open(name: string) {
      button(name).click();
      fixture.detectChanges();
      return button(name).nextElementSibling!;
    },
  };
}

describe('PeriodSummaryComponent, as a list', () => {
  it('has cash flow, budget and transfers, each with its result', () => {
    const { text, button } = render();
    expect(['Cash flow', 'Budget', 'Transfers'].map((name) => text(button(name)))).toEqual([
      'Cash flow −200 €',
      'Budget −100 €',
      'Transfers +150 €',
    ]);
  });

  it('moves the result into the list when a line opens, and leaves the others closed', () => {
    const { text, button, open } = render();
    expect(text(open('Cash flow'))).toBe('In 1 +200 € Out 2 −400 € Total 3 −200 €');
    expect(text(button('Cash flow'))).toBe('Cash flow');
    expect(button('Budget').getAttribute('aria-expanded')).toBe('false');
  });

  it('says what each number counts', () => {
    const labels = [...render().open('Cash flow').querySelectorAll('[aria-label]')].map((e) =>
      e.getAttribute('aria-label'),
    );
    expect(labels).toEqual(['1 incoming movement', '2 outgoing movements', '3 total movements']);
  });

  it('has the remaining in green within the budget, in red over it', () => {
    const colors = (budgetCents: number) =>
      [...render({ budgetCents }).open('Budget').querySelectorAll<HTMLElement>('.type-amount')].map(
        (e) => e.style.color,
      );
    const text = 'var(--foreground)';
    expect(colors(30_000)).toEqual([text, text, 'var(--color-negative)']);
    expect(colors(40_000)).toEqual([text, text, 'var(--color-positive)']);
  });
});

describe('PeriodSummaryComponent, in columns', () => {
  const rows = (changes?: Partial<PeriodFigures>) => {
    const { el, text } = render(changes, { view: 'columns' });
    return [...el.querySelectorAll('tr')].map((r) => text(r));
  };

  it('has the three figures of each, and the balances with the change between them', () => {
    expect(rows().slice(0, 4)).toEqual([
      'January Start 100 € Change −50 € End 50 €',
      'Cash flow +200 € −400 € −200 €',
      'Budget 300 € −400 € −100 €',
      'Transfers +150 € 0 € +150 €',
    ]);
  });

  it('has an arrow only if asked', () => {
    const arrows = (arrow: boolean) =>
      render({}, { view: 'columns', arrow }).el.querySelectorAll('ng-icon[name=lucideArrowRight]')
        .length;
    expect(arrows(false)).toBe(0);
    expect(arrows(true)).toBe(4);
  });
});

describe('PeriodSummaryComponent', () => {
  it.each(['list', 'columns'])('says when there are no movements or transfers (%s)', (view) => {
    const text = render({ movements: add(), transfers: add() }, { view }).text();
    expect(text).toContain('No movements');
    expect(text).toContain('No transfers');
    expect(text).not.toContain('Averages');
  });

  it.each(['list', 'columns'])('has only the cash flow for a whole account (%s)', (view) => {
    const text = render({ transfers: null, budgetCents: null }, { view }).text();
    expect(text).toContain('Cash flow');
    expect(text).not.toMatch(/Budget|ransfers/);
  });

  it('leaves the anomalous movements out of the cash flow and the budget, until asked', () => {
    const { el, button, text } = render({ movementsWithoutAnomalies: add(20_000, -10_000) });
    expect(text()).toContain('Exclude 1 anomalous movement');
    expect(text(button('Cash flow'))).toBe('Cash flow +100 €');
    expect(text(button('Budget'))).toBe('Budget 200 €');
    el.querySelector<HTMLElement>('hlm-checkbox button')!.click();
    TestBed.tick();
    expect(text(button('Cash flow'))).toBe('Cash flow −200 €');
    expect(text(button('Budget'))).toBe('Budget −100 €');
  });

  it('never leaves them out of the balances', () => {
    const { text } = render(
      { movementsWithoutAnomalies: add(20_000, -10_000) },
      { view: 'columns' },
    );
    expect(text()).toContain('Start 100 € Change −50 € End 50 €');
  });

  it('counts them, with no checkbox, if it isn’t offered or there are none', () => {
    const { el, button, text } = render(
      { movementsWithoutAnomalies: add(20_000, -10_000) },
      { anomalies: false },
    );
    expect(el.querySelector('hlm-checkbox')).toBeNull();
    expect(text(button('Budget'))).toBe('Budget −100 €');
    expect(render().el.querySelector('hlm-checkbox')).toBeNull();
  });

  it('says there are no others when every movement is anomalous', () => {
    expect(render({ movementsWithoutAnomalies: add() }).text()).toContain('No other movements');
  });
});

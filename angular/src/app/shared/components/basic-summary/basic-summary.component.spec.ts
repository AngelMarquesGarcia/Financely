import { TestBed } from '@angular/core/testing';
import type { Figures } from '../figures-table/figures';
import { BasicSummaryComponent } from './basic-summary.component';

const figures: Figures = {
  count: 3,
  inCount: 1,
  inCents: 1_250,
  outCents: 5_000,
  netCents: -3_750,
  avgInCents: 1_250,
  avgOutCents: 2_500,
  avgCents: 2_083,
};
const none: Figures = {
  count: 0,
  inCount: 0,
  inCents: 0,
  outCents: 0,
  netCents: 0,
  avgInCents: 0,
  avgOutCents: 0,
  avgCents: 0,
};

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(BasicSummaryComponent);
  for (const [name, value] of Object.entries({ figures, ...inputs }))
    fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const text = (e: Element) => e.textContent!.replace(/\s+/g, ' ').trim();
  return {
    fixture,
    el,
    heading: () => text(el.querySelector('h2')!),
    rows: () =>
      [...el.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map(text)),
  };
}

describe('BasicSummaryComponent', () => {
  it('shows in, out and total, and their averages', () => {
    expect(render().rows()).toEqual([
      ['Total', '+12,50 €', '−50,00 €', '−37,50 €'],
      ['Average', '+12,50 €', '−25,00 €', '20,83 €'],
    ]);
  });

  it('has no averages of nothing', () => {
    expect(render({ figures: none }).rows()[1]).toEqual(['Average', '—', '—', '—']);
  });

  it('takes its title from the filters, unless given one', () => {
    const filters = [{ label: 'Envelope', value: 'Groceries' }];
    expect(render({ filters }).heading()).toBe('Summary for Groceries');
    expect(render({ filters, title: 'the trip' }).heading()).toBe('Summary for the trip');
  });

  it('shows the filters on clicking the title, and has nothing to click without them', () => {
    expect(render().el.querySelector('h2 button')).toBeNull();
    const { fixture, el } = render({ filters: [{ label: 'Envelope', value: 'Groceries' }] });
    el.querySelector<HTMLElement>('h2 button')!.click();
    fixture.detectChanges();
    expect(document.querySelector('dl')!.textContent).toContain('Envelope');
  });

  it('changes to the figures without anomalies, if given', () => {
    expect(render().el.querySelector('hlm-checkbox')).toBeNull();
    const { fixture, el, rows } = render({
      withoutAnomalies: { ...figures, count: figures.count - 2, inCents: 999 },
    });
    expect(el.textContent).toContain('Exclude 2 anomalous movements');
    el.querySelector<HTMLElement>('hlm-checkbox button')!.click();
    fixture.detectChanges();
    expect(rows()[0][1]).toBe('+9,99 €');
  });
});

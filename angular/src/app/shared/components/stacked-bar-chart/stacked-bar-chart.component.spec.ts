import type { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import { BAR_LOOK, type BarLook, StackedBarChartComponent } from './stacked-bar-chart.component';

/** What the template and TanStack's legend use. */
interface Internals {
  look: WritableSignal<BarLook>;
  visible: WritableSignal<string[]>;
}

describe('StackedBarChartComponent', () => {
  /** One month with 700 € in one envelope (e1) and 300 € in another (e2). */
  const setup = () => {
    const fixture = TestBed.createComponent(StackedBarChartComponent);
    fixture.componentRef.setInput('movements', [
      movement({ split: [[1, 70_000]], quantityCents: 70_000 }),
      movement({ split: [[2, 30_000]], quantityCents: 30_000 }),
    ]);
    fixture.componentRef.setInput('months', [{ year: 2026, month: 3 }]);
    fixture.componentRef.setInput('envelopes', ENVELOPES);
    fixture.componentRef.setInput('categories', CATEGORIES);
    const draw = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const all = (selector: string) => [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll(selector),
    ];
    return { chart: fixture.componentInstance as unknown as Internals, draw, all };
  };

  it('counts the hidden groups again when the legend is no longer the clickable one', async () => {
    const { chart, draw, all } = setup();
    // Amounts use non-breaking spaces.
    const texts = () => all('svg text').map((t) => t.textContent?.replace(/\s/g, ' '));

    // The axis has steps of 200 €, so 300 € can only be a total.
    chart.look.set({ ...BAR_LOOK, legend: 'interactive' });
    chart.visible.set(['e2']);
    await draw();
    expect(texts()).toContain('300 €');

    chart.look.set({ ...BAR_LOOK, legend: 'ours' });
    await draw();
    expect(texts()).not.toContain('300 €');
  });

  it('stacks the groups shown from the axis when the one below is hidden', async () => {
    const { chart, draw, all } = setup();
    chart.look.set({ ...BAR_LOOK, legend: 'interactive' });
    chart.visible.set(['e2']);
    await draw();

    const [axis] = all('[data-ts-key="x-axis"]');
    const bars = all('path[data-ts-key^="bars"]');
    expect(bars).toHaveLength(1);
    // Its outline goes down to the axis.
    expect(bars[0].getAttribute('d')).toContain(`V${axis.getAttribute('y1')}A`);
  });
});

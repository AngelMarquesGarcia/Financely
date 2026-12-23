import type { Signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import { DONUT_LOOK, type DonutLook, DonutChartComponent } from './donut-chart.component';

/** What the template and TanStack's legend use. */
interface Internals {
  look: WritableSignal<DonutLook>;
  visible: WritableSignal<string[]>;
  total: Signal<number>;
}

describe('DonutChartComponent', () => {
  it('counts the hidden slices again when the legend is no longer the clickable one', () => {
    const fixture = TestBed.createComponent(DonutChartComponent);
    fixture.componentRef.setInput('movements', [
      movement({ split: [[1, 700]], quantityCents: 700 }),
      movement({ split: [[2, 300]], quantityCents: 300 }),
    ]);
    fixture.componentRef.setInput('envelopes', ENVELOPES);
    fixture.componentRef.setInput('categories', CATEGORIES);
    const chart = fixture.componentInstance as unknown as Internals;

    chart.look.set({ ...DONUT_LOOK, legend: 'interactive' });
    expect(chart.total()).toBe(1000);
    chart.visible.set(['e2']);
    expect(chart.total()).toBe(300);

    chart.look.set({ ...DONUT_LOOK, legend: 'ours' });
    expect(chart.total()).toBe(1000);
  });
});

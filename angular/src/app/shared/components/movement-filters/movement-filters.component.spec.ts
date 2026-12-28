import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AccountT, MovementFilter } from '@shared/types';
import { type FiltersLayout, MovementFiltersComponent } from './movement-filters.component';

const account: AccountT = {
  id: 1,
  name: 'Main',
  isDefault: true,
  startingBalance: 0,
  creationDate: new Date(2025, 0, 1),
};

@Component({
  imports: [MovementFiltersComponent],
  template: `
    <app-movement-filters
      [accounts]="accounts"
      [envelopes]="[]"
      [categories]="[]"
      [tags]="[]"
      [filter]="filter"
      [layout]="layout()"
      (applied)="applied.set($event)"
      (cancelled)="cancelled.set(true)"
    />
  `,
})
class Host {
  readonly accounts = [account];
  readonly filter: MovementFilter = {
    accountId: 1,
    text: { query: 'rent', field: 'all', condition: 'contains' },
  };
  readonly layout = signal<FiltersLayout>('horizontal');
  readonly applied = signal<MovementFilter | null>(null);
  readonly cancelled = signal(false);
}

async function setup(layout: FiltersLayout) {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.layout.set(layout);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!;
  const click = async (text: string) => {
    button(text).click();
    await fixture.whenStable();
  };
  const type = async (label: string, text: string) => {
    const input = el.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };
  /** Each section's header, with whether it's open. */
  const headers = () =>
    [...el.querySelectorAll('[hlmCollapsibleTrigger]')].map((b) => [
      b.textContent!.trim().replace(/\s+/g, ' '),
      b.getAttribute('aria-expanded') === 'true',
    ]);
  const toggle = async (i: number) => {
    el.querySelectorAll<HTMLButtonElement>('[hlmCollapsibleTrigger]')[i].click();
    await fixture.whenStable();
  };
  const labels = () =>
    [...el.querySelectorAll('label, legend')].map((l) => l.textContent!.trim()).sort();
  return { host: fixture.componentInstance, button, click, type, labels, headers, toggle };
}

describe('MovementFiltersComponent', () => {
  it('has the same fields in every layout', async () => {
    const horizontal = (await setup('horizontal')).labels();
    expect(horizontal).toHaveLength(11);
    // Only the dates' labels differ: in the column, "Date" is their section's title.
    const scrollable = (await setup('scrollable')).labels();
    expect(scrollable.map((l) => ({ From: 'Date from', To: 'Date to' })[l] ?? l).sort()).toEqual(
      horizontal,
    );
  });

  it('gives nothing on Clear until Apply', async () => {
    const { host, click } = await setup('scrollable');
    await click('Clear filters');
    expect(host.applied()).toBeNull();
    await click('Apply');
    expect(host.applied()).toEqual({ accountId: 1 });
  });

  it('tells whoever opened it to close on Cancel, with nothing applied', async () => {
    const { host, click } = await setup('scrollable');
    await click('Cancel');
    expect(host.cancelled()).toBe(true);
    expect(host.applied()).toBeNull();
  });

  it('starts with the date and what has something set open', async () => {
    const { headers } = await setup('scrollable');
    expect(headers()).toEqual([
      ['Date', true],
      ['Amount and type', false],
      ['Envelopes, categories and tags', false],
      ['Text', true],
    ]);
  });

  it('says what a closed section holds, and what is wrong in it', async () => {
    const { headers, toggle, type } = await setup('scrollable');
    await toggle(3);
    expect(headers()[3]).toEqual(['Text 1 set', false]);
    await toggle(1);
    await type('Amount from', 'abc');
    await toggle(1);
    expect(headers()[1]).toEqual(['Amount and type Check the amount', false]);
  });

  it('cannot be applied with the amounts crossed', async () => {
    const { button, type } = await setup('scrollable');
    await type('Amount from', '20');
    await type('Amount to', '10');
    expect(button('Apply').disabled).toBe(true);
  });
});

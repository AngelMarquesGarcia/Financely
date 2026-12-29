import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CompoundMovementT, MovementT } from '@shared/types';
import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import { ModalPreview } from '../modal/modal-preview.directive';
import { CompoundDetailComponent } from './compound-detail.component';

const GROUP: CompoundMovementT = {
  id: 7,
  accountId: 1,
  name: 'Dinner',
  isCancelable: false,
  ownerMonth: { year: 2026, month: 3 },
  isAnomalous: false,
  notes: null,
};

@Component({
  imports: [CompoundDetailComponent, ModalPreview],
  template: `
    <app-compound-detail
      appModalPreview
      [compound]="compound()"
      [movements]="movements"
      [envelopes]="envelopes"
      [categories]="categories"
      (movementOpened)="opened.push($event)"
      (deleted)="deleted.push($event)"
    />
  `,
})
class Host {
  readonly compound = signal(GROUP);
  readonly movements = [
    movement({ name: 'Dinner', quantityCents: 12_000 }),
    movement({ name: 'Bizum', quantityCents: 5_000, isPositive: true }),
  ];
  readonly envelopes = ENVELOPES;
  readonly categories = CATEGORIES;
  readonly opened: MovementT[] = [];
  readonly deleted: boolean[] = [];
}

describe('CompoundDetailComponent', () => {
  async function setup(over: Partial<CompoundMovementT> = {}) {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    host.compound.set({ ...GROUP, ...over });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, host, el, text: () => el.textContent!.replace(/\s+/g, ' ') };
  }

  it('shows the total, the month and only its envelopes', async () => {
    const { el, text } = await setup();
    expect(text()).toContain('−70,00');
    expect(text()).toContain('April 2026');
    expect([...el.querySelectorAll('app-tag')].map((t) => t.textContent!.trim())).toEqual(['Food']);
  });

  it('says where it counts, also when it is no single month', async () => {
    expect((await setup({ ownerMonth: 'yearly' })).text()).toContain('Yearly');
    expect((await setup({ ownerMonth: null })).text()).toContain('Each month');
  });

  it('says it counts as one unless each movement counts on its own', async () => {
    expect((await setup()).text()).not.toContain('cancel each other out');
    expect((await setup({ isCancelable: true })).text()).toContain('They count as only one');
    const { text } = await setup({ isCancelable: true, ownerMonth: null });
    expect(text()).toContain('Each month');
    expect(text()).toContain('cancel each other out');
    expect(text()).not.toContain('They count as only one');
  });

  it('opens a movement', async () => {
    const { host, el } = await setup();
    [...el.querySelectorAll<HTMLElement>('tbody tr')]
      .find((r) => r.textContent!.includes('Bizum'))!
      .click();
    expect(host.opened).toEqual([host.movements[1]]);
  });

  it('asks before deleting, and keeps its movements unless told otherwise', async () => {
    const { fixture, host, el } = await setup();
    const askAndAnswer = async (tick: boolean) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Delete')!.click();
      await fixture.whenStable();
      if (tick)
        document.querySelector<HTMLElement>('[role="alertdialog"] [role="checkbox"]')!.click();
      await fixture.whenStable();
      [...document.querySelectorAll<HTMLButtonElement>('.nd-btn')]
        .find((b) => b.textContent!.trim() === 'Delete group')!
        .click();
      await fixture.whenStable();
      await new Promise((r) => setTimeout(r));
    };
    await askAndAnswer(false);
    expect(host.deleted).toEqual([false]);
    await askAndAnswer(true);
    expect(host.deleted).toEqual([false, true]);
  });
});

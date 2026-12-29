import { Dialog } from '@angular/cdk/dialog';
import { Component, signal, type TemplateRef, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import type { AccountT, CompoundMovementT, MovementFilter, MovementT } from '@shared/types';
import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import type { MovementEdit } from '../movement-form/form-state';
import type { CompoundEdit } from './compound-form-state';
import { CompoundFormComponent } from './compound-form.component';

const ACCOUNT: AccountT = {
  id: 1,
  name: 'Main',
  isDefault: true,
  startingBalance: 0,
  creationDate: new Date(2026, 0, 1),
};
const GROUP: CompoundMovementT = {
  id: 7,
  accountId: 1,
  name: 'Dinner',
  isCancelable: false,
  ownerMonth: { year: 2026, month: 3 },
  isAnomalous: false,
  notes: null,
};
const one = (name: string, month: number, over: Partial<MovementT> = {}): MovementT =>
  movement({ name, date: new Date(2026, month, 10), ...over });

@Component({
  imports: [CompoundFormComponent],
  template: `
    <ng-template #form>
      <app-compound-form
        [compound]="compound()"
        [movements]="movements()"
        [account]="account"
        [envelopes]="envelopes"
        [categories]="categories"
        [tags]="[]"
        [candidates]="candidates()"
        [today]="today"
        (candidatesRequested)="filters.push($event)"
        (newMovementsKept)="kept.push($event)"
        (saved)="saved.push($event)"
      />
    </ng-template>
  `,
})
class Host {
  readonly form = viewChild.required<TemplateRef<unknown>>('form');
  readonly account = ACCOUNT;
  readonly envelopes = ENVELOPES;
  readonly categories = CATEGORIES;
  readonly today = new Date(2026, 3, 28);
  readonly compound = signal<CompoundMovementT | null>(null);
  readonly movements = signal<MovementT[]>([]);
  readonly candidates = signal<MovementT[]>([]);
  readonly filters: MovementFilter[] = [];
  readonly kept: MovementEdit[][] = [];
  readonly saved: CompoundEdit[] = [];
}

describe('CompoundFormComponent', () => {
  async function setup(change: (host: Host) => void = () => undefined) {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    change(host);
    await fixture.whenStable();
    TestBed.inject(BrnDialogService).open(host.form());
    const settle = async () => {
      for (let i = 0; i < 3; i++) {
        await fixture.whenStable();
        await new Promise((r) => setTimeout(r));
      }
    };
    await settle();
    /** The modal on top. */
    const top = () => [...document.querySelectorAll<HTMLElement>('app-modal')].at(-1);
    const button = (text: string) =>
      [...top()!.querySelectorAll('button')].find((b) =>
        (b.getAttribute('aria-label') ?? b.textContent!).replace(/\s+/g, ' ').trim().includes(text),
      )!;
    const click = async (text: string) => {
      button(text).click();
      await settle();
    };
    const type = async (field: string, text: string) => {
      const input = top()!.querySelector<HTMLInputElement>(`input[id$="-${field}"]`)!;
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    };
    const tick = async (field: string) => {
      top()!.querySelector<HTMLElement>(`[id$="-${field}"]`)!.click();
      await settle();
    };
    const rows = () =>
      [...document.querySelectorAll('app-compound-form tbody tr')].map((r) => r.textContent!);
    const month = () =>
      document.querySelector('app-compound-form app-select-menu')!.textContent!.trim();
    const createMovement = async (name: string) => {
      await click('Add new movement');
      await type('name', name);
      await type('amount', '-5');
      await click('Add to the group');
    };
    const text = () => top()?.textContent?.replace(/\s+/g, ' ') ?? '';
    return { host, settle, top, button, click, type, tick, rows, month, createMovement, text };
  }

  afterEach(async () => {
    TestBed.inject(Dialog).closeAll();
    await new Promise((r) => setTimeout(r));
  });

  it('refuses to save without a name and two movements, and says why', async () => {
    const { host, click, text } = await setup();
    expect(text()).not.toContain('Enter a name');
    await click('Save');
    expect(text()).toContain('Enter a name.');
    expect(text()).toContain('at least two movements.');
    expect(host.saved).toEqual([]);
  });

  it('offers only the movements that can join, and adds the chosen ones', async () => {
    const [a, b] = [one('Starts', 3), one('Fine', 2)];
    const { host, click, type, top, rows, month } = await setup((h) => {
      h.movements.set([a]);
      h.candidates.set([a, b, one('Periodic', 3, { templateId: 1 })]);
    });
    await type('name', 'Trip');
    await click('Add existing');
    expect(host.filters).toEqual([{}]);
    const cards = [...top()!.querySelectorAll<HTMLElement>('app-movement-card')];
    expect(cards).toHaveLength(1);
    cards[0].click();
    await new Promise((r) => setTimeout(r));
    await click('Choose 1');
    expect(rows()).toHaveLength(2);
    expect(month()).toBe('March 2026');
    await click('Save');
    expect(host.saved).toMatchObject([
      {
        fields: { name: 'Trip', ownerMonth: { year: 2026, month: 2 } },
        members: { addIds: [a.id, b.id], newChildren: [], removeIds: [] },
      },
    ]);
  });

  it('creates movements that only exist once the group is saved', async () => {
    const { host, click, createMovement, rows, text } = await setup((h) => {
      h.compound.set(GROUP);
      h.movements.set([one('A', 3), one('B', 3)]);
    });
    await createMovement('Tip');
    expect(rows().find((r) => r.includes('Tip'))).toContain('New');
    expect(text()).toContain('will only be created once the group is saved');
    await click('Save');
    expect(host.saved[0].members).toMatchObject({
      addIds: [],
      removeIds: [],
      newChildren: [{ name: 'Tip', quantityCents: 500, isAnomalous: false, tagIds: [] }],
    });
  });

  it('explains where it counts, and keeps it as it was', async () => {
    const movements = [one('April', 3), one('May', 4)];
    const cases = [
      [{ year: 2026, month: 3 }, 'April 2026', 'All its movements count in this month.'],
      ['yearly', 'Yearly', 'Its movements count in the year as a whole, and in no month.'],
      [null, 'Each month', 'Each movement counts in its own month.'],
    ] as const;
    for (const [ownerMonth, label, line] of cases) {
      const { host, click, month, text, type } = await setup((h) => {
        h.compound.set({ ...GROUP, ownerMonth });
        h.movements.set(movements);
      });
      expect(month()).toBe(label);
      expect(text()).toContain(line);
      await type('name', 'Renamed');
      await click('Save');
      expect(host.saved[0].fields.ownerMonth).toEqual(ownerMonth);
      TestBed.inject(Dialog).closeAll();
      await new Promise((r) => setTimeout(r));
    }
  });

  it('warns when a removal leaves the month without movements', async () => {
    const { host, click, month, text } = await setup((h) => {
      h.compound.set(GROUP);
      h.movements.set([one('April', 3), one('May', 4), one('June', 5)]);
    });
    expect(month()).toBe('April 2026');
    await click('Remove April from');
    expect(month()).toBe('May 2026');
    expect(text()).toContain('None of its movements is in April 2026 any more');
    await click('Save');
    expect(host.saved[0].fields.ownerMonth).toEqual({ year: 2026, month: 4 });
    expect(host.saved[0].members.removeIds).toHaveLength(1);
  });

  it("can't be saved while a cancelable one is in several envelopes", async () => {
    const { button, tick, click, text } = await setup((h) => {
      h.compound.set(GROUP);
      h.movements.set([
        one('A', 3),
        one('B', 3),
        one('Odd', 3, { envelopeIdMap: new Map([[1, 1000]]) }),
      ]);
    });
    await tick('cancelable');
    expect(text()).toContain('Its movements are in several envelopes');
    expect(button('Save').disabled).toBe(true);
    await click('Remove Odd');
    expect(button('Save').disabled).toBe(false);
    expect(text()).toContain('Only movements in “Food”');
  });

  it('fixes the envelope of a new movement in a cancelable group, and marks it anomalous', async () => {
    const { host, click, tick, type, top } = await setup((h) => {
      h.compound.set({ ...GROUP, isCancelable: true, isAnomalous: true });
      h.movements.set([one('A', 3), one('B', 3)]);
    });
    await click('Add new movement');
    const envelope = top()!.querySelector<HTMLInputElement>('[id$="-envelope"]')!;
    expect(envelope.disabled).toBe(true);
    expect(top()!.querySelector('[id$="-anomalous"]')!.getAttribute('aria-checked')).toBe('true');
    await type('name', 'Tip');
    await type('amount', '-5');
    await click('Add to the group');
    await tick('anomalous');
    await click('Save');
    // It was only marked by the group, so it isn't once the group is no longer anomalous.
    const [child] = host.saved[0].members.newChildren;
    expect(child.isAnomalous).toBe(false);
    expect([...child.envelopeIdMap]).toEqual([[2, 500]]);
  });

  describe('leaving with movements created in it', () => {
    const withOne = async () => {
      const all = await setup();
      await all.createMovement('Tip');
      await all.click('Close');
      expect(all.text()).toContain('You created 1 movement as part of this group');
      return all;
    };

    it('goes back to the group', async () => {
      const { click, rows, host } = await withOne();
      await click('Back to the group');
      expect(rows()[0]).toContain('Tip');
      expect(host.kept).toEqual([]);
    });

    it('loses them', async () => {
      const { click, top, host } = await withOne();
      await click('Cancel and lose it');
      expect(top()).toBeUndefined();
      expect(host.kept).toEqual([]);
    });

    it('gives them to be saved on their own, and stays open until they are', async () => {
      const { click, rows, host } = await withOne();
      await click('Save it on its own');
      expect(host.kept.map((l) => l.map((e) => e.movement.name))).toEqual([['Tip']]);
      expect(rows()).toHaveLength(1);
    });
  });
});

import { Dialog } from '@angular/cdk/dialog';
import { Component, signal, type TemplateRef, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import type { CompoundMovementT, MovementT } from '@shared/types';
import { movement } from '../../../../testing/fixtures';
import { type CompoundOption, canTake, effectsOn, searchCompounds } from './compound-options';
import { CompoundPickerComponent } from './compound-picker.component';

const at = (month: number, over: Partial<MovementT> = {}) =>
  movement({ date: new Date(2026, month, 10), ...over });
const inMain = { envelopeIdMap: new Map([[1, 1000]]) };
let nextId = 1;
const option = (
  name: string,
  over: Partial<CompoundMovementT> = {},
  movements: MovementT[] = [at(3), at(2)],
): CompoundOption => ({
  compound: {
    id: nextId++,
    accountId: 1,
    name,
    isCancelable: false,
    ownerMonth: null,
    isAnomalous: false,
    notes: null,
    ...over,
  },
  movements,
});

describe('the groups a movement can join', () => {
  it('asks for the same account, and the same envelope if it is cancelable', () => {
    expect(canTake(option('A'), at(3, inMain))).toBe(true);
    expect(canTake(option('A', { accountId: 2 }), at(3))).toBe(false);
    expect(canTake(option('A', { isCancelable: true }), at(3))).toBe(true);
    expect(canTake(option('A', { isCancelable: true }), at(3, inMain))).toBe(false);
  });

  it('finds by name without case or accents, the latest first', () => {
    const [old, recent] = [option('Café one', {}, [at(1)]), option('My CAFE', {}, [at(4)])];
    const names = searchCompounds([old, option('Other'), recent], ' café ').map(
      (o) => o.compound.name,
    );
    expect(names).toEqual(['My CAFE', 'Café one']);
  });

  it('says what changes for the movement', () => {
    const april = { year: 2026, month: 3 };
    expect(effectsOn(at(3), option('A', { ownerMonth: april }))).toEqual([]);
    expect(effectsOn(at(4), option('A', { ownerMonth: null }))).toEqual([]);
    expect(effectsOn(at(4), option('A', { ownerMonth: 'yearly' }))).toEqual([
      'It will count in the year as a whole, and in no month, like the rest of the group.',
    ]);
    expect(effectsOn(at(4), option('A', { ownerMonth: april, isAnomalous: true }))).toEqual([
      'It will count in April 2026, like the rest of the group.',
      'It will be marked as anomalous, like the rest of the group.',
    ]);
  });
});

@Component({
  imports: [CompoundPickerComponent],
  template: `
    <ng-template #picker>
      <app-compound-picker
        [movement]="movement"
        [options]="options()"
        (picked)="picked.push($event.name)"
      />
    </ng-template>
  `,
})
class Host {
  readonly picker = viewChild.required<TemplateRef<unknown>>('picker');
  readonly movement = at(3, { name: 'Taxi', ...inMain });
  readonly options = signal([
    option('Trip', {}, [at(3, { name: 'Hotel' })]),
    option('Dinner', { isCancelable: true }),
  ]);
  readonly picked: string[] = [];
}

describe('CompoundPickerComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    await fixture.whenStable();
    TestBed.inject(BrnDialogService).open(host.picker());
    const settle = async () => {
      for (let i = 0; i < 3; i++) {
        await fixture.whenStable();
        await new Promise((r) => setTimeout(r));
      }
    };
    await settle();
    const top = () => [...document.querySelectorAll<HTMLElement>('app-modal')].at(-1)!;
    const cards = () => [...document.querySelectorAll<HTMLElement>('app-compound-card')];
    const button = (text: string) =>
      [...top().querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!;
    return { host, settle, top, cards, button };
  }

  afterEach(async () => {
    TestBed.inject(Dialog).closeAll();
    await new Promise((r) => setTimeout(r));
  });

  it('lists the ones that can take it and says how many are left out', async () => {
    const { cards, top } = await setup();
    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain('Each month · 1 movement');
    expect(top().textContent).toContain('1 group isn’t');
  });

  it('shows the movements of the selected one, and gives it with the button', async () => {
    const { host, cards, top, button, settle } = await setup();
    expect(button('Add to this group').disabled).toBe(true);
    cards()[0].click();
    await settle();
    expect(top().querySelector('app-compound-preview')!.textContent).toContain('Hotel');
    expect(host.picked).toEqual([]);
    button('Add to this group').click();
    expect(host.picked).toEqual(['Trip']);
  });
});

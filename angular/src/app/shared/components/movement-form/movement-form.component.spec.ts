import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CompoundMovementT, MovementT } from '@shared/types';
import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import { ModalPreview } from '../modal/modal-preview.directive';
import type { MovementEdit } from './form-state';
import { MovementFormComponent } from './movement-form.component';

const GROUP: CompoundMovementT = {
  id: 7,
  accountId: 1,
  name: 'Dinner',
  isCancelable: false,
  ownerMonth: null,
  isAnomalous: false,
  notes: null,
};

@Component({
  imports: [ModalPreview, MovementFormComponent],
  template: `
    <app-movement-form
      appModalPreview
      [envelopes]="envelopes"
      [categories]="categories"
      [tags]="[]"
      [movement]="movement"
      [compounds]="compounds"
      [upcoming]="upcoming"
      [fromDetail]="fromDetail"
      (cancelled)="cancelled()"
      (saved)="saved.push($event)"
    />
  `,
})
class Host {
  readonly envelopes = ENVELOPES;
  readonly categories = CATEGORIES;
  movement: MovementT | null = null;
  compounds: CompoundMovementT[] = [];
  upcoming = false;
  fromDetail = false;
  readonly cancelled = vi.fn();
  readonly saved: MovementEdit[] = [];
}

async function setup(
  inputs: Partial<Pick<Host, 'movement' | 'compounds' | 'upcoming' | 'fromDetail'>> = {},
) {
  const fixture = TestBed.createComponent(Host);
  const { saved, cancelled } = Object.assign(fixture.componentInstance, inputs);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const field = (name: string) => el.querySelector<HTMLInputElement>(`input[id$="-${name}"]`)!;
  const type = async (input: HTMLInputElement, text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!;
  const click = async (text: string) => {
    button(text).click();
    await fixture.whenStable();
  };
  /** Answers the confirmation, which is outside the form. */
  const answer = async (text: string) => {
    [...document.querySelectorAll<HTMLButtonElement>('.nd-btn')]
      .find((b) => b.textContent!.trim() === text)!
      .click();
    await fixture.whenStable();
  };
  return { el, saved, cancelled, field, type, button, click, answer };
}

const split = (): MovementT =>
  movement({
    quantityCents: 1000,
    split: [
      [1, 600],
      [2, 400],
    ],
  });

describe('MovementFormComponent', () => {
  it('says what is missing instead of saving, and saves once it is there', async () => {
    const { el, saved, field, type, click } = await setup();
    await click('Save');
    expect(saved).toHaveLength(0);
    expect(el.querySelectorAll('[role="alert"]')).toHaveLength(2);

    await type(field('name'), 'Rent');
    await type(field('amount'), '-10');
    await click('Save');
    expect(saved[0].movement).toMatchObject({
      name: 'Rent',
      quantityCents: 1000,
      isPositive: false,
    });
  });

  it('keeps the sign and the type in step', async () => {
    const { field, type, button, click } = await setup();
    await type(field('amount'), '50');
    expect(button('Income').dataset['state']).toBe('on');
    await click('Expense');
    expect(field('amount').value).toBe('-50');
  });

  it('cannot save a split that does not add up', async () => {
    const { el, type, button } = await setup({ movement: split() });
    expect(button('Save').disabled).toBe(false);
    await type(el.querySelector<HTMLInputElement>('[aria-label="Amount 1"]')!, '5');
    expect(button('Save').disabled).toBe(true);
    expect(el.querySelector('[role="status"]')!.textContent).toContain('Missing');
  });

  it('in the place of the detail, Cancel goes back to it', async () => {
    const { cancelled, click } = await setup({ movement: split(), fromDetail: true });
    await click('Cancel');
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it('locks what a group does not allow', async () => {
    const child = movement({ parentId: 7, isAnomalous: true });
    const { el, field } = await setup({
      movement: child,
      compounds: [{ ...GROUP, isAnomalous: true, isCancelable: true }],
    });
    expect(field('envelope').disabled).toBe(true);
    const anomalous = el.querySelector<HTMLButtonElement>('[role="checkbox"]')!;
    expect([anomalous.getAttribute('aria-checked'), anomalous.disabled]).toEqual(['true', true]);
  });

  it('only lets the date, the amount and the envelopes of an upcoming one change', async () => {
    const { el, saved, field, type, click, answer } = await setup({
      movement: movement({}),
      upcoming: true,
    });
    const ids = [...el.querySelectorAll('input, textarea')].map((i) => i.id.split('-').pop());
    expect(ids).toEqual(['amount', 'date', 'envelope']);
    // Its type is its periodic movement's, whatever the sign.
    await type(field('amount'), '30');
    await click('Received with changes');
    expect(document.body.textContent).toContain('Date:');
    await answer('Cancel');
    expect(saved).toHaveLength(0);
    await click('Received with changes');
    await answer('Create movement');
    expect(saved[0].movement).toMatchObject({ quantityCents: 3000, isPositive: false });
  });
});

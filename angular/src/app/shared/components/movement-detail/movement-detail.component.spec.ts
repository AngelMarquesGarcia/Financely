import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CompoundMovementT, MovementT, TagT } from '@shared/types';
import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import { ModalPreview } from '../modal/modal-preview.directive';
import { MovementDetailComponent } from './movement-detail.component';

@Component({
  imports: [ModalPreview, MovementDetailComponent],
  template: `
    <app-movement-detail
      appModalPreview
      [movement]="movement()"
      [envelopes]="envelopes"
      [categories]="categories"
      [compounds]="compounds()"
      [tags]="tags()"
      [upcoming]="upcoming()"
      (groupCreationRequested)="asked.push('create')"
      (groupJoinRequested)="asked.push('join')"
    />
  `,
})
class HostComponent {
  readonly movement = input.required<MovementT>();
  readonly compounds = input<CompoundMovementT[]>([]);
  readonly tags = input<TagT[]>([]);
  readonly upcoming = input(false);
  readonly asked: string[] = [];
  readonly envelopes = ENVELOPES;
  readonly categories = CATEGORIES;
}

const group = (isAnomalous: boolean): CompoundMovementT => ({
  id: 7,
  accountId: 1,
  name: 'Trip',
  isCancelable: false,
  ownerMonth: null,
  isAnomalous,
  notes: null,
});

describe('MovementDetailComponent', () => {
  const setup = (
    m: MovementT,
    compounds: CompoundMovementT[] = [],
    tags: TagT[] = [],
    upcoming = false,
  ) => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentRef.setInput('movement', m);
    fixture.componentRef.setInput('compounds', compounds);
    fixture.componentRef.setInput('tags', tags);
    fixture.componentRef.setInput('upcoming', upcoming);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent.includes(text));
    const { asked } = fixture.componentInstance;
    return { el, button, asked, refresh: () => fixture.detectChanges() };
  };

  it('asks to confirm a tentative movement in a banner, and to receive an upcoming one', () => {
    const tentative = setup(movement({ isTentative: true }));
    expect(tentative.button('Confirm tentative movement')).toBeTruthy();
    expect(tentative.button('Received')).toBeUndefined();
    expect(setup(movement({})).button('Confirm tentative movement')).toBeUndefined();
    const upcoming = setup(movement({}), [], [], true);
    expect(upcoming.el.textContent).toContain('hasn’t happened yet'.replace('’', "'"));
    expect(upcoming.button('Received')).toBeTruthy();
  });

  it('mentions the anomaly only for an anomalous movement, and its group if it is too', () => {
    expect(setup(movement({})).el.textContent).not.toContain('anomalous');
    expect(setup(movement({ isAnomalous: true })).el.textContent).toContain('anomalous');
    expect(
      setup(movement({ parentId: 7, isAnomalous: true }), [group(true)]).el.textContent,
    ).toContain('So is its whole group');
  });

  it('offers to create a group or join one', () => {
    const { button, asked } = setup(movement({}), [group(false)]);
    button('Create group')!.click();
    button('Add to existing group')!.click();
    expect(asked).toEqual(['create', 'join']);
    expect(setup(movement({})).button('Add to existing group')).toBeUndefined();
  });

  it("doesn't offer a group to one that can't be in one, or already is", () => {
    const split = new Map([
      [1, 500],
      [2, 500],
    ]);
    const offers = (over: Partial<MovementT>, upcoming = false) =>
      !!setup(movement(over), [group(false)], [], upcoming).button('Create group');
    expect(offers({ envelopeIdMap: split })).toBe(false);
    expect(offers({ templateId: 1 })).toBe(false);
    expect(offers({ isTentative: true })).toBe(false);
    expect(offers({ parentId: 7 })).toBe(false);
    expect(offers({}, true)).toBe(false);
  });

  it('lists the envelopes only when there are several', () => {
    const split: [number, number][] = [
      [1, 600],
      [2, 400],
    ];
    expect(setup(movement({ split })).el.querySelectorAll('li')).toHaveLength(2);
    expect(setup(movement({})).el.querySelectorAll('li')).toHaveLength(0);
  });

  it('shows the group only when the movement has one', () => {
    expect(setup(movement({}), [group(false)]).button('Trip')).toBeUndefined();
    expect(setup(movement({ parentId: 7 }), [group(false)]).button('Trip')).toBeTruthy();
  });

  it('shows the tags only when there are some', () => {
    const work: TagT = { id: 1, type: 'user', name: 'Work', color: '#6b4fd8' };
    expect(setup(movement({}), [], [work]).el.querySelector('app-tag')?.textContent).toContain(
      'Work',
    );
    expect(setup(movement({})).el.textContent).not.toContain('Tags');
  });

  it('keeps the notes collapsed until asked, and hides the section without any', () => {
    const { button, refresh } = setup(movement({ additionalNotes: 'Paid in cash' }));
    expect(button('Notes')?.getAttribute('aria-expanded')).toBe('false');
    button('Notes')?.click();
    refresh();
    expect(button('Notes')?.getAttribute('aria-expanded')).toBe('true');
    expect(setup(movement({})).button('Notes')).toBeUndefined();
  });
});

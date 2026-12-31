import { TestBed } from '@angular/core/testing';
import type { MovementT } from '@shared/types';
import { ENVELOPES, movement } from '../../../../testing/fixtures';
import { MovementCardComponent } from './movement-card.component';

describe('MovementCardComponent', () => {
  const setup = (m: MovementT, inputs: Record<string, unknown> = {}) => {
    const fixture = TestBed.createComponent(MovementCardComponent);
    fixture.componentRef.setInput('movement', m);
    fixture.componentRef.setInput('envelopes', ENVELOPES);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    const opened: MovementT[] = [];
    fixture.componentInstance.movementOpened.subscribe((x) => opened.push(x));
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, opened };
  };
  const split = () =>
    movement({
      quantityCents: 1000,
      split: [
        [1, 600],
        [2, 400],
      ],
    });

  it('opens its movement on a click, Enter and Space', () => {
    const m = movement({});
    const { el, opened } = setup(m);
    el.click();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    el.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
    expect(opened).toEqual([m, m, m]);
  });

  it('with selected, a click selects it instead of opening it', () => {
    const m = movement({});
    const { el, opened } = setup(m, { selected: false });
    el.click();
    expect(opened).toEqual([]);
    expect(el.getAttribute('aria-pressed')).toBe('false');
    expect(el.hasAttribute('aria-haspopup')).toBe(false);
  });

  it('shows the envelope and the date, unless details is off', () => {
    expect(setup(movement({})).el.textContent).toContain('Food');
    expect(setup(movement({}), { details: false }).el.textContent).not.toContain('Food');
  });

  it('says how many envelopes a split movement has', () => {
    expect(setup(split()).el.textContent).toContain('2 envelopes');
  });

  it('shows only the part in the envelopes asked for', () => {
    const text = setup(split(), { onlyEnvelopes: [2] }).el.textContent;
    expect(text).toContain('Food');
    expect(text).toContain('4,00');
    expect(text).not.toContain('10,00');
  });
});

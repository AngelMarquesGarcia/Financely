import { TestBed } from '@angular/core/testing';
import { SimpleStatCardComponent } from './simple-stat-card.component';

function render(inputs: Record<string, unknown>): HTMLElement {
  const fixture = TestBed.createComponent(SimpleStatCardComponent);
  for (const [name, value] of Object.entries({ title: 'Income', ...inputs }))
    fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}
const stripe = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-stripe]');
const figure = (el: HTMLElement) => el.querySelector<HTMLElement>('.type-total')!;

describe('SimpleStatCardComponent', () => {
  it('shows the figure without decimals, and "—" without one', () => {
    expect(figure(render({ valueCents: 5_050 })).textContent).toMatch(/^\+51\s€$/);
    expect(figure(render({})).textContent).toBe('—');
  });

  it('colours a level only when it is negative', () => {
    expect(figure(render({ valueCents: 100 })).style.color).toBe('var(--color-positive)');
    expect(figure(render({ valueCents: 100, signed: false })).style.color).toBe(
      'var(--foreground)',
    );
    expect(figure(render({ valueCents: -100, signed: false })).style.color).toBe(
      'var(--color-negative)',
    );
  });

  it('takes the stripe colour from the caller', () => {
    expect(stripe(render({}))!.style.background).toBe('var(--brand)');
    expect(stripe(render({ stripe: 'info' }))!.style.background).toBe('var(--color-info)');
    expect(stripe(render({ stripe: 'var(--color-envelope-4)' }))!.style.background).toBe(
      'var(--color-envelope-4)',
    );
  });

  it('has neither stripe nor sign colour when highlighted', () => {
    const el = render({ valueCents: -100, highlight: true });
    expect(stripe(el)).toBeNull();
    expect(figure(el).style.color).toBe('');
  });

  it('can only be focused to read its warning', () => {
    expect(render({}).querySelector('[tabindex]')).toBeNull();
    expect(render({ warning: 'May change' }).querySelector('[tabindex="0"]')).not.toBeNull();
  });
});

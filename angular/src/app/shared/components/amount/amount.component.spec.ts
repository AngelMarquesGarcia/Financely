import { TestBed } from '@angular/core/testing';
import { type AmountCell, AmountComponent } from './amount.component';

function render(amount: AmountCell, decimals = true): HTMLElement {
  const fixture = TestBed.createComponent(AmountComponent);
  fixture.componentRef.setInput('amount', amount);
  fixture.componentRef.setInput('decimals', decimals);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('span')!;
}

describe('AmountComponent', () => {
  it('shows it with or without decimals, and "—" for none', () => {
    expect(render({ cents: 1_250 }).textContent).toMatch(/^12,50\s€$/);
    expect(render({ cents: 1_250 }, false).textContent).toMatch(/^13\s€$/);
    expect(render({ cents: null }).textContent).toBe('—');
  });

  it('colours a change by its sign, a level only when negative, or as told', () => {
    expect(render({ cents: 100, signed: true }).style.color).toBe('var(--color-positive)');
    expect(render({ cents: 100 }).style.color).toBe('var(--foreground)');
    expect(render({ cents: -100 }).style.color).toBe('var(--color-negative)');
    expect(render({ cents: 100, color: 'var(--color-negative)' }).style.color).toBe(
      'var(--color-negative)',
    );
  });
});

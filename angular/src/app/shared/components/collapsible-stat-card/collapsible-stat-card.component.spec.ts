import { TestBed } from '@angular/core/testing';
import { CollapsibleStatCardComponent } from './collapsible-stat-card.component';

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(CollapsibleStatCardComponent);
  const all = {
    title: 'Total movements',
    valueCents: 4_250,
    rows: [
      { label: 'Income', cents: 5_000 },
      { label: 'Expenses', cents: -750 },
    ],
    ...inputs,
  };
  for (const [name, value] of Object.entries(all)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const content = el.querySelector<HTMLElement>('[data-slot="collapsible-content"]')!;
  return { fixture, el, content, button: el.querySelector('button')! };
}

describe('CollapsibleStatCardComponent', () => {
  it('starts closed, and a click opens and closes it', () => {
    const { fixture, content, button } = render();
    expect(content.dataset['state']).toBe('closed');
    button.click();
    fixture.detectChanges();
    expect(content.dataset['state']).toBe('open');
    button.click();
    fixture.detectChanges();
    expect(content.dataset['state']).toBe('closed');
  });

  it('shows the rows and the total, with decimals', () => {
    const text = render().content.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Income+50,00 €');
    expect(text).toContain('Expenses−7,50 €');
    expect(text).toContain('Total+42,50 €');
  });

  it('leaves the total out when the rows do not add up to it', () => {
    expect(render({ total: false }).content.textContent).not.toContain('Total');
  });

  it('says so when there is nothing to break down', () => {
    expect(render({ rows: [], total: false }).content.textContent).toContain(
      'Nothing to break down.',
    );
  });
});

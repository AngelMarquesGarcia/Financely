import { TestBed } from '@angular/core/testing';
import { EnvelopeSummaryComponent } from './envelope-summary.component';

const envelope = (envelopeId: number, cashFlowCents: number, balanceCents: number) => ({
  envelopeId,
  name: `Envelope ${envelopeId}`,
  isDefault: false,
  cashFlowCents,
  balanceCents,
  budgetLeftCents: 1_000,
  warning: null,
});

function footer(showTotal: boolean) {
  const fixture = TestBed.createComponent(EnvelopeSummaryComponent);
  fixture.componentRef.setInput('monthLabel', 'Dec 2026');
  fixture.componentRef.setInput('envelopes', [
    envelope(1, 5_000, 10_000),
    envelope(2, -2_000, -3_000),
  ]);
  fixture.componentRef.setInput('showTotal', showTotal);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('tfoot');
}

describe('EnvelopeSummaryComponent', () => {
  it('adds up the cash flow and the balance, but not the budgets', () => {
    const cells = [...footer(true)!.querySelectorAll('td')].map((c) =>
      c.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(cells).toEqual(['Total', '+30 €', '70 €', '—']);
  });

  it('has no total unless asked', () => {
    expect(footer(false)).toBeNull();
  });
});

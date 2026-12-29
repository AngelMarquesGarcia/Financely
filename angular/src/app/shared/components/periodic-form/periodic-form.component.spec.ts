import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { PeriodicMovementT, YearMonth } from '@shared/types';
import { CATEGORIES, ENVELOPES } from '../../../../testing/fixtures';
import { ModalPreview } from '../modal/modal-preview.directive';
import { MonthSelectComponent } from '../month-select/month-select.component';
import { By } from '@angular/platform-browser';
import type { PeriodicEdit } from './periodic-form-state';
import { PeriodicFormComponent } from './periodic-form.component';

const PERIODIC: PeriodicMovementT = {
  id: 1,
  accountId: 1,
  name: 'Gas',
  concept: null,
  quantityCents: 1000,
  isPositive: false,
  dayOfMonth: 10,
  categoryId: 1,
  envelopeIdMap: new Map([[2, 1000]]),
  additionalNotes: null,
  active: true,
  startMonth: { year: 2026, month: 1 },
  lastCreatedMonth: null,
};

@Component({
  imports: [ModalPreview, PeriodicFormComponent],
  template: `
    <app-periodic-form
      appModalPreview
      [periodic]="periodic"
      [envelopes]="envelopes"
      [categories]="categories"
      [tags]="[]"
      [today]="today"
      [fromDetail]="fromDetail"
      (cancelled)="cancelled()"
      (saved)="saved.push($event)"
    />
  `,
})
class Host {
  readonly envelopes = ENVELOPES;
  readonly categories = CATEGORIES;
  readonly today = new Date(2026, 3, 28);
  periodic: PeriodicMovementT | null = null;
  fromDetail = false;
  readonly cancelled = vi.fn();
  readonly saved: PeriodicEdit[] = [];
}

async function setup(inputs: Partial<Pick<Host, 'periodic' | 'fromDetail'>> = {}) {
  const fixture = TestBed.createComponent(Host);
  const { saved, cancelled } = Object.assign(fixture.componentInstance, inputs);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const type = async (name: string, text: string) => {
    const input = el.querySelector<HTMLInputElement>(`input[id$="-${name}"]`)!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };
  const click = async (text: string) => {
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!.click();
    await fixture.whenStable();
  };
  const months = () => fixture.debugElement.query(By.directive(MonthSelectComponent));
  const pickStart = async (month: YearMonth) => {
    (months().componentInstance as MonthSelectComponent).valueChange.emit(month);
    await fixture.whenStable();
  };
  return { el, saved, cancelled, type, click, months, pickStart };
}

describe('PeriodicFormComponent', () => {
  it('says what is missing, and saves once it is there', async () => {
    const { el, saved, type, click } = await setup();
    await type('day', '');
    await click('Save');
    expect(saved).toHaveLength(0);
    expect(el.querySelectorAll('[role="alert"]')).toHaveLength(3);
    await type('name', 'Rent');
    await type('amount', '-10');
    await type('day', '5');
    await click('Save');
    expect(saved[0]).toMatchObject({
      periodic: { name: 'Rent', quantityCents: 1000, dayOfMonth: 5 },
      startMonth: { year: 2026, month: 3 },
    });
  });

  it('says how many movements a past start creates', async () => {
    const { el, type, pickStart } = await setup();
    const notice = () => el.querySelector('[role="status"]')!.textContent;
    expect(notice()).not.toContain('Saving also creates');
    await pickStart({ year: 2026, month: 1 });
    expect(notice()).toContain('3 movements');
    await type('day', '29');
    expect(notice()).toContain('2 movements');
    await pickStart({ year: 2026, month: 2 });
    expect(notice()).toContain('1 movement,');
  });

  it('when editing, shows the start month without letting it change, and creates nothing', async () => {
    const { el, saved, months, type, click } = await setup({ periodic: PERIODIC });
    expect(months()).toBeNull();
    expect(el.textContent).toContain('February 2026');
    expect(el.textContent).not.toContain('Saving also creates');
    await type('amount', '-20');
    await click('Save');
    expect(saved[0]).toMatchObject({
      periodic: { quantityCents: 2000 },
      startMonth: PERIODIC.startMonth,
    });
  });

  it('in the place of the detail, Cancel goes back to it', async () => {
    const { cancelled, click } = await setup({ periodic: PERIODIC, fromDetail: true });
    await click('Cancel');
    expect(cancelled).toHaveBeenCalledOnce();
  });
});

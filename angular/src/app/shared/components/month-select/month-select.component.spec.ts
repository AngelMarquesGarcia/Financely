import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MonthRef } from '../../utils';
import { MonthSelectComponent } from './month-select.component';

@Component({
  imports: [MonthSelectComponent],
  template: `
    <app-month-select
      clearText="Any month"
      placeholder="Any month"
      [arrows]="true"
      [value]="value()"
      [max]="{ year: 2026, month: 11 }"
      (valueChange)="value.set($event)"
    />
  `,
})
class Host {
  readonly value = signal<MonthRef | null>({ year: 2026, month: 10 });
}

async function setup() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const field = () => el.querySelector<HTMLButtonElement>('hlm-date-picker-trigger button')!;
  const click = async (button: HTMLButtonElement) => {
    button.click();
    await fixture.whenStable();
  };
  const arrow = (name: string) => el.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!;
  /** A button of the open popover, by its text. */
  const inPopover = (text: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('hlm-popover-content button')].find(
      (b) => b.textContent!.trim() === text,
    )!;
  return { host: fixture.componentInstance, field, click, arrow, inPopover };
}

describe('MonthSelectComponent', () => {
  it('shows the month and the year', async () => {
    const { field } = await setup();
    expect(field().textContent!.trim()).toBe('November 2026');
  });

  it('steps with the arrows, up to the last month allowed', async () => {
    const { host, click, arrow } = await setup();
    await click(arrow('Next month'));
    expect(host.value()).toEqual({ year: 2026, month: 11 });
    expect(arrow('Next month').disabled).toBe(true);
    await click(arrow('Previous month'));
    expect(host.value()).toEqual({ year: 2026, month: 10 });
  });

  it('opens on the months and picks one', async () => {
    const { host, field, click, inPopover } = await setup();
    await click(field());
    await click(inPopover('Mar'));
    expect(host.value()).toEqual({ year: 2026, month: 2 });
  });

  it('opens with the focus on the chosen month, so Enter does not change the year', async () => {
    const { field, click, inPopover } = await setup();
    await click(field());
    await vi.waitFor(() => expect(document.activeElement).toBe(inPopover('Nov')));
  });

  it('keeps the chosen month when it is clicked again', async () => {
    const { host, field, click, inPopover } = await setup();
    await click(field());
    await click(inPopover('Nov'));
    expect(host.value()).toEqual({ year: 2026, month: 10 });
    expect(field().textContent!.trim()).toBe('November 2026');
  });

  it('goes back to none', async () => {
    const { host, field, click, inPopover } = await setup();
    await click(field());
    await click(inPopover('Any month'));
    expect(host.value()).toBeNull();
    expect(field().textContent!.trim()).toBe('Any month');
  });
});

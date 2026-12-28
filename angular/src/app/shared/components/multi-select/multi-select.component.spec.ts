import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type EntitySelection, MultiSelectComponent } from './multi-select.component';

// The CDK's list keys go by keyCode.
const KEY_CODES: Record<string, number> = {
  Backspace: 8,
  Enter: 13,
  Escape: 27,
  ArrowDown: 40,
};

@Component({
  imports: [MultiSelectComponent],
  template: `
    <app-multi-select
      label="Tags"
      [options]="options"
      [value]="value()"
      (valueChange)="value.set($event)"
    />
  `,
})
class Host {
  readonly options = ['Café', 'Rent', 'Car'].map((name, i) => ({ id: i + 1, name, color: 'red' }));
  readonly value = signal<EntitySelection>('all');
}

async function setup() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const input = el.querySelector('input')!;
  const type = async (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };
  const press = async (key: string) => {
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key, keyCode: KEY_CODES[key], bubbles: true }),
    );
    await fixture.whenStable();
  };
  const chips = () => [...el.querySelectorAll('li')].map((li) => li.textContent!.trim());
  const remove = async (name: string) => {
    el.querySelector<HTMLButtonElement>(`button[aria-label="Remove ${name}"]`)!.click();
    await fixture.whenStable();
  };
  return { host: fixture.componentInstance, chips, type, press, remove };
}

describe('MultiSelectComponent', () => {
  it('starts on All, which picking something replaces', async () => {
    const { host, chips, type, press } = await setup();
    expect(chips()).toEqual(['All']);
    await type('cafe');
    await press('Enter');
    expect(host.value()).toEqual([1]);
    expect(chips()).toEqual(['Café']);
  });

  it('goes back to All when the last one is removed, or by picking it', async () => {
    const { host, chips, type, press, remove } = await setup();
    await type('rent');
    await press('Enter');
    await remove('Rent');
    expect(host.value()).toBe('all');
    await type('rent');
    await press('Enter');
    await type('all');
    await press('Enter');
    expect(host.value()).toBe('all');
    expect(chips()).toEqual(['All']);
  });

  it('keeps what is picked on Escape, with the list open or closed', async () => {
    const { host, chips, press, type } = await setup();
    await type('rent');
    await press('Enter');
    await press('Escape');
    await press('Escape');
    await press('Escape');
    expect(host.value()).toEqual([2]);
    expect(chips()).toEqual(['Rent']);
    // spartan's own value too, or the next pick would start from none.
    await type('cafe');
    await press('Enter');
    expect(host.value()).toEqual([2, 1]);
  });

  it('removes the last one with Backspace', async () => {
    const { host, press, type } = await setup();
    await type('rent');
    await press('Enter');
    await type('cafe');
    await press('Enter');
    await type('');
    await press('Backspace');
    expect(host.value()).toEqual([2]);
  });

  it('adds another with a second Enter instead of taking the first out', async () => {
    const { host, press } = await setup();
    await press('ArrowDown');
    await press('ArrowDown');
    await press('Enter');
    expect(host.value()).toHaveLength(1);
    await press('Enter');
    expect(host.value()).toHaveLength(2);
  });
});

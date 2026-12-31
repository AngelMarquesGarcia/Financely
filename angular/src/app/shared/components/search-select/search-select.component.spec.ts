import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SearchOption } from './search-options';
import { SearchSelectComponent } from './search-select.component';

// The CDK's list keys go by keyCode.
const KEY_CODES: Record<string, number> = { Enter: 13, Escape: 27, ArrowDown: 40 };

@Component({
  imports: [SearchSelectComponent],
  template: `
    <app-search-select
      [options]="options"
      [value]="value()"
      [limit]="2"
      (valueChange)="value.set($event)"
    />
  `,
})
class Host {
  readonly options: SearchOption<number>[] = [
    { value: 1, label: 'Unassigned', pinned: true },
    { value: 2, label: 'Groceries' },
    { value: 3, label: 'Rent' },
    { value: 4, label: 'Café' },
  ];
  readonly value = signal<number | null>(null);
}

async function setup() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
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
  return { host: fixture.componentInstance, input, type, press };
}

describe('SearchSelectComponent', () => {
  it('picks the first match with Enter, even one past the limit', async () => {
    const { host, input, type, press } = await setup();
    await type('cafe');
    await press('Enter');
    expect(host.value()).toBe(4);
    // Once the list has closed.
    await vi.waitFor(() => expect(input.value).toBe('Café'));
  });

  it('keeps what is chosen on Escape, with the list open or closed', async () => {
    const { host, input, type, press } = await setup();
    await type('rent');
    await press('Enter');
    await vi.waitFor(() => expect(input.value).toBe('Rent'));
    await press('Escape');
    await press('Escape');
    expect(host.value()).toBe(3);
    expect(input.value).toBe('Rent');
  });

  it('gives null when the text is emptied', async () => {
    const { host, type, press } = await setup();
    await type('rent');
    await press('Enter');
    expect(host.value()).toBe(3);
    await type('');
    expect(host.value()).toBeNull();
  });
});

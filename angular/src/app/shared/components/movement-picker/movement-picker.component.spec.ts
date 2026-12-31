import { Dialog } from '@angular/cdk/dialog';
import { Component, signal, type TemplateRef, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import type { AccountT, MovementFilter, MovementT } from '@shared/types';
import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import { MovementPickerComponent } from './movement-picker.component';

const ACCOUNTS: AccountT[] = [
  { id: 1, name: 'Main', isDefault: true, startingBalance: 0, creationDate: new Date(2026, 0, 1) },
];
const day = (name: string, date: number): MovementT =>
  movement({ name, date: new Date(2026, 3, date) });

@Component({
  imports: [MovementPickerComponent],
  template: `
    <ng-template #picker>
      <app-movement-picker
        [accounts]="accounts"
        [envelopes]="envelopes"
        [categories]="categories"
        [tags]="[]"
        [movements]="movements()"
        [multiple]="multiple()"
        [limit]="limit()"
        (filterApplied)="filters.push($event)"
        (picked)="picked.push($event)"
      />
    </ng-template>
  `,
})
class Host {
  readonly picker = viewChild.required<TemplateRef<unknown>>('picker');
  readonly accounts = ACCOUNTS;
  readonly envelopes = ENVELOPES;
  readonly categories = CATEGORIES;
  readonly movements = signal([day('Old', 1), day('New', 20), day('Middle', 10)]);
  readonly multiple = signal(false);
  readonly limit = signal(30);
  readonly filters: MovementFilter[] = [];
  readonly picked: MovementT[][] = [];
}

describe('MovementPickerComponent', () => {
  async function setup(change: (host: Host) => void = () => undefined) {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    change(host);
    await fixture.whenStable();
    TestBed.inject(BrnDialogService).open(host.picker());
    const settle = async () => {
      for (let i = 0; i < 3; i++) {
        await fixture.whenStable();
        await new Promise((r) => setTimeout(r));
      }
    };
    await settle();
    const all = <T extends HTMLElement>(selector: string) => [
      ...document.querySelectorAll<T>(selector),
    ];
    const section = (title: string) =>
      all('section').find((s) => s.querySelector('h3')!.textContent!.trim().startsWith(title));
    const rows = (title: string) => [
      ...(section(title)?.querySelectorAll<HTMLElement>('app-movement-card') ?? []),
    ];
    const names = (title: string) =>
      rows(title).map((r) => r.querySelector('app-cut-text')!.textContent!.trim());
    const click = async (title: string, name: string) => {
      rows(title)[names(title).indexOf(name)].click();
      await settle();
    };
    const button = (text: string) =>
      all<HTMLButtonElement>('button').find((b) => b.textContent!.trim() === text)!;
    return { host, settle, section, rows, names, click, button };
  }

  afterEach(async () => {
    TestBed.inject(Dialog).closeAll();
    await new Promise((r) => setTimeout(r));
  });

  it('lists the most recent movements, up to the limit, and says there are more', async () => {
    const { names, section } = await setup((h) => h.limit.set(2));
    expect(names('Movements')).toEqual(['New', 'Middle']);
    expect(section('Movements')!.textContent).toContain('The 2 most recent');
  });

  it('to choose one, a click gives it and closes', async () => {
    const { host, click } = await setup();
    await click('Movements', 'Middle');
    expect(host.picked.map((l) => l.map((m) => m.name))).toEqual([['Middle']]);
    expect(document.querySelector('app-modal')).toBeNull();
  });

  it('to choose several, clicks select and unselect, in either list', async () => {
    const { host, click, names, rows, section, button, settle } = await setup((h) =>
      h.multiple.set(true),
    );
    expect(section('Selected')).toBeUndefined();
    expect(button('Choose').disabled).toBe(true);

    await click('Movements', 'Old');
    await click('Movements', 'New');
    await click('Movements', 'Middle');
    expect(names('Selected')).toEqual(['Old', 'New', 'Middle']);
    expect(rows('Movements').map((r) => r.getAttribute('aria-pressed'))).toEqual(
      Array(3).fill('true'),
    );
    await click('Movements', 'New');
    await click('Selected', 'Old');
    expect(names('Selected')).toEqual(['Middle']);

    await click('Movements', 'Old');
    button('Choose 2').click();
    await settle();
    expect(host.picked.map((l) => l.map((m) => m.name))).toEqual([['Middle', 'Old']]);
    expect(document.querySelector('app-modal')).toBeNull();
  });

  it('keeps what is selected when the filter leaves it out', async () => {
    const { host, click, names, button, settle } = await setup((h) => h.multiple.set(true));
    await click('Movements', 'Old');
    button('Apply filters').click();
    expect(host.filters).toEqual([{ accountId: 1 }]);
    host.movements.update((list) => list.filter((m) => m.name !== 'Old'));
    await settle();
    expect(names('Movements')).toEqual(['New', 'Middle']);
    expect(names('Selected')).toEqual(['Old']);
  });

  it('asks before losing what is selected', async () => {
    const { host, click, button, settle } = await setup((h) => h.multiple.set(true));
    await click('Movements', 'Old');
    button('Cancel').click();
    await settle();
    expect(document.body.textContent).toContain('Discard changes?');
    document.querySelector<HTMLElement>('.nd-confirm')!.click();
    await settle();
    expect(document.querySelector('app-modal')).toBeNull();
    expect(host.picked).toEqual([]);
  });
});

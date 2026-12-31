import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MovementT, PeriodicMovementT } from '@shared/types';
import { of } from 'rxjs';
import { CATEGORIES, ENVELOPES, movement } from '../../../../testing/fixtures';
import { NotificationService } from '../../../core/notifications/notification.service';
import { ModalPreview } from '../modal/modal-preview.directive';
import { PeriodicDetailComponent, ordinal } from './periodic-detail.component';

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
  startMonth: { year: 2025, month: 10 },
  lastCreatedMonth: { year: 2026, month: 3 },
};

@Component({
  imports: [ModalPreview, PeriodicDetailComponent],
  template: `
    <app-periodic-detail
      appModalPreview
      [periodic]="periodic()"
      [movements]="movements()"
      [envelopes]="envelopes"
      [categories]="categories"
      [today]="today"
      [(year)]="year"
      (movementOpened)="opened.push($event.id)"
      (activeChanged)="active.push($event)"
      (deleted)="deletions = deletions + 1"
    />
  `,
})
class HostComponent {
  readonly periodic = input(PERIODIC);
  readonly movements = input<MovementT[]>([]);
  readonly envelopes = ENVELOPES;
  readonly categories = CATEGORIES;
  readonly today = new Date(2026, 4, 15);
  readonly year = signal<number | undefined>(undefined);
  readonly opened: number[] = [];
  readonly active: boolean[] = [];
  deletions = 0;
}

describe('PeriodicDetailComponent', () => {
  const confirm = vi.fn(() => of(true));
  const setup = (movements: MovementT[], over: Partial<PeriodicMovementT> = {}) => {
    TestBed.configureTestingModule({
      providers: [{ provide: NotificationService, useValue: { confirm } }],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentRef.setInput('movements', movements);
    fixture.componentRef.setInput('periodic', { ...PERIODIC, ...over });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const click = (text: string) => {
      const found = [...el.querySelectorAll('button')].find((b) =>
        (b.getAttribute('aria-label') ?? b.textContent).includes(text),
      );
      found!.click();
      fixture.detectChanges();
      return found!;
    };
    return { el, click, host: fixture.componentInstance };
  };
  beforeEach(() => confirm.mockClear());

  it('can only be deleted without movements, asking first', () => {
    const blocked = setup([movement({ date: new Date(2026, 3, 10) })]);
    expect(blocked.click('Delete').getAttribute('aria-disabled')).toBe('true');
    expect(confirm).not.toHaveBeenCalled();
    expect(blocked.host.deletions).toBe(0);
  });

  it('is deleted once the user says yes', () => {
    const free = setup([]);
    expect(free.click('Delete').getAttribute('aria-disabled')).toBe('false');
    expect(confirm).toHaveBeenCalledOnce();
    expect(free.host.deletions).toBe(1);
  });

  it('opens the movement of a month, and keeps the year for whoever uses it', () => {
    const [april, november] = [new Date(2026, 3, 10), new Date(2025, 10, 10)].map((date) =>
      movement({ date }),
    );
    const { click, host } = setup([april, november]);
    click('April 2026');
    click('Previous year');
    click('November 2025');
    expect(host.opened).toEqual([april.id, november.id]);
    expect(host.year()).toBe(2025);
  });

  it('pauses it, and says so when it is paused', () => {
    const running = setup([]);
    running.click('Pause');
    expect(running.host.active).toEqual([false]);
    expect(running.el.textContent).not.toContain('Paused:');
  });

  it('reactivates a paused one', () => {
    const paused = setup([], { active: false });
    expect(paused.el.textContent).toContain('Paused:');
    paused.click('Reactivate');
    expect(paused.host.active).toEqual([true]);
  });
});

it('writes ordinals', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 30, 31].map(ordinal)).toEqual(
    '1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 30th 31st'.split(' '),
  );
});

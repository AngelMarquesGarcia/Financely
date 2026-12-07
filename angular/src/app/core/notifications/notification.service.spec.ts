import { vi } from 'vitest';
import { Dialog } from '@angular/cdk/dialog';
import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { firstValueFrom } from 'rxjs';
import { NotificationHostComponent } from './notification-host.component';
import { NotificationService } from './notification.service';
import { equals } from './prompt-validators';
import { AppError, AppErrorCode } from '@shared/error-codes';

@Component({ imports: [NotificationHostComponent], template: '<app-notification-host />' })
class Host {}

/** Lets the overlay render (or finish closing). */
async function settle(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    TestBed.inject(ApplicationRef).tick();
    await new Promise((r) => setTimeout(r));
  }
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector);

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(() => {
    service = TestBed.inject(NotificationService);
  });

  afterEach(async () => {
    // Close whatever a test left open.
    $('.nd-btn:not(.nd-confirm)')?.click();
    await settle();
  });

  describe('blocking presets', () => {
    it('confirm emits true when confirmed', async () => {
      const result = firstValueFrom(service.confirm({ title: 'Sure?', text: 'Really' }));
      await settle();
      expect(document.body.textContent).toContain('Sure?');
      $('.nd-confirm')!.click();
      await settle();
      expect(await result).toBe(true);
    });

    it('confirm emits false when cancelled', async () => {
      const result = firstValueFrom(service.confirm({ title: 'Sure?', text: 'Really' }));
      await settle();
      $('.nd-btn:not(.nd-confirm)')!.click();
      await settle();
      expect(await result).toBe(false);
    });

    it('alert has no Cancel and emits once on close', async () => {
      const result = firstValueFrom(service.alert({ title: 'Done', text: 'All good' }));
      await settle();
      expect(document.querySelectorAll('.nd-btn')).toHaveLength(1);
      expect($('.nd-confirm')!.textContent).toContain('Ok');
      $('.nd-confirm')!.click();
      await settle();
      expect(await result).toBeUndefined();
    });

    it('throws when a second one opens while one is open', async () => {
      service.confirm({ title: 'First', text: '' }).subscribe();
      await settle();
      expect(() => service.alert({ title: 'Second', text: '' })).toThrow(/already open/);
    });

    it('allows a new one once the previous closed', async () => {
      service.alert({ title: 'First', text: '' }).subscribe();
      await settle();
      $('.nd-confirm')!.click();
      await settle();
      expect(() => service.alert({ title: 'Second', text: '' }).subscribe()).not.toThrow();
    });

    it('single-call prompt emits the typed value', async () => {
      const result = firstValueFrom(service.prompt({ title: 'Rename', label: 'Name' }));
      await settle();
      type($<HTMLInputElement>('input')!, 'Groceries');
      $('.nd-confirm')!.click();
      await settle();
      expect(await result).toBe('Groceries');
    });

    it('configured prompt blocks Confirm until its checks pass, then emits typed values', async () => {
      const p = service
        .createPrompt({ title: 'Delete account?', destructive: true })
        .addTextInput('name', {
          label: 'Account name',
          validators: [equals('Main', 'Doesn’t match “Main”.')],
        })
        .addNumberInput('n', { label: 'N', initial: 2 });
      const result = firstValueFrom(service.openPrompt(p));
      await settle();

      const confirm = $('.nd-confirm')!;
      expect(confirm.getAttribute('aria-disabled')).toBe('true');
      expect(document.body.textContent).toContain('Doesn’t match “Main”.');
      confirm.click();
      await settle();
      expect($('.nd-confirm')).not.toBeNull(); // still open

      type($<HTMLInputElement>('input[type=text]')!, 'Main');
      await settle();
      expect(confirm.getAttribute('aria-disabled')).toBeNull();
      confirm.click();
      await settle();
      expect(await result).toEqual({ name: 'Main', n: 2 });
    });

    it('a click on a toast or popup (outside, not the backdrop) does not cancel it', async () => {
      const result = firstValueFrom(service.confirm({ title: 'Sure?', text: '' }));
      await settle();
      const ref = TestBed.inject(Dialog).openDialogs[0].componentRef!.injector.get(BrnDialogRef);
      expect(ref.dismiss('outside')).toBe(false);
      await settle();
      expect($('.nd-confirm')).not.toBeNull();
      expect(ref.dismiss('backdrop')).toBe(true); // the backdrop still cancels
      await settle();
      expect(await result).toBe(false);
    });

    it('throws when opening a prompt with no inputs', () => {
      const empty = service.createPrompt({ title: 'Empty' }).addText('Nothing to fill in');
      // @ts-expect-error rejected at compile time too
      expect(() => service.openPrompt(empty)).toThrow(/at least one input/);
    });
  });

  describe('toasts and popups', () => {
    it('shows a repeated toast once, with a count', async () => {
      const fixture = TestBed.createComponent(Host);
      fixture.detectChanges();
      service.toastError('Couldn’t save');
      await settle();
      service.toastError('Couldn’t save');
      await settle();
      // Past Sonner's unmount delay (200ms): a repeat must not remove the toast.
      await new Promise((r) => setTimeout(r, 400));
      await settle();
      fixture.detectChanges();
      const matches = [...document.querySelectorAll('app-notification-toast')].filter((el) =>
        el.textContent?.includes('Couldn’t save'),
      );
      expect(matches).toHaveLength(1);
      expect(matches[0].textContent).toContain('×2');
    });

    it('gives popups a close button instead of a countdown', async () => {
      const fixture = TestBed.createComponent(Host);
      fixture.detectChanges();
      service.popupInfo('Backup saved', 'All fine.');
      await settle();
      fixture.detectChanges();
      const popup = [...document.querySelectorAll('app-notification-toast')].find((el) =>
        el.textContent?.includes('Backup saved'),
      )!;
      expect(popup.querySelector('button[aria-label="Close"]')).not.toBeNull();
      expect(popup.textContent).toContain('All fine.');
    });
  });

  describe('notifyError', () => {
    it("toasts an AppError with its severity and its code's text", () => {
      const toast = vi.spyOn(service, 'toast');
      service.notifyError(new AppError(AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES));
      expect(toast).toHaveBeenCalledWith(
        'warning',
        'This template already generated movements. Deactivate it instead of deleting.',
      );
    });

    it('toasts anything else as an error with the generic text', () => {
      const toast = vi.spyOn(service, 'toast');
      service.notifyError(new Error('boom'));
      expect(toast).toHaveBeenCalledWith('error', 'Something went wrong.');
    });

    it('shows a popup with overrides when asked', () => {
      const popup = vi.spyOn(service, 'popup');
      service.notifyError(new AppError(AppErrorCode.UNKNOWN), {
        as: 'popup',
        type: 'info',
        title: 'Title',
        text: 'Body',
      });
      expect(popup).toHaveBeenCalledWith('info', 'Title', 'Body');
    });
  });
});

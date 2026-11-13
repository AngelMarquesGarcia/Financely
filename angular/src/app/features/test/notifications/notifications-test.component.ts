import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import type { Observable } from 'rxjs';
import { NotificationService } from '../../../core/notifications/notification.service';
import type {
  NotificationCorner,
  NotificationType,
} from '../../../core/notifications/notification.types';
import { equals, maxLength, min } from '../../../core/notifications/prompt-validators';

/** Default of the size knob below; matches the toast component's fallback. */
const DEFAULT_NOTIFICATION_FONT_PX = 15;

/**
 * Dev-only page (route /test/notifications): a button for every NotificationService overlay, plus
 * knobs to tune the stack. Checks behaviour, not looks; the look is the style guide's job.
 */
@Component({
  selector: 'app-notifications-test',
  imports: [HlmButton, HlmInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1100px] flex-col gap-8 px-6 py-8">
      <header class="flex flex-col gap-1 border-b-2 border-ink pb-4">
        <span class="type-label">Financely · dev only · test</span>
        <h1 class="type-title">Notifications</h1>
      </header>

      <section class="flex flex-col gap-4">
        <p class="type-caption">NotificationService. API: docs/notification-service.md.</p>

        <div class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <span class="type-label">Alert · Confirm · Prompt</span>
          <div class="flex flex-wrap gap-2">
            <button hlmBtn variant="outline" (click)="alert()">Alert</button>
            <button hlmBtn variant="outline" (click)="confirm(false)">Confirm</button>
            <button hlmBtn variant="outline" (click)="confirm(true)">Confirm · destructive</button>
            <button hlmBtn variant="outline" (click)="confirmNotDismissible()">
              Confirm · not dismissible
            </button>
            <button hlmBtn variant="outline" (click)="prompt()">Prompt · single call</button>
            <button hlmBtn variant="outline" (click)="newEnvelope()">Prompt · configured</button>
            <button hlmBtn variant="outline" (click)="deleteAccount()">
              Prompt · configured, destructive
            </button>
            <button hlmBtn variant="outline" (click)="twoAtOnce()">Open two at once</button>
          </div>
          <p class="type-caption">
            Last result: <span class="font-mono text-ink">{{ lastResult() }}</span>
          </p>
        </div>

        <div class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <span class="type-label">Toasts · popups</span>
          <div class="flex flex-wrap gap-2">
            @for (t of types; track t) {
              <button hlmBtn variant="outline" (click)="notifications.toast(t, toastTitles[t])">
                Toast · {{ t }}
              </button>
            }
          </div>
          <div class="flex flex-wrap gap-2">
            @for (t of types; track t) {
              <button hlmBtn variant="outline" (click)="notifications.popup(t, popupTitles[t])">
                Popup · {{ t }}
              </button>
            }
          </div>
          <div class="flex flex-wrap gap-2">
            @for (t of types; track t) {
              <button
                hlmBtn
                variant="outline"
                (click)="notifications.popup(t, bigPopups[t][0], bigPopups[t][1])"
              >
                Big popup · {{ t }}
              </button>
            }
          </div>
          <p class="type-caption">
            Click a button again while its notification is showing to see the ×N count.
          </p>
          <div class="flex flex-wrap items-center gap-2">
            <span class="type-label">Corner</span>
            @for (c of corners; track c) {
              <button
                hlmBtn
                size="sm"
                [variant]="notifications.corner() === c ? 'secondary' : 'ghost'"
                (click)="notifications.setCorner(c)"
              >
                {{ c }}
              </button>
            }
          </div>
          <div class="flex flex-wrap items-center gap-4">
            <label class="flex items-center gap-2">
              <span class="type-label">Max visible</span>
              <input
                hlmInput
                type="number"
                class="w-20"
                min="1"
                max="20"
                [value]="notifications.maxVisible()"
                (input)="setMaxVisible($event)"
              />
            </label>
            <label class="flex items-center gap-2">
              <span class="type-label">Text size (px)</span>
              <input
                hlmInput
                type="number"
                class="w-20"
                min="10"
                max="24"
                [value]="fontPx()"
                (input)="setFontPx($event)"
              />
            </label>
            <span class="type-caption"
              >For tuning only; not saved. Icons scale with the text. Clear the stack after changing
              the size: Sonner measures each notification when it appears, so ones already showing
              can overlap.</span
            >
          </div>
        </div>
      </section>
    </main>
  `,
})
export class NotificationsTestComponent {
  protected readonly notifications = inject(NotificationService);
  protected readonly lastResult = signal('—');
  protected readonly fontPx = signal(DEFAULT_NOTIFICATION_FONT_PX);

  protected setMaxVisible(event: Event): void {
    const n = (event.target as HTMLInputElement).valueAsNumber;
    if (Number.isInteger(n) && n >= 1) this.notifications.maxVisible.set(n);
  }

  /** Sets the CSS variable the toast component reads its size from. */
  protected setFontPx(event: Event): void {
    const px = (event.target as HTMLInputElement).valueAsNumber;
    if (!(px >= 8)) return;
    this.fontPx.set(px);
    document.documentElement.style.setProperty('--notification-font-size', `${px}px`);
  }

  protected readonly types: NotificationType[] = ['success', 'error', 'warning', 'info'];
  protected readonly corners: NotificationCorner[] = [
    'top-left',
    'top-right',
    'bottom-left',
    'bottom-right',
  ];
  protected readonly toastTitles: Record<NotificationType, string> = {
    success: 'Movement added',
    error: 'Couldn’t save the movement',
    warning: 'Groceries is over budget',
    info: 'Movement duplicated',
  };
  protected readonly popupTitles: Record<NotificationType, string> = {
    success: 'Backup saved',
    error: 'Couldn’t reach the database',
    warning: 'Groceries is over budget',
    info: '3 periodic movements created',
  };
  protected readonly bigPopups: Record<NotificationType, [string, string]> = {
    success: ['Import finished', '120 movements imported, 4 skipped as duplicates.'],
    error: [
      'Backup failed',
      'The last successful backup was 3 days ago. Check the backup folder in settings.',
    ],
    warning: ['2 envelopes over budget', 'Groceries and Leisure went over their April budget.'],
    info: [
      '3 periodic movements created',
      'Rent, Gym and Phone were added for May while the app was closed.',
    ],
  };

  protected alert(): void {
    this.show(
      this.notifications.alert({
        title: 'Import finished',
        text: '120 movements imported. 4 were skipped because they already existed.',
      }),
    );
  }

  protected confirm(destructive: boolean): void {
    this.show(
      destructive
        ? this.notifications.confirm({
            title: 'Delete envelope?',
            text: '“Groceries” and its budget history will be deleted. Its movements stay, without an envelope.',
            confirmText: 'Delete envelope',
            destructive: true,
          })
        : this.notifications.confirm({
            title: 'Skip this month?',
            text: '“Rent” won’t be created for April. You can still add it by hand.',
            confirmText: 'Skip month',
          }),
    );
  }

  protected confirmNotDismissible(): void {
    this.show(
      this.notifications.confirm({
        title: 'Keep going?',
        text: 'Backdrop clicks and Esc do nothing here; use the buttons.',
        confirmText: 'Keep going',
        dismissible: false,
      }),
    );
  }

  protected prompt(): void {
    this.show(
      this.notifications.prompt({
        title: 'Rename envelope',
        label: 'Name',
        initialValue: 'Groceries',
        confirmText: 'Rename',
      }),
    );
  }

  protected newEnvelope(): void {
    const p = this.notifications
      .createPrompt({ title: 'New envelope', confirmText: 'Create' })
      .addText('Each envelope gets its own monthly budget.')
      .addTextInput('name', {
        label: 'Name',
        required: true,
        validators: [maxLength(40, 'At most 40 characters.')],
      })
      .addNumberInput('budget', {
        label: 'Monthly budget',
        initial: 0,
        validators: [min(0, 'Can’t be negative.')],
      })
      .addCheckbox('rollover', { label: 'Roll over what is left' });
    this.show(this.notifications.openPrompt(p));
  }

  protected deleteAccount(): void {
    const p = this.notifications
      .createPrompt({ title: 'Delete account?', confirmText: 'Delete account', destructive: true })
      .addText('Type the account name to confirm. This can’t be undone.')
      .addTextInput('name', {
        label: 'Account name',
        placeholder: 'Main account',
        validators: [equals('Main account', 'Doesn’t match “Main account”.')],
      })
      .addTextInput('reason', { label: 'Reason (optional)' })
      .addCheckbox('understood', { label: 'I understand this can’t be undone', required: true });
    this.show(this.notifications.openPrompt(p));
  }

  protected twoAtOnce(): void {
    this.confirm(false);
    try {
      this.alert();
    } catch (e) {
      this.lastResult.set(`threw: ${(e as Error).message}`);
    }
  }

  private show(result$: Observable<unknown>): void {
    this.lastResult.set('open…');
    result$.subscribe((r) => this.lastResult.set(r === undefined ? 'closed' : JSON.stringify(r)));
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  NgZone,
  type Signal,
  signal,
  untracked,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideCircleX,
  lucideInfo,
  lucideTriangleAlert,
  lucideX,
} from '@ng-icons/lucide';
import type { NotificationType } from './notification.types';

export const TOAST_DURATION_MS = 4000;
const TICK_MS = 250;

/** Type colour (bar, icon, ×N background), the ×N text on it, and the icon. */
const LOOK: Record<NotificationType, { color: string; countText: string; icon: string }> = {
  success: {
    color: 'var(--success)',
    countText: 'var(--toast-count-foreground)',
    icon: 'lucideCheck',
  },
  error: {
    color: 'var(--color-negative)',
    countText: 'var(--toast-count-foreground)',
    icon: 'lucideCircleX',
  },
  warning: {
    color: 'var(--color-warning)',
    countText: 'var(--toast-count-foreground-warning)',
    icon: 'lucideTriangleAlert',
  },
  info: {
    color: 'var(--color-info)',
    countText: 'var(--toast-count-foreground)',
    icon: 'lucideInfo',
  },
};

/**
 * One toast or popup inside Sonner. Private to `NotificationService`, which passes the inputs.
 *
 * Sonner's own timer is effectively off; this component counts down instead, so the countdown
 * shown is the real one and it can restart when the notification repeats.
 *
 * Every size is in `em`, so the whole notification (text and icons) scales with one font size:
 * `--notification-font-size`, 15px unless set (the /test/notifications page sets it).
 */
@Component({
  selector: 'app-notification-toast',
  imports: [NgIcon],
  providers: [
    provideIcons({ lucideCheck, lucideCircleX, lucideInfo, lucideTriangleAlert, lucideX }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ':host { font-size: var(--notification-font-size, 15px); line-height: 1.4; }',
  host: {
    class: 'block w-[356px] max-w-[calc(100vw-2rem)] cursor-pointer',
    '(click)': 'close()()',
  },
  template: `
    <div
      class="flex w-full gap-2.5 rounded-md border border-l-4 border-toast-border bg-toast text-toast-foreground shadow-(--toast-shadow)"
      [class]="text() ? 'items-start px-3.5 py-3' : 'items-center px-3 py-2.5'"
      [style.border-left-color]="look().color"
    >
      <ng-icon
        [name]="look().icon"
        class="shrink-0"
        [style.margin-top]="text() ? '0.2em' : null"
        [style.color]="look().color"
      />
      <div class="flex min-w-0 flex-col gap-1">
        <span [class]="text() ? 'font-semibold' : 'font-medium'">{{ title() }}</span>
        @if (text()) {
          <span class="text-dlg-muted">{{ text() }}</span>
        }
      </div>
      <div class="ml-auto flex shrink-0 items-center gap-2">
        @if (count() > 1) {
          <span
            class="rounded-sm px-1.5 font-mono text-[0.85em] font-semibold"
            [style.background]="look().color"
            [style.color]="look().countText"
            >×{{ count() }}</span
          >
        }
        @if (kind() === 'toast') {
          <span class="font-mono text-[0.85em] text-dlg-muted" aria-hidden="true"
            >{{ seconds() }}s</span
          >
        } @else {
          <button
            type="button"
            class="flex cursor-pointer text-dlg-muted transition-colors hover:text-toast-foreground"
            aria-label="Close"
            (click)="$event.stopPropagation(); close()()"
          >
            <ng-icon name="lucideX" />
          </button>
        }
      </div>
    </div>
  `,
})
export class NotificationToastComponent {
  readonly kind = input.required<'toast' | 'popup'>();
  readonly type = input.required<NotificationType>();
  readonly title = input.required<string>();
  readonly text = input<string>();
  readonly count = input(1);
  /** True while the pointer is over the notification stack. */
  readonly paused = input.required<Signal<boolean>>();
  readonly close = input.required<() => void>();

  protected readonly look = computed(() => LOOK[this.type()]);
  private readonly remaining = signal(TOAST_DURATION_MS);
  protected readonly seconds = computed(() => Math.max(1, Math.ceil(this.remaining() / 1000)));

  constructor() {
    // A repeat (count goes up) restarts the countdown.
    effect(() => {
      this.count();
      untracked(() => this.remaining.set(TOAST_DURATION_MS));
    });

    // Outside Angular's zone so the ticks don't trigger change detection; the signal updates do.
    const timer = inject(NgZone).runOutsideAngular(() =>
      setInterval(() => {
        if (this.kind() !== 'toast' || this.paused()()) return;
        this.remaining.update((ms) => ms - TICK_MS);
        if (this.remaining() <= 0) {
          clearInterval(timer);
          this.close()();
        }
      }, TICK_MS),
    );
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}

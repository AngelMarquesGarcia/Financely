import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HlmToaster } from '@spartan-ng/helm/sonner';
import { NotificationService } from './notification.service';

/**
 * Where toasts and popups render. Placed once, in the app shell. Hovering the stack pauses the
 * toasts' countdowns.
 */
@Component({
  selector: 'app-notification-host',
  imports: [HlmToaster],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(mouseenter)': 'notifications.paused.set(true)',
    '(mouseleave)': 'notifications.paused.set(false)',
  },
  template: `
    <hlm-toaster
      [position]="notifications.corner()"
      [expand]="true"
      [visibleToasts]="notifications.maxVisible()"
    />
  `,
})
export class NotificationHostComponent {
  protected readonly notifications = inject(NotificationService);
}

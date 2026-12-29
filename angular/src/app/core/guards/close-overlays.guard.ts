import { inject } from '@angular/core';
import type { CanActivateChildFn } from '@angular/router';
import { NotificationService } from '../notifications/notification.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';

/**
 * Opening another page closes every open dialog (docs/functional/frontend/overlays.md, _All overlays_): an
 * alert, confirm or prompt closes as if cancelled, then every modal closes, after asking once when any
 * is dirty; keeping the changes cancels the navigation. Toasts and popups stay: they're about what
 * just happened, wherever the user goes next. On the root route, so it runs for every page.
 */
export const closeOverlaysGuard: CanActivateChildFn = () => {
  inject(NotificationService).closeDialog();
  return ModalComponent.closeForNavigation();
};

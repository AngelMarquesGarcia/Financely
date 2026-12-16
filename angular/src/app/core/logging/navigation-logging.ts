import { inject } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, Router } from '@angular/router';
import { Logger } from './logger';

/**
 * Logs every navigation at debug (docs/functional/shared/logging.md, _Level guide_): one subscription to
 * the router's events, for an app initializer. DevTools only (debug isn't sent to the main log).
 */
export function logNavigation(): void {
  const log = new Logger('Router');
  inject(Router).events.subscribe((event) => {
    if (event instanceof NavigationEnd) {
      log.debug(`Navigated to ${event.urlAfterRedirects}`);
    } else if (event instanceof NavigationCancel) {
      log.debug(`Navigation to ${event.url} cancelled: ${event.reason}`);
    } else if (event instanceof NavigationError) {
      log.debug(`Navigation to ${event.url} failed`, event.error);
    }
  });
}

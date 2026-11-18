import { ErrorHandler, Injectable, Injector, NgZone, inject, isDevMode } from '@angular/core';
import { AppError, LOGGED_BY_BACKEND } from '@shared/error-codes';
import { NotificationService } from '../notifications/notification.service';
import { log } from './log';

/**
 * Frontend errors (anything that isn't an AppError) worth a toast in production: rules written here,
 * added as relevant ones turn up (e.g. `(e) => e instanceof ChunkLoadError`). Everything else is
 * only logged, since most are noise the user can't act on.
 */
const RELEVANT_FRONTEND_ERRORS: ((error: unknown) => boolean)[] = [];

/**
 * The fallback for errors no caller handled. Angular calls it by itself: app.config.ts swaps it in
 * for Angular's default ErrorHandler, and provideBrowserGlobalErrorListeners() sends it errors thrown
 * outside Angular's code too (e.g. an Observable subscribed without an `error:` callback).
 *
 * Logs every error that reaches it (DevTools console, forwarded to the main process's log; codes in
 * LOGGED_BY_BACKEND only to the console, since the backend logged them with their cause), then:
 * - an AppError (a backend call failed) is always shown, as notifyError shows it;
 * - a frontend error is shown (generic text) only if RELEVANT_FRONTEND_ERRORS says so;
 * - in dev builds, every other frontend error is shown too, prefixed `Dev:`.
 * See docs/functional/error-handling.md.
 */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  // Looked up when needed: the ErrorHandler is created before most services.
  private readonly injector = inject(Injector);

  handleError(caught: unknown): void {
    const error = unwrapRejection(caught);
    if (error instanceof AppError && LOGGED_BY_BACKEND.has(error.code)) {
      console.error(error); // already in the main log, with its cause
    } else {
      log.error(error);
    }
    try {
      const notify = this.injector.get(NotificationService);
      const zone = this.injector.get(NgZone);
      // Errors can arrive from outside Angular's zone; run inside it so the toast renders.
      zone.run(() => {
        if (
          error instanceof AppError ||
          RELEVANT_FRONTEND_ERRORS.some((isRelevant) => isRelevant(error))
        ) {
          notify.notifyError(error);
        } else if (isDevMode()) {
          notify.toastError(`Dev: ${messageOf(error)}`);
        }
      });
    } catch (showError) {
      // Showing failed: log it rather than throw (throwing here would come straight back).
      log.error('Could not show an error:', showError);
    }
  }
}

/** zone.js wraps an unhandled promise rejection; the original error is in `rejection`. */
function unwrapRejection(error: unknown): unknown {
  if (error && typeof error === 'object' && 'rejection' in error) {
    return (error as { rejection: unknown }).rejection;
  }
  return error;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

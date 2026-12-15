import { ErrorHandler, Injectable, Injector, NgZone, inject, isDevMode } from '@angular/core';
import { AppError } from '@shared/error-codes';
import { SEVERITY_LOG_LEVEL } from '@shared/logging';
import { NotificationService } from '../notifications/notification.service';
import { Logger } from '../logging/logger';

/** A rule matching some frontend errors (anything that isn't an AppError). */
type ErrorRule = (error: unknown) => boolean;

/**
 * Frontend errors worth a toast in production: rules written here, added as they turn up (e.g.
 * `(e) => e instanceof ChunkLoadError`). Everything else is only logged, since most are noise the
 * user can't act on.
 */
const NOTIFIABLE_FRONTEND_ERRORS: ErrorRule[] = [];

/**
 * Known noise kept out of the main log (still printed to DevTools). Starts empty: opt-out, since the
 * log file is the only record of a frontend bug in an installed app.
 */
const IGNORED_FRONTEND_ERRORS: ErrorRule[] = [];

/**
 * The fallback for errors no caller handled. Angular calls it by itself: app.config.ts swaps it in
 * for Angular's default ErrorHandler, and provideBrowserGlobalErrorListeners() sends it errors thrown
 * outside Angular's code too (e.g. an Observable subscribed without an `error:` callback).
 *
 * Logs every error that reaches it (docs/functional/shared/logging.md):
 * - an AppError at its severity's level, to DevTools only (the backend already logged it);
 * - any other error at `error`, also sent to the main log unless IGNORED_FRONTEND_ERRORS matches.
 * Then shows it:
 * - an AppError (a backend call failed) always, as notifyError shows it;
 * - a frontend error (generic text) only if NOTIFIABLE_FRONTEND_ERRORS says so;
 * - in dev builds, every other frontend error too, prefixed `Dev:`.
 * See docs/functional/shared/error-handling.md.
 */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  // Looked up when needed: the ErrorHandler is created before most services.
  private readonly injector = inject(Injector);
  private readonly log = new Logger('ErrorHandler');

  handleError(caught: unknown): void {
    const error = unwrapRejection(caught);
    if (error instanceof AppError) {
      this.log.log(SEVERITY_LOG_LEVEL[error.severity], 'Unhandled', error);
    } else {
      this.log.error('Unhandled', error, { send: !matches(IGNORED_FRONTEND_ERRORS, error) });
    }
    try {
      const notify = this.injector.get(NotificationService);
      const zone = this.injector.get(NgZone);
      // Errors can arrive from outside Angular's zone; run inside it so the toast renders.
      zone.run(() => {
        if (error instanceof AppError || matches(NOTIFIABLE_FRONTEND_ERRORS, error)) {
          notify.notifyError(error);
        } else if (isDevMode()) {
          notify.toastError(`Dev: ${messageOf(error)}`);
        }
      });
    } catch (showError) {
      // Showing failed: log it rather than throw (throwing here would come straight back).
      this.log.error('Could not show an error', showError);
    }
  }
}

function matches(rules: ErrorRule[], error: unknown): boolean {
  return rules.some((rule) => rule(error));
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

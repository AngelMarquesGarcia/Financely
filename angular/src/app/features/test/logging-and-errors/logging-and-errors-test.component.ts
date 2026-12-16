import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import type { DevFailure } from '@shared/interfaces';
import { NotificationService } from '../../../core/notifications/notification.service';
import { ElectronService } from '../../../core/services/electron.service';
import { Logger } from '../../../core/logging/logger';

interface ErrorCase {
  label: string;
  /** What should happen, and where to look. */
  expect: string;
  run: () => void;
}

/**
 * Dev-only page (route /test/logging-and-errors): a button for every path an error can take
 * (docs/functional/shared/error-handling.md) and every way to use the logger (docs/functional/shared/logging.md),
 * each with what should happen. Backend cases go through the dev-only `dev:fail` channel
 * (electron/ipc/dev.handler.ts), so they need the Electron app.
 *
 * Where to look: DevTools console for the renderer (tick _Verbose_ to see debug); the terminal that
 * launched the app (or the log file, with --log-file) for the main process, where entries sent from
 * the renderer appear as [renderer].
 */
@Component({
  selector: 'app-logging-and-errors-test',
  imports: [HlmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1100px] flex-col gap-8 px-6 py-8">
      <header class="flex flex-col gap-1 border-b-2 border-foreground pb-4">
        <span class="type-label">Financely · dev only · test</span>
        <h1 class="type-title">Errors &amp; logging</h1>
        <p class="type-caption">
          Renderer logs: DevTools console (tick Verbose for debug). Main log: the terminal that
          launched the app, or the file with --log-file (entries sent from the renderer show as
          [renderer]). Docs: functional/shared/error-handling.md, functional/shared/logging.md.
        </p>
        @if (!api.available) {
          <p class="type-caption text-destructive">
            This tab isn't the Electron app (a plain browser has no backend): the backend cases
            can't reach it and fail as frontend errors, and nothing reaches the main log. Open the
            page in the Electron window instead.
          </p>
        }
      </header>

      @for (group of groups; track group.title) {
        <section class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <span class="type-label">{{ group.title }}</span>
          @for (c of group.cases; track c.label) {
            <div class="grid grid-cols-[minmax(14rem,18rem)_1fr] items-center gap-4">
              <button hlmBtn variant="outline" (click)="c.run()">{{ c.label }}</button>
              <span class="type-caption">{{ c.expect }}</span>
            </div>
          }
        </section>
      }
    </main>
  `,
})
export class LoggingAndErrorsTestComponent {
  protected readonly api = inject(ElectronService);
  private readonly notify = inject(NotificationService);
  private readonly log = new Logger('LoggingTest');

  protected readonly groups: { title: string; cases: ErrorCase[] }[] = [
    {
      title: 'Backend error during a request · unhandled (no error callback)',
      cases: [
        {
          label: 'AppError · user error (content)',
          expect:
            'Warning toast, PERIODIC_DELETE_HAS_INSTANCES. Terminal: [main] [info] (ipc) dev:fail failed · the AppError and where it was thrown. DevTools: (ErrorHandler) Unhandled at info, not sent.',
          run: () => this.unhandled('app-error'),
        },
        {
          label: 'AppError · severity overridden',
          expect:
            'Same code, but an error toast and logged at [error]: the throw set severity "error".',
          run: () => this.unhandled('app-error-as-error'),
        },
        {
          label: 'AppError · frontend bug (shape)',
          expect: 'Error toast, ID_INVALID. Terminal: at [error].',
          run: () => this.unhandled('app-error-shape'),
        },
        {
          label: 'AppError · with a message',
          expect:
            'Error toast, INTEGRITY_CHECK_FAILED. Terminal: [error] "INTEGRITY_CHECK_FAILED: test: envelope 7…" (the message stays in the main process).',
          run: () => this.unhandled('app-error-with-message'),
        },
        {
          label: 'AppError · with a cause',
          expect:
            'Error toast, BACKUP_FAILED. Terminal: [error] AppError: BACKUP_FAILED … ← Error: Test: EACCES… (the caught error, in one entry).',
          run: () => this.unhandled('app-error-with-cause'),
        },
        {
          label: 'Constraint error (simulated)',
          expect:
            'Warning toast "test with the same name already exists." (DUPLICATE, mapped from a SQLite UNIQUE error). Terminal: [info] AppError: DUPLICATE test.name ← Error: UNIQUE constraint failed…',
          run: () => this.unhandled('constraint'),
        },
        {
          label: 'Database rule (a real trigger)',
          expect:
            'Error toast "Attempted to modify Movement.accountId." (FIELD_FINAL). Terminal: [error] AppError: FIELD_FINAL Movement.accountId ← SqliteError: FIELD_FINAL:Movement.accountId. Needs a movement in the database; nothing is changed.',
          run: () => this.unhandled('db-rule'),
        },
        {
          label: 'Unexpected error · UNKNOWN',
          expect:
            'Error toast. Terminal: [error] (ipc) dev:fail failed · the original error and where. DevTools: the AppError at error, not sent (logged once, by the backend).',
          run: () => this.unhandled('unexpected'),
        },
        {
          label: 'Unexpected error · async handler',
          expect: 'Same as above, thrown after an await in the handler.',
          run: () => this.unhandled('unexpected-async'),
        },
        {
          label: 'AppError · nobody subscribes',
          expect:
            'Same as the first: the call starts without a subscriber and its failure still reaches the global handler.',
          run: () => void this.api.devFail('app-error'),
        },
      ],
    },
    {
      title: 'Backend error during a request · handled by the caller',
      cases: [
        {
          label: 'AppError · notifyError',
          expect:
            "Warning toast (the caller calls notifyError). DevTools: (LoggingTest) Handled at warn, as recommended. Terminal: only the backend's [info] entry.",
          run: () =>
            this.api.devFail('app-error').subscribe({
              error: (e: unknown) => {
                this.log.warn('Handled', e);
                this.notify.notifyError(e);
              },
            }),
        },
        {
          label: 'AppError · notifyError as popup',
          expect: 'An error popup with a custom title and body, instead of the toast.',
          run: () =>
            this.api.devFail('app-error').subscribe({
              error: (e: unknown) => {
                this.log.warn('Handled', e);
                this.notify.notifyError(e, {
                  as: 'popup',
                  type: 'error',
                  title: 'Could not save the account',
                  text: 'Handled by the caller, shown as a popup.',
                });
              },
            }),
        },
        {
          label: 'AppError · handled silently',
          expect:
            "Nothing shown. DevTools: (LoggingTest) Handled silently at warn. Terminal: only the backend's entry.",
          run: () =>
            this.api.devFail('app-error').subscribe({
              error: (e: unknown) => this.log.warn('Handled silently', e),
            }),
        },
      ],
    },
    {
      title: 'Backend error outside a request',
      cases: [
        {
          label: 'Uncaught main-process error',
          expect:
            'Nothing shown; the call itself succeeds. Terminal: the error, logged by startCatching().',
          run: () => this.api.devFail('outside-request').subscribe(),
        },
        {
          label: 'Unhandled main-process rejection',
          expect: 'Same, for a rejected promise nobody handled.',
          run: () => this.api.devFail('outside-request-rejection').subscribe(),
        },
      ],
    },
    {
      title: 'Frontend error · unhandled',
      cases: [
        {
          label: 'Thrown in a click handler',
          expect:
            'Dev build: "Dev:" error toast; production: nothing shown. DevTools: (ErrorHandler) Unhandled and the error. Terminal: [renderer] [error] (ErrorHandler) Unhandled · the error and its first frame.',
          run: () => {
            throw new Error('Test: frontend error in a click handler');
          },
        },
        {
          label: 'Unhandled promise rejection',
          expect: 'Same, reaching the handler through provideBrowserGlobalErrorListeners().',
          run: () => void Promise.reject(new Error('Test: unhandled frontend rejection')),
        },
        {
          label: 'Thrown in a timer',
          expect: 'Same, thrown later from a setTimeout.',
          run: () =>
            setTimeout(() => {
              throw new Error('Test: frontend error in a timer');
            }),
        },
      ],
    },
    {
      title: 'Frontend error · handled',
      cases: [
        {
          label: 'Caught with try/catch',
          expect:
            'Info toast from the catch block. DevTools: (LoggingTest) Handled, as recommended. Terminal: [renderer] [error] (a frontend error is sent).',
          run: () => {
            try {
              throw new Error('Test: caught frontend error');
            } catch (e) {
              this.log.error('Handled', e);
              this.notify.toastInfo('Caught it; nothing reached the global handler');
            }
          },
        },
      ],
    },
    {
      title: 'Logger (renderer)',
      cases: [
        {
          label: 'Each level',
          expect:
            'DevTools: four entries prefixed (LoggingTest), debug only with Verbose ticked. Terminal: only error and warn, as [renderer].',
          run: () => {
            this.log.error('Test: an error entry', new Error('Test: logged error'));
            this.log.warn('Test: a warn entry');
            this.log.info('Test: an info entry');
            this.log.debug('Test: a debug entry');
          },
        },
        {
          label: 'info with send: true',
          expect: 'DevTools: the entry. Terminal: [renderer] [info] (LoggingTest) Test: sent info.',
          run: () => this.log.info('Test: sent info', undefined, { send: true }),
        },
        {
          label: 'error with send: false',
          expect: 'DevTools: the error. Terminal: nothing.',
          run: () => this.log.error('Test: kept in DevTools', new Error('x'), { send: false }),
        },
        {
          label: 'detailed',
          expect:
            'Terminal: the error with every frame, even without --log-detail (the file is always detailed).',
          run: () =>
            this.log.error('Test: detailed', new Error('Test: every frame'), { detailed: true }),
        },
        {
          label: 'A handled AppError',
          expect:
            "DevTools: the AppError at warn. Terminal: only the backend's entry (an AppError isn't sent).",
          run: () =>
            this.api.devFail('app-error').subscribe({
              error: (e: unknown) => this.log.warn('Test: handled', e),
            }),
        },
        {
          label: 'Another scope',
          expect: 'DevTools and terminal: prefixed (OtherScope).',
          run: () => new Logger('OtherScope').warn('Test: from another scope'),
        },
      ],
    },
  ];

  /** Subscribes without an error callback, so the failure goes to the global ErrorHandler. */
  private unhandled(kind: DevFailure): void {
    this.api.devFail(kind).subscribe();
  }
}

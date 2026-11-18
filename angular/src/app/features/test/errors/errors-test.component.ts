import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import type { DevFailure } from '@shared/interfaces';
import { NotificationService } from '../../../core/notifications/notification.service';
import { ElectronService } from '../../../core/services/electron.service';

interface ErrorCase {
  label: string;
  /** What should happen, and where to look. */
  expect: string;
  run: () => void;
}

/**
 * Dev-only page (route /test/errors): a button for every path an error can take
 * (docs/functional/error-handling.md), each with what should happen. Backend cases go through the
 * dev-only `dev:fail` channel (electron/ipc/dev.handler.ts), so they need the Electron app.
 *
 * Where to look: DevTools console for the renderer; the terminal that launched the app (or the log
 * file, with --log-file) for the main process, where forwarded renderer errors appear as [renderer].
 */
@Component({
  selector: 'app-errors-test',
  imports: [HlmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1100px] flex-col gap-8 px-6 py-8">
      <header class="flex flex-col gap-1 border-b-2 border-foreground pb-4">
        <span class="type-label">Financely · dev only · test</span>
        <h1 class="type-title">Errors &amp; logging</h1>
        <p class="type-caption">
          Renderer logs: DevTools console. Main-process logs: the terminal that launched the app
          (forwarded renderer errors show as [renderer]). Paths: docs/functional/error-handling.md.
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
export class ErrorsTestComponent {
  protected readonly api = inject(ElectronService);
  private readonly notify = inject(NotificationService);

  protected readonly groups: { title: string; cases: ErrorCase[] }[] = [
    {
      title: 'Backend error during a request · unhandled (no error callback)',
      cases: [
        {
          label: 'AppError',
          expect:
            'Warning toast with its text. DevTools: the AppError. Terminal: the same, as [renderer].',
          run: () => this.unhandled('app-error'),
        },
        {
          label: 'AppError · severity overridden',
          expect: 'Same AppError, but an error toast: the backend sent severity "error".',
          run: () => this.unhandled('app-error-as-error'),
        },
        {
          label: 'Constraint error (simulated)',
          expect:
            'Warning toast, CONSTRAINT_VIOLATION. Logged like an AppError (renderer, forwarded).',
          run: () => this.unhandled('constraint'),
        },
        {
          label: 'Unexpected error · UNKNOWN',
          expect:
            'Error toast. Terminal: the original error and stack, under [ipc dev:fail]. DevTools: the AppError, not forwarded (logged once in the terminal).',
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
            'Warning toast (the caller calls notifyError). DevTools: console.warn, as recommended. Terminal: nothing.',
          run: () =>
            this.api.devFail('app-error').subscribe({
              error: (e: unknown) => {
                console.warn('Handled:', e);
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
                console.warn('Handled:', e);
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
          expect: 'Nothing shown. DevTools: console.warn only.',
          run: () =>
            this.api.devFail('app-error').subscribe({
              error: (e: unknown) => console.warn('Handled silently:', e),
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
            'Dev build: "Dev:" error toast; production: nothing shown. DevTools: the error. Terminal: its stack, as [renderer].',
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
            'Info toast from the catch block. DevTools: console.error, as recommended. Terminal: nothing.',
          run: () => {
            try {
              throw new Error('Test: caught frontend error');
            } catch (e) {
              console.error('Handled:', e);
              this.notify.toastInfo('Caught it; nothing reached the global handler');
            }
          },
        },
      ],
    },
  ];

  /** Subscribes without an error callback, so the failure goes to the global ErrorHandler. */
  private unhandled(kind: DevFailure): void {
    this.api.devFail(kind).subscribe();
  }
}

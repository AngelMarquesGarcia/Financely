import { Channels } from './channels';
import { handle } from './ipc-utils';
import { AppError, AppErrorCode } from '@shared/error-codes';
import type { DevFailure } from '@shared/interfaces';

/**
 * DEV ONLY (main.ts registers it only when the app isn't packaged). A call that fails on purpose, so
 * every path in docs/functional/error-handling.md can be tried by hand from the /test/errors page.
 */
export function registerDevHandlers(): void {
  handle(Channels.DEV_FAIL, async (_event, kind: DevFailure) => {
    switch (kind) {
      // Expected: keeps its code and its default severity (warning). Not logged here.
      case 'app-error':
        throw new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED);
      // Expected, with the severity overridden for this case.
      case 'app-error-as-error':
        throw new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED, 'error');
      // Simulated: what better-sqlite3 throws on a UNIQUE violation. Becomes CONSTRAINT_VIOLATION.
      case 'constraint':
        throw Object.assign(new Error('UNIQUE constraint failed: test.name'), {
          code: 'SQLITE_CONSTRAINT_UNIQUE',
        });
      // A bug: logged by the wrapper with the channel, sent as UNKNOWN.
      case 'unexpected':
        throw new Error('Test: unexpected backend error');
      // The same, from an async handler after an await.
      case 'unexpected-async':
        await Promise.resolve();
        throw new Error('Test: unexpected backend error after an await');
      // Outside a request: the call succeeds; the error happens afterwards, in the main process, and
      // only electron-log's startCatching() sees it.
      case 'outside-request':
        setTimeout(() => {
          throw new Error('Test: uncaught main-process error');
        });
        return;
      case 'outside-request-rejection':
        setTimeout(() => void Promise.reject(new Error('Test: unhandled main-process rejection')));
        return;
    }
  });
}

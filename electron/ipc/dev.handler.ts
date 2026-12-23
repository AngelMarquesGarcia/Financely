import { Channels } from './channels';
import { handle } from './ipc-utils';
import { AppError, AppErrorCode } from '@shared/error-codes';
import type { DevFailure } from '@shared/interfaces';
import { tables } from '../constants';
import { DatabaseService } from '../repository/database.service';

/**
 * DEV ONLY (main.ts registers it only when the app isn't packaged). A call that fails on purpose, so
 * every path in docs/functional/shared/error-handling.md and logging.md can be tried by hand from the
 * /test/logging-and-errors page. The ipc wrapper logs every failure (at its severity's level).
 * Async (the unexpected-async case), so it runs outside a transaction.
 */
export function registerDevHandlers(): void {
  handle(
    Channels.DEV_FAIL,
    async (_event, kind: DevFailure) => {
      switch (kind) {
        // The user's doing (content): default severity warning, logged at info.
        case 'app-error':
          throw new AppError(AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES);
        // The same code, with the severity overridden for this throw: logged at error.
        case 'app-error-as-error':
          throw new AppError(AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES, { severity: 'error' });
        // A request the frontend shouldn't have sent (shape): severity error, logged at error.
        case 'app-error-shape':
          throw new AppError(AppErrorCode.ID_INVALID);
        // A generic code with what the check found, in the log only.
        case 'app-error-with-message':
          throw new AppError(AppErrorCode.INTEGRITY_CHECK_FAILED, {
            message: 'test: envelope 7 of movement 12 not found',
          });
        // A caught error turned into a code: the log shows both, the cause after ←.
        case 'app-error-with-cause':
          try {
            throw new Error('Test: EACCES: permission denied');
          } catch (e) {
            throw new AppError(AppErrorCode.BACKUP_FAILED, { cause: e });
          }
        // Simulated: what better-sqlite3 throws on a UNIQUE violation. Becomes DUPLICATE (test.name).
        case 'constraint':
          throw Object.assign(new Error('UNIQUE constraint failed: test.name'), {
            code: 'SQLITE_CONSTRAINT_UNIQUE',
          });
        // Real: a write the database refuses (a trigger), mapped to FIELD_FINAL Movement.accountId.
        // In a transaction that always rolls back, in case the trigger is missing.
        case 'db-rule':
          DatabaseService.getInstance().transaction(() => {
            const db = DatabaseService.getInstance().db;
            const row = db.prepare(`SELECT id FROM ${tables.movements} LIMIT 1`).get() as
              | { id: number }
              | undefined;
            if (!row) {
              throw new AppError(AppErrorCode.INTEGRITY_CHECK_FAILED, {
                message: 'test: no movement to try the trigger on',
              });
            }
            db.prepare(`UPDATE ${tables.movements} SET account_id = ? WHERE id = ?`).run(
              // An account that doesn't exist: with a real one, another rule may refuse it first.
              0,
              row.id,
            );
            throw new Error('Test: the trigger let the update through (rolled back)');
          });
          return;
        // A bug: logged by the wrapper at error with the original error, sent as UNKNOWN.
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
          setTimeout(
            () => void Promise.reject(new Error('Test: unhandled main-process rejection')),
          );
          return;
      }
    },
    { transaction: false },
  );
}

import type { ErrorDetail } from '@shared/error-codes';
import { DatabaseService } from '../../repository/database.service';
import { fromSqliteError } from '../../repository/sqlite-errors';

/**
 * Runs `fn` (raw writes that bypass the services) in one transaction and gives the code and details
 * its SQLite error maps to, as the IPC wrapper would. Throws if nothing was refused.
 */
export function refusal(fn: () => unknown): { code: string; details: ErrorDetail[] } {
  try {
    DatabaseService.getInstance().transaction(fn);
  } catch (e) {
    const mapped = fromSqliteError(e);
    if (!mapped) throw e;
    return { code: mapped.code, details: mapped.details };
  }
  throw new Error('the write was not refused');
}

/** Runs one raw statement. */
export function run(sql: string, ...params: unknown[]) {
  return DatabaseService.getInstance()
    .db.prepare(sql)
    .run(...params);
}

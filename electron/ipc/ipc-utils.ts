import { ipcMain, IpcMainInvokeEvent } from 'electron';
import log from 'electron-log/main';
import { AppError, AppErrorCode, ERROR_SEVERITY } from '@shared/error-codes';
import type { IpcFailure, IpcResult } from '@shared/ipc-result';
import type { Channel } from './channels';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler<T> = (event: IpcMainInvokeEvent, ...args: any[]) => T | Promise<T>;

/**
 * Registers an IPC handler: the only place that calls ipcMain.handle. `event` describes who sent the
 * request (`event.sender` is the calling window); the rest are the renderer's arguments.
 *
 * Whatever `fn` returns (or resolves to, for an async handler) is sent as `{ ok: true, data }`;
 * whatever it throws becomes `{ ok: false, code, severity }` (see toFailure). The renderer never gets
 * a rejected call from here. See docs/functional/error-handling.md.
 */
export function handle<T>(channel: Channel, fn: Handler<T>): void {
  ipcMain.handle(channel, async (event, ...args): Promise<IpcResult<T>> => {
    try {
      // For a sync handler, await just hands the value back.
      const data = await fn(event, ...args);
      return { ok: true, data };
    } catch (e: unknown) {
      return toFailure(e, channel);
    }
  });
}

/**
 * Turns anything thrown into a failure envelope. An AppError keeps its code and severity; a SQLite
 * constraint error (UNIQUE, NOT NULL, foreign key…) becomes CONSTRAINT_VIOLATION; anything else is
 * logged with the original error, which stays in the main process, and becomes UNKNOWN.
 */
export function toFailure(e: unknown, channel: string): IpcFailure {
  if (e instanceof AppError) return { ok: false, code: e.code, severity: e.severity };
  if (isConstraintError(e)) return failure(AppErrorCode.CONSTRAINT_VIOLATION);
  log.error(`[ipc ${channel}]`, e);
  return failure(AppErrorCode.UNKNOWN);
}

function failure(code: AppErrorCode): IpcFailure {
  return { ok: false, code, severity: ERROR_SEVERITY[code] };
}

/** better-sqlite3 errors carry a `code` such as SQLITE_CONSTRAINT_UNIQUE. */
function isConstraintError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT');
}

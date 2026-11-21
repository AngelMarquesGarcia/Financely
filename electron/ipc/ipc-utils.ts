import { ipcMain, IpcMainInvokeEvent } from 'electron';
import { AppError, AppErrorCode, ERROR_SEVERITY } from '@shared/error-codes';
import type { IpcFailure, IpcResult } from '@shared/ipc-result';
import { SEVERITY_LOG_LEVEL } from '@shared/logging';
import { Logger } from '../logging';
import type { Channel } from './channels';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler<T> = (event: IpcMainInvokeEvent, ...args: any[]) => T | Promise<T>;

const log = new Logger('ipc');

/**
 * Registers an IPC handler: the only place that calls ipcMain.handle. `event` describes who sent the
 * request (`event.sender` is the calling window); the rest are the renderer's arguments.
 *
 * Whatever `fn` returns (or resolves to, for an async handler) is sent as `{ ok: true, data }`;
 * whatever it throws becomes `{ ok: false, code, severity }` (see toFailure). The renderer never gets
 * a rejected call from here. See docs/functional/error-handling.md.
 *
 * Every call is logged here, the one place every request passes (docs/functional/logging.md): a
 * debug line when it works, and every failure at its severity's level (anything that isn't an
 * AppError at `error`), with the error itself, so its stack and cause stay in the main log.
 */
export function handle<T>(channel: Channel, fn: Handler<T>): void {
  ipcMain.handle(channel, async (event, ...args): Promise<IpcResult<T>> => {
    const start = performance.now();
    try {
      // For a sync handler, await just hands the value back.
      const data = await fn(event, ...args);
      log.debug(`${channel} ok in ${elapsed(start)}`);
      return { ok: true, data };
    } catch (e: unknown) {
      const result = toFailure(e);
      // UNKNOWN's severity is `error`, so anything that isn't an AppError is logged at `error`.
      log.log(SEVERITY_LOG_LEVEL[result.severity], `${channel} failed in ${elapsed(start)}`, e);
      return result;
    }
  });
}

/**
 * Turns anything thrown into a failure envelope. An AppError keeps its code and severity; a SQLite
 * constraint error (UNIQUE, NOT NULL, foreign key…) becomes CONSTRAINT_VIOLATION; anything else
 * becomes UNKNOWN. The original error never leaves the main process (the caller logs it).
 */
export function toFailure(e: unknown): IpcFailure {
  if (e instanceof AppError) return { ok: false, code: e.code, severity: e.severity };
  if (isConstraintError(e)) return failure(AppErrorCode.CONSTRAINT_VIOLATION);
  return failure(AppErrorCode.UNKNOWN);
}

/**
 * For a get-by-id channel: the item, or `code` (a `*_NOT_FOUND`) if there's none. Services' getters
 * return nothing for a missing id; the handler decides it's an error, since the id came from the
 * renderer (docs/functional/logging.md, Not found).
 */
export function found<T>(item: T | null | undefined, code: AppErrorCode, id: number): T {
  if (item == null) throw new AppError(code, { message: `id ${id}` });
  return item;
}

function failure(code: AppErrorCode): IpcFailure {
  return { ok: false, code, severity: ERROR_SEVERITY[code] };
}

/** better-sqlite3 errors carry a `code` such as SQLITE_CONSTRAINT_UNIQUE. */
function isConstraintError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT');
}

function elapsed(start: number): string {
  return `${Math.round(performance.now() - start)} ms`;
}

import { ipcMain, IpcMainInvokeEvent } from 'electron';
import { AppError, AppErrorCode, ERROR_SEVERITY, type ErrorDetailValue } from '@shared/error-codes';
import type { IpcFailure, IpcResult } from '@shared/ipc-result';
import { SEVERITY_LOG_LEVEL } from '@shared/logging';
import { Logger } from '../logging';
import { DatabaseService } from '../repository/database.service';
import { fromSqliteError } from '../repository/sqlite-errors';
import type { Channel } from './channels';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler<T> = (event: IpcMainInvokeEvent, ...args: any[]) => T | Promise<T>;

export interface HandleOptions {
  /**
   * Run the handler in one database transaction (default true), so a refused write undoes the whole
   * request. Off only for handlers that can't run in one: async ones (better-sqlite3 transactions
   * can't span an `await`) and restore (`ATTACH` can't run inside a transaction).
   */
  transaction?: boolean;
}

const log = new Logger('ipc');

/**
 * Registers an IPC handler: the only place that calls ipcMain.handle. `event` describes who sent the
 * request (`event.sender` is the calling window); the rest are the renderer's arguments.
 *
 * The handler runs in one transaction (see HandleOptions). Whatever `fn` returns (or resolves to,
 * for an async handler) is sent as `{ ok: true, data }`; whatever it throws becomes
 * `{ ok: false, code, severity, details?, reason? }` (see toFailure). The renderer never gets a
 * rejected call from here. See docs/functional/error-handling.md.
 *
 * Every call is logged here, the one place every request passes (docs/functional/logging.md): a
 * debug line when it works, and every failure at its severity's level (anything that isn't an
 * AppError at `error`), with the error itself, so its stack and cause stay in the main log. A SQLite
 * constraint error is logged as the AppError it maps to, with the SQLite error as its cause.
 */
export function handle<T>(channel: Channel, fn: Handler<T>, options: HandleOptions = {}): void {
  const inTransaction = options.transaction ?? true;
  ipcMain.handle(channel, async (event, ...args): Promise<IpcResult<T>> => {
    const start = performance.now();
    try {
      // For a sync handler, await just hands the value back.
      const data = inTransaction
        ? DatabaseService.getInstance().transaction(() => fn(event, ...args))
        : await fn(event, ...args);
      log.debug(`${channel} ok in ${elapsed(start)}`);
      return { ok: true, data: data as T };
    } catch (e: unknown) {
      const error = toAppError(e) ?? e;
      const result = toFailure(error);
      // UNKNOWN's severity is `error`, so anything that isn't an AppError is logged at `error`.
      log.log(SEVERITY_LOG_LEVEL[result.severity], `${channel} failed in ${elapsed(start)}`, error);
      return result;
    }
  });
}

/**
 * Turns anything thrown into a failure envelope. An AppError keeps its code, severity, details and
 * reason; a SQLite constraint error becomes the code it maps to (repository/sqlite-errors.ts);
 * anything else becomes UNKNOWN. The original error never leaves the main process (the caller logs
 * it).
 */
export function toFailure(e: unknown): IpcFailure {
  const error = toAppError(e);
  if (!error) return failure(AppErrorCode.UNKNOWN);
  const result: IpcFailure = { ok: false, code: error.code, severity: error.severity };
  if (error.details.length > 0) result.details = error.details;
  if (error.reason !== undefined) result.reason = error.reason;
  return result;
}

/** An AppError as is, a SQLite constraint error as the AppError it maps to; anything else null. */
function toAppError(e: unknown): AppError | null {
  if (e instanceof AppError) return e;
  return fromSqliteError(e);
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

/**
 * An id the renderer sent: a positive integer, or ID_INVALID (docs/functional/rules.md). Checked
 * here, once, for every id a handler receives as an argument; ids inside an entity's fields are
 * the services' to check.
 */
export function validId(value: unknown, entity: string): number {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  throw new AppError(AppErrorCode.ID_INVALID, {
    details: [{ entity, field: 'id', value: detailValue(value) }],
  });
}

/** A list of ids the renderer sent: an array of valid ids (validId), or ID_INVALID. */
export function validIds(values: unknown, entity: string): number[] {
  if (!Array.isArray(values)) {
    throw new AppError(AppErrorCode.ID_INVALID, {
      details: [{ entity, field: 'id', value: detailValue(values) }],
    });
  }
  return values.map((value) => validId(value, entity));
}

/** Anything as a detail value: plain values as they are, the rest as short text. */
function detailValue(value: unknown): ErrorDetailValue {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
    return value as ErrorDetailValue;
  }
  return String(value).slice(0, 50);
}

function failure(code: AppErrorCode): IpcFailure {
  return { ok: false, code, severity: ERROR_SEVERITY[code] };
}

function elapsed(start: number): string {
  return `${Math.round(performance.now() - start)} ms`;
}

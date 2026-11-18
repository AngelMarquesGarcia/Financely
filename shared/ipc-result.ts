import type { AppErrorCode, ErrorSeverity } from './error-codes';

/** A call that worked: what the handler returned. */
export type IpcSuccess<T> = { ok: true; data: T };

/** A call that failed: which error, and how serious. Never carries internals (stack, SQL, paths). */
export type IpcFailure = { ok: false; code: AppErrorCode; severity: ErrorSeverity };

/**
 * What every IPC call resolves to (the envelope). The backend's `handle()` builds it
 * (electron/ipc/ipc-utils.ts); the renderer's ElectronService unwraps it, giving the data or
 * throwing an AppError. See docs/functional/error-handling.md.
 */
export type IpcResult<T> = IpcSuccess<T> | IpcFailure;

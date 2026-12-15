import type { AppErrorCode, ErrorDetail, ErrorSeverity } from './error-codes';

/** A call that worked: what the handler returned. */
export type IpcSuccess<T> = { ok: true; data: T };

/**
 * A call that failed: which error, how serious, and what it's about (details and reason, only when
 * the error has them). Never carries internals (stack, SQL, paths).
 */
export type IpcFailure = {
  ok: false;
  code: AppErrorCode;
  severity: ErrorSeverity;
  details?: ErrorDetail[];
  reason?: string;
};

/**
 * What every IPC call resolves to (the envelope). The backend's `handle()` builds it
 * (electron/ipc/ipc-utils.ts); the renderer's ElectronService unwraps it, giving the data or
 * throwing an AppError. See docs/functional/shared/error-handling.md.
 */
export type IpcResult<T> = IpcSuccess<T> | IpcFailure;

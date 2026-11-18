import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { AppError, AppErrorCode } from '@shared/error-codes';
import type { IpcResult } from '@shared/ipc-result';

type Listener = (event: unknown, ...args: unknown[]) => Promise<IpcResult<unknown>>;
const listeners = new Map<string, Listener>();

jest.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: Listener) => listeners.set(channel, fn) },
}));
const logError = jest.fn();
jest.mock('electron-log/main', () => ({ __esModule: true, default: { error: logError } }));

import { handle } from '../../ipc/ipc-utils';
import { Channels } from '../../ipc/channels';

/** Registers `fn` and calls it the way the renderer's invoke would. */
function invoke(fn: (...args: any[]) => unknown, ...args: unknown[]) {
  handle(Channels.ACCOUNT_GET_ALL, fn);
  return listeners.get(Channels.ACCOUNT_GET_ALL)!({ sender: {} }, ...args);
}

describe('handle (IPC wrapper)', () => {
  beforeEach(() => logError.mockClear());

  it('wraps a sync result, passing the renderer arguments after the event', async () => {
    expect(await invoke((_e, a: number, b: number) => a + b, 2, 3)).toEqual({ ok: true, data: 5 });
  });

  it('wraps an async result', async () => {
    expect(await invoke(async () => 'done')).toEqual({ ok: true, data: 'done' });
  });

  it("sends an AppError's code with its default severity, without logging", async () => {
    const result = await invoke(() => {
      throw new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED);
    });
    expect(result).toEqual({
      ok: false,
      code: AppErrorCode.ACCOUNT_NAME_REQUIRED,
      severity: 'warning',
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('keeps a severity set in the throw, also from an async handler', async () => {
    const result = await invoke(async () => {
      throw new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED, 'error');
    });
    expect(result).toMatchObject({ ok: false, severity: 'error' });
  });

  it('turns a SQLite constraint error into CONSTRAINT_VIOLATION', async () => {
    const result = await invoke(() => {
      throw Object.assign(new Error('UNIQUE constraint failed: accounts.name'), {
        code: 'SQLITE_CONSTRAINT_UNIQUE',
      });
    });
    expect(result).toEqual({
      ok: false,
      code: AppErrorCode.CONSTRAINT_VIOLATION,
      severity: 'warning',
    });
  });

  it('logs anything else and sends UNKNOWN without the original error', async () => {
    const original = new Error('disk on fire at C:\secret\path');
    const result = await invoke(() => {
      throw original;
    });
    expect(result).toEqual({ ok: false, code: AppErrorCode.UNKNOWN, severity: 'error' });
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining(Channels.ACCOUNT_GET_ALL),
      original,
    );
  });
});

import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { AppErrorCode } from '@shared/error-codes';
import type { IpcResult } from '@shared/ipc-result';
import type { DevFailure } from '@shared/interfaces';

type Listener = (event: unknown, ...args: unknown[]) => Promise<IpcResult<unknown>>;
const listeners = new Map<string, Listener>();

jest.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: Listener) => listeners.set(channel, fn) },
}));
const logError = jest.fn();
jest.mock('electron-log/main', () => ({ __esModule: true, default: { error: logError } }));

import { registerDevHandlers } from '../../ipc/dev.handler';
import { Channels } from '../../ipc/channels';

registerDevHandlers();
const fail = (kind: DevFailure) => listeners.get(Channels.DEV_FAIL)!({ sender: {} }, kind);

/** The dev:fail cases the /test/errors page relies on reach the renderer as intended. */
describe('dev:fail', () => {
  beforeEach(() => logError.mockClear());

  it.each([
    ['app-error', AppErrorCode.ACCOUNT_NAME_REQUIRED, 'warning', false],
    ['app-error-as-error', AppErrorCode.ACCOUNT_NAME_REQUIRED, 'error', false],
    ['constraint', AppErrorCode.CONSTRAINT_VIOLATION, 'warning', false],
    ['unexpected', AppErrorCode.UNKNOWN, 'error', true],
    ['unexpected-async', AppErrorCode.UNKNOWN, 'error', true],
  ] as const)('%s → %s (%s), logged: %s', async (kind, code, severity, logged) => {
    expect(await fail(kind)).toEqual({ ok: false, code, severity });
    expect(logError).toHaveBeenCalledTimes(logged ? 1 : 0);
  });

  it('outside-request: the call itself succeeds; the error is thrown afterwards', async () => {
    jest.useFakeTimers();
    try {
      expect(await fail('outside-request')).toEqual({ ok: true, data: undefined });
      expect(() => jest.runAllTimers()).toThrow('Test: uncaught main-process error');
    } finally {
      jest.useRealTimers();
    }
  });
});

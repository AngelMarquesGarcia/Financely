import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { AppErrorCode } from '@shared/error-codes';
import type { IpcResult } from '@shared/ipc-result';
import type { DevFailure } from '@shared/interfaces';

type Listener = (event: unknown, ...args: unknown[]) => Promise<IpcResult<unknown>>;
const listeners = new Map<string, Listener>();

jest.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: Listener) => listeners.set(channel, fn) },
}));
// The wrapper's Logger: the level of every failure it logs.
const failureLevels: string[] = [];
jest.mock('../../logging', () => ({
  Logger: class {
    log(level: string) {
      failureLevels.push(level);
    }
    debug() {}
  },
}));

import { registerDevHandlers } from '../../ipc/dev.handler';
import { Channels } from '../../ipc/channels';

registerDevHandlers();
const fail = (kind: DevFailure) => listeners.get(Channels.DEV_FAIL)!({ sender: {} }, kind);

/** The dev:fail cases the /test/logging-and-errors page relies on reach the renderer as intended. */
describe('dev:fail', () => {
  beforeEach(() => (failureLevels.length = 0));

  it.each([
    ['app-error', AppErrorCode.PERIODIC_NAME_DUPLICATE, 'warning', 'info'],
    ['app-error-as-error', AppErrorCode.PERIODIC_NAME_DUPLICATE, 'error', 'error'],
    ['app-error-shape', AppErrorCode.ACCOUNT_NAME_REQUIRED, 'error', 'error'],
    ['app-error-with-message', AppErrorCode.INTEGRITY_CHECK_FAILED, 'error', 'error'],
    ['app-error-with-cause', AppErrorCode.BACKUP_FAILED, 'error', 'error'],
    ['constraint', AppErrorCode.CONSTRAINT_VIOLATION, 'warning', 'info'],
    ['unexpected', AppErrorCode.UNKNOWN, 'error', 'error'],
    ['unexpected-async', AppErrorCode.UNKNOWN, 'error', 'error'],
  ] as const)('%s → %s (%s), logged at %s', async (kind, code, severity, level) => {
    expect(await fail(kind)).toEqual({ ok: false, code, severity });
    expect(failureLevels).toEqual([level]);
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

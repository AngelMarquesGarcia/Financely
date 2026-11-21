import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { AppError, AppErrorCode } from '@shared/error-codes';
import type { IpcResult } from '@shared/ipc-result';

type Listener = (event: unknown, ...args: unknown[]) => Promise<IpcResult<unknown>>;
const listeners = new Map<string, Listener>();

jest.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: Listener) => listeners.set(channel, fn) },
}));
// The wrapper's Logger: every entry it writes, as [level, message, error].
const entries: unknown[][] = [];
jest.mock('../../logging', () => ({
  Logger: class {
    log(level: string, message: string, error?: unknown) {
      entries.push([level, message, error]);
    }
    debug(message: string) {
      entries.push(['debug', message, undefined]);
    }
  },
}));

import { found, handle } from '../../ipc/ipc-utils';
import { Channels } from '../../ipc/channels';

/** Registers `fn` and calls it the way the renderer's invoke would. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function invoke(fn: (...args: any[]) => unknown, ...args: unknown[]) {
  handle(Channels.ACCOUNT_GET_ALL, fn);
  return listeners.get(Channels.ACCOUNT_GET_ALL)!({ sender: {} }, ...args);
}

describe('handle (IPC wrapper)', () => {
  beforeEach(() => (entries.length = 0));

  it('wraps a sync result, passing the renderer arguments after the event', async () => {
    expect(await invoke((_e, a: number, b: number) => a + b, 2, 3)).toEqual({ ok: true, data: 5 });
  });

  it('wraps an async result', async () => {
    expect(await invoke(async () => 'done')).toEqual({ ok: true, data: 'done' });
  });

  it('logs a call that works at debug, with the channel and the time taken', async () => {
    await invoke(() => 1);
    expect(entries).toEqual([
      [
        'debug',
        expect.stringMatching(new RegExp(`^${Channels.ACCOUNT_GET_ALL} ok in \\d+ ms$`)),
        undefined,
      ],
    ]);
  });

  it("sends a warning AppError's code and severity, logging it at info with the error", async () => {
    const error = new AppError(AppErrorCode.PERIODIC_NAME_DUPLICATE);
    const result = await invoke(() => {
      throw error;
    });
    expect(result).toEqual({
      ok: false,
      code: AppErrorCode.PERIODIC_NAME_DUPLICATE,
      severity: 'warning',
    });
    expect(entries).toEqual([['info', expect.stringContaining(Channels.ACCOUNT_GET_ALL), error]]);
  });

  it('logs an error-severity AppError at error', async () => {
    const result = await invoke(() => {
      throw new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED);
    });
    expect(result).toMatchObject({ ok: false, severity: 'error' });
    expect(entries[0][0]).toBe('error');
  });

  it('keeps a severity set in the throw, also from an async handler, and logs at its level', async () => {
    const result = await invoke(async () => {
      throw new AppError(AppErrorCode.PERIODIC_NAME_DUPLICATE, { severity: 'error' });
    });
    expect(result).toMatchObject({ ok: false, severity: 'error' });
    expect(entries[0][0]).toBe('error');
  });

  it('turns a SQLite constraint error into CONSTRAINT_VIOLATION, logged at info', async () => {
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
    expect(entries[0][0]).toBe('info');
  });

  it('logs anything else at error with the original, and sends UNKNOWN without it', async () => {
    const original = new Error('disk on fire at C:\\secret\\path');
    const result = await invoke(() => {
      throw original;
    });
    expect(result).toEqual({ ok: false, code: AppErrorCode.UNKNOWN, severity: 'error' });
    expect(entries).toEqual([
      ['error', expect.stringContaining(Channels.ACCOUNT_GET_ALL), original],
    ]);
  });
});

describe('found (get-by-id channels)', () => {
  it('returns the item', () => {
    expect(found({ id: 1 }, AppErrorCode.ACCOUNT_NOT_FOUND, 1)).toEqual({ id: 1 });
  });

  it.each([undefined, null])('throws the code for %s', (missing) => {
    expect(() => found(missing, AppErrorCode.ACCOUNT_NOT_FOUND, 7)).toThrow(
      'ACCOUNT_NOT_FOUND: id 7',
    );
  });
});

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

// The real transaction is tried in handle-db.test.ts; here it just runs the handler and counts.
let mockTransactions = 0;
jest.mock('../../repository/database.service', () => ({
  DatabaseService: {
    getInstance: () => ({
      transaction: <T>(fn: () => T): T => {
        mockTransactions++;
        return fn();
      },
    }),
  },
}));

import { found, handle, toFailure, validId, validIds } from '../../ipc/ipc-utils';
import { Channels } from '../../ipc/channels';

/** Registers `fn` and calls it the way the renderer's invoke would. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function invoke(fn: (...args: any[]) => unknown, ...args: unknown[]) {
  handle(Channels.ACCOUNT_GET_ALL, fn);
  return listeners.get(Channels.ACCOUNT_GET_ALL)!({ sender: {} }, ...args);
}

/** The same, for a handler registered outside a transaction (an async one). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function invokeAsync(fn: (...args: any[]) => unknown, ...args: unknown[]) {
  handle(Channels.ACCOUNT_GET_ALL, fn, { transaction: false });
  return listeners.get(Channels.ACCOUNT_GET_ALL)!({ sender: {} }, ...args);
}

describe('handle (IPC wrapper)', () => {
  beforeEach(() => {
    entries.length = 0;
    mockTransactions = 0;
  });

  it('runs a handler in a transaction, unless told not to', async () => {
    await invoke(() => 1);
    expect(mockTransactions).toBe(1);
    await invokeAsync(async () => 1);
    expect(mockTransactions).toBe(1);
  });

  it('wraps a sync result, passing the renderer arguments after the event', async () => {
    expect(await invoke((_e, a: number, b: number) => a + b, 2, 3)).toEqual({ ok: true, data: 5 });
  });

  it('wraps an async result', async () => {
    expect(await invokeAsync(async () => 'done')).toEqual({ ok: true, data: 'done' });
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
    const result = await invokeAsync(async () => {
      throw new AppError(AppErrorCode.PERIODIC_NAME_DUPLICATE, { severity: 'error' });
    });
    expect(result).toMatchObject({ ok: false, severity: 'error' });
    expect(entries[0][0]).toBe('error');
  });

  it('sends the details and reason of an AppError that has them', async () => {
    const details = [{ entity: 'Movement', field: 'accountId', value: 2 }];
    const result = await invoke(() => {
      throw new AppError(AppErrorCode.FIELD_INVALID, { details, reason: 'positive' });
    });
    expect(result).toEqual({
      ok: false,
      code: AppErrorCode.FIELD_INVALID,
      severity: 'error',
      details,
      reason: 'positive',
    });
  });

  it('turns a SQLite constraint error into its code, logging the mapped AppError', async () => {
    const sqliteError = Object.assign(new Error('UNIQUE constraint failed: accounts.name'), {
      code: 'SQLITE_CONSTRAINT_UNIQUE',
    });
    const result = await invoke(() => {
      throw sqliteError;
    });
    expect(result).toEqual({
      ok: false,
      code: AppErrorCode.DUPLICATE,
      severity: 'warning',
      details: [{ entity: 'Account', field: 'name' }],
    });
    const [level, , logged] = entries[0];
    expect(level).toBe('info');
    expect(logged).toBeInstanceOf(AppError);
    expect((logged as AppError).cause).toBe(sqliteError);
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

describe('toFailure', () => {
  it('leaves out details and reason when the error has none', () => {
    expect(toFailure(new AppError(AppErrorCode.ACCOUNT_NOT_FOUND))).toEqual({
      ok: false,
      code: AppErrorCode.ACCOUNT_NOT_FOUND,
      severity: 'error',
    });
  });
});

describe('validId, validIds (ids the renderer sends)', () => {
  it('returns a positive integer', () => {
    expect(validId(3, 'Account')).toBe(3);
    expect(validIds([1, 2], 'Movement')).toEqual([1, 2]);
  });

  it.each([0, -1, 1.5, null, undefined, '3', NaN])('throws ID_INVALID for %p', (bad) => {
    expect(() => validId(bad, 'Account')).toThrow(AppErrorCode.ID_INVALID);
  });

  it('names the entity and the value in the details', () => {
    try {
      validIds([1, -4], 'Movement');
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as AppError).details).toEqual([{ entity: 'Movement', field: 'id', value: -4 }]);
    }
  });

  it('throws ID_INVALID for a list that is not an array', () => {
    expect(() => validIds('1,2', 'Movement')).toThrow(AppErrorCode.ID_INVALID);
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

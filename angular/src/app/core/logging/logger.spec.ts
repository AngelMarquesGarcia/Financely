import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { Logger, toLoggable } from './logger';

describe('Logger (renderer)', () => {
  const log = new Logger('AccountPage');
  let sendToMain: ReturnType<typeof vi.fn<(message: unknown) => void>>;

  beforeEach(() => {
    sendToMain = vi.fn<(message: unknown) => void>();
    window.__electronLog = { sendToMain };
    for (const level of ['error', 'warn', 'info', 'debug'] as const) {
      vi.spyOn(console, level).mockImplementation(() => undefined);
    }
  });

  afterEach(() => {
    delete window.__electronLog;
    vi.restoreAllMocks();
  });

  it('prints to DevTools with the scope, passing the error itself', () => {
    const error = new Error('boom');
    log.warn('Could not load the accounts', error);
    expect(console.warn).toHaveBeenCalledWith('(AccountPage) Could not load the accounts', error);
  });

  it('sends error and warn to the main log by default, with the stack and the scope', () => {
    const error = new Error('boom');
    log.error('Could not load', error);
    expect(sendToMain).toHaveBeenCalledWith({
      data: ['Could not load', error.stack],
      level: 'error',
      scope: 'AccountPage',
      variables: { processType: 'renderer', detailed: false },
    });
  });

  it("doesn't send info and debug by default, unless the call says so", () => {
    log.info('Account 3 created');
    log.debug('Loaded 12 rows');
    expect(sendToMain).not.toHaveBeenCalled();
    log.info('Account 3 created', undefined, { send: true, detailed: true });
    expect(sendToMain).toHaveBeenCalledWith(
      expect.objectContaining({
        data: ['Account 3 created'],
        variables: { processType: 'renderer', detailed: true },
      }),
    );
  });

  it('never sends an AppError unless the call says so (the backend logged it)', () => {
    const error = new AppError(AppErrorCode.UNKNOWN);
    log.error(error);
    expect(console.error).toHaveBeenCalledWith('(AccountPage)', error);
    expect(sendToMain).not.toHaveBeenCalled();
    log.error(error, { send: true });
    expect(sendToMain).toHaveBeenCalledWith(
      expect.objectContaining({ data: ['AppError: UNKNOWN'] }),
    );
  });

  it('logs at a level picked at run time', () => {
    log.log('warn', 'Fallback used');
    expect(console.warn).toHaveBeenCalledWith('(AccountPage) Fallback used');
  });

  it('only prints outside Electron (no bridge)', () => {
    delete window.__electronLog;
    expect(() => log.error('No bridge', new Error('x'))).not.toThrow();
    expect(console.error).toHaveBeenCalled();
  });
});

describe('toLoggable', () => {
  it('an Error as its stack, an AppError as its code, anything else as is', () => {
    const error = new Error('boom');
    expect(toLoggable(error)).toBe(error.stack);
    expect(toLoggable(new AppError(AppErrorCode.UNKNOWN))).toBe('AppError: UNKNOWN');
    expect(toLoggable(42)).toBe(42);
  });
});

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { NotificationService } from '../notifications/notification.service';
import { Logger } from '../logging/logger';
import { AppErrorHandler } from './app-error-handler';

describe('AppErrorHandler', () => {
  let handler: AppErrorHandler;
  let notify: { notifyError: ReturnType<typeof vi.fn>; toastError: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    notify = { notifyError: vi.fn(), toastError: vi.fn() };
    TestBed.configureTestingModule({
      providers: [AppErrorHandler, { provide: NotificationService, useValue: notify }],
    });
    handler = TestBed.inject(AppErrorHandler);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it("logs an AppError at its severity's level and shows it", () => {
    const error = new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED);
    handler.handleError(error);
    expect(Logger.prototype.log).toHaveBeenCalledWith('error', 'Unhandled', error);
    expect(notify.notifyError).toHaveBeenCalledWith(error);
  });

  it('logs a warning AppError at info', () => {
    const error = new AppError(AppErrorCode.PERIODIC_NAME_DUPLICATE);
    handler.handleError(error);
    expect(Logger.prototype.log).toHaveBeenCalledWith('info', 'Unhandled', error);
  });

  it("unwraps zone.js's unhandled-rejection wrapper", () => {
    const error = new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED);
    handler.handleError(Object.assign(new Error('Uncaught (in promise)'), { rejection: error }));
    expect(notify.notifyError).toHaveBeenCalledWith(error);
  });

  it('logs a frontend error at error, sent to the main log', () => {
    const error = new TypeError('x is undefined');
    handler.handleError(error);
    expect(Logger.prototype.error).toHaveBeenCalledWith('Unhandled', error, { send: true });
  });

  it('shows a frontend error only as a Dev: toast in dev builds', () => {
    handler.handleError(new TypeError('x is undefined'));
    expect(notify.notifyError).not.toHaveBeenCalled();
    expect(notify.toastError).toHaveBeenCalledWith('Dev: x is undefined');
  });
});

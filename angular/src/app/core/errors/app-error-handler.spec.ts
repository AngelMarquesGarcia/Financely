import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { NotificationService } from '../notifications/notification.service';
import { AppErrorHandler } from './app-error-handler';
import { log } from './log';

describe('AppErrorHandler', () => {
  let handler: AppErrorHandler;
  let notify: { notifyError: ReturnType<typeof vi.fn>; toastError: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    notify = { notifyError: vi.fn(), toastError: vi.fn() };
    TestBed.configureTestingModule({
      providers: [AppErrorHandler, { provide: NotificationService, useValue: notify }],
    });
    handler = TestBed.inject(AppErrorHandler);
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('logs and shows an AppError', () => {
    const error = new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED);
    handler.handleError(error);
    expect(log.error).toHaveBeenCalledWith(error);
    expect(notify.notifyError).toHaveBeenCalledWith(error);
  });

  it("doesn't forward an error the backend already logged, but still shows it", () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new AppError(AppErrorCode.UNKNOWN);
    handler.handleError(error);
    expect(log.error).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith(error);
    expect(notify.notifyError).toHaveBeenCalledWith(error);
  });

  it("unwraps zone.js's unhandled-rejection wrapper", () => {
    const error = new AppError(AppErrorCode.ACCOUNT_NAME_REQUIRED);
    handler.handleError(Object.assign(new Error('Uncaught (in promise)'), { rejection: error }));
    expect(notify.notifyError).toHaveBeenCalledWith(error);
  });

  it('shows a frontend error only as a Dev: toast in dev builds', () => {
    handler.handleError(new TypeError('x is undefined'));
    expect(notify.notifyError).not.toHaveBeenCalled();
    expect(notify.toastError).toHaveBeenCalledWith('Dev: x is undefined');
  });
});

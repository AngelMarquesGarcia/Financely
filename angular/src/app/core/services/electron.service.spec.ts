import { describe, it, expect } from 'vitest';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { unwrap } from './electron.service';

describe('unwrap (IPC envelope)', () => {
  it('returns the data of a success', () => {
    expect(unwrap({ ok: true, data: [1, 2] })).toEqual([1, 2]);
  });

  it('throws an AppError with the code and severity the backend sent', () => {
    try {
      unwrap({ ok: false, code: AppErrorCode.BACKUP_FAILED, severity: 'warning' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect(e).toMatchObject({ code: AppErrorCode.BACKUP_FAILED, severity: 'warning' });
    }
  });

  it('keeps the details and reason the backend sent', () => {
    const details = [{ entity: 'Movement', field: 'accountId', value: 2 }];
    try {
      unwrap({
        ok: false,
        code: AppErrorCode.FIELD_FINAL,
        severity: 'error',
        details,
        reason: 'r',
      });
      expect.unreachable();
    } catch (e) {
      expect(e).toMatchObject({ code: AppErrorCode.FIELD_FINAL, details, reason: 'r' });
    }
  });
});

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
});

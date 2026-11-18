import { describe, it, expect } from 'vitest';
import { ErrorTextService } from './error-text.service';
import { AppError, AppErrorCode } from '@shared/error-codes';

describe('ErrorTextService', () => {
  const service = new ErrorTextService();

  it('has a non-empty text for every AppErrorCode', () => {
    for (const code of Object.values(AppErrorCode)) {
      expect(service.text(code).length, `code ${code} should have a message`).toBeGreaterThan(0);
    }
  });

  it("describes an AppError with its code's text", () => {
    const error = new AppError(AppErrorCode.MOVEMENT_PREVIOUS_MONTH_TENTATIVE);
    expect(service.describe(error)).toBe(
      service.text(AppErrorCode.MOVEMENT_PREVIOUS_MONTH_TENTATIVE),
    );
  });

  it('describes anything else with the generic text', () => {
    expect(service.describe(new Error('boom'))).toBe('Something went wrong.');
    expect(service.describe('a string')).toBe('Something went wrong.');
  });
});

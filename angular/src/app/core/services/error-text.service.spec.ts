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
    const error = new AppError(AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST);
    expect(service.describe(error)).toBe(service.text(AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST));
  });

  it("fills the code's template with the details", () => {
    const final = new AppError(AppErrorCode.FIELD_FINAL, {
      details: [{ entity: 'Movement', field: 'accountId', value: 2 }],
    });
    expect(service.describe(final)).toBe('Attempted to modify Movement.accountId.');

    const duplicate = new AppError(AppErrorCode.DUPLICATE, {
      details: [{ entity: 'Account', field: 'name', value: 'Savings' }],
    });
    expect(service.describe(duplicate)).toBe('Account with name = "Savings" already exists.');

    const invalid = new AppError(AppErrorCode.FIELD_INVALID, {
      details: [{ entity: 'Movement', field: 'quantityCents', value: -5 }],
      reason: 'a positive whole number of cents',
    });
    expect(service.describe(invalid)).toBe(
      'Movement.quantityCents = -5 needs to be a positive whole number of cents.',
    );
  });

  it('fills the envelope templates', () => {
    const cap = new AppError(AppErrorCode.ENVELOPE_DEFAULT_CAN_OVERFLOW, {
      details: [
        { entity: 'Envelope', field: 'id', value: 3 },
        { entity: 'Envelope', field: 'maxSavingsCents', value: 500 },
      ],
    });
    expect(service.describe(cap)).toBe("Default envelope 3 can't have maxSavingsCents set.");
    const self = new AppError(AppErrorCode.ENVELOPE_OVERFLOWS_TO_SELF, {
      details: [{ entity: 'Envelope', field: 'id', value: 4 }],
    });
    expect(service.describe(self)).toBe("Envelope 4 can't overflow into itself.");
  });

  it('fills the movement templates', () => {
    const notLast = new AppError(AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST, {
      details: [
        { entity: 'Movement', field: 'date', value: '2026-05-10' },
        { entity: 'Movement', field: 'id', value: 7 },
      ],
    });
    expect(service.describe(notLast)).toBe(
      'Movement 7 is still tentative, in a month before 2026-05-10.',
    );
    const notTentative = new AppError(AppErrorCode.MOVEMENT_NOT_TENTATIVE, {
      details: [{ entity: 'Movement', field: 'id', value: 8 }],
    });
    expect(service.describe(notTentative)).toBe("Movement 8 isn't tentative.");
  });

  it('fills the transfer template', () => {
    const same = new AppError(AppErrorCode.TRANSFER_SAME_ENVELOPE, {
      details: [{ entity: 'Transfer', field: 'fromEnvelopeId', value: 5 }],
    });
    expect(service.describe(same)).toBe("A transfer can't go from envelope 5 to itself.");
  });

  it("falls back to the code's text when the details don't fill the template", () => {
    const fk = new AppError(AppErrorCode.REFERENCE_INVALID);
    expect(service.describe(fk)).toBe(service.text(AppErrorCode.REFERENCE_INVALID));
  });

  it('describes anything else with the generic text', () => {
    expect(service.describe(new Error('boom'))).toBe('Something went wrong.');
    expect(service.describe('a string')).toBe('Something went wrong.');
  });
});

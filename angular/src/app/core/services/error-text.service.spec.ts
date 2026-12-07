import { describe, it, expect } from 'vitest';
import { ErrorTextService } from './error-text.service';
import { AppError, AppErrorCode, type ErrorDetail } from '@shared/error-codes';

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

  it('fills the compound templates', () => {
    const movement = (id: number) => ({ entity: 'Movement', field: 'id', value: id });
    const compound = (id: number) => ({ entity: 'CompoundMovement', field: 'id', value: id });
    const envelope = (id: number) => ({ entity: 'Envelope', field: 'id', value: id });
    const text = (code: AppErrorCode, details: ErrorDetail[], reason?: string) =>
      service.describe(new AppError(code, { details, reason }));

    expect(
      text(AppErrorCode.COMPOUND_CHILD_ALREADY_PARENTED, [
        movement(4),
        { entity: 'Movement', field: 'parentId', value: 2 },
      ]),
    ).toBe('Movement 4 already belongs to compound 2.');
    expect(text(AppErrorCode.COMPOUND_CHILD_SPLIT, [movement(4)])).toBe(
      "Movement 4 is split, so it can't be in a compound.",
    );
    expect(text(AppErrorCode.COMPOUND_CHILD_PERIODIC, [movement(4)])).toBe(
      "Movement 4 is a periodic instance, so it can't be in a compound.",
    );
    expect(text(AppErrorCode.COMPOUND_CHILD_TENTATIVE, [movement(4)])).toBe(
      "Movement 4 is tentative, so it can't be in a compound.",
    );
    expect(text(AppErrorCode.COMPOUND_CHILD_NOT_MEMBER, [movement(4), compound(2)])).toBe(
      "Movement 4 isn't in compound 2.",
    );
    expect(text(AppErrorCode.COMPOUND_TOO_FEW_CHILDREN, [compound(2)], '1')).toBe(
      'Compound 2 would have 1 child; it needs at least 2.',
    );
    expect(
      text(AppErrorCode.COMPOUND_TOO_FEW_CHILDREN, [{ entity: 'CompoundMovement' }], '0'),
    ).toBe('The compound would have 0 children; it needs at least 2.');
    expect(
      text(AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE, [
        compound(2),
        envelope(3),
        envelope(5),
      ]),
    ).toBe('Cancelable compound 2 spans envelopes 3, 5.');
    expect(text(AppErrorCode.COMPOUND_ANOMALY_CHILD_CONFLICT, [compound(2), movement(4)])).toBe(
      "Child 4 of anomalous compound 2 isn't anomalous.",
    );
    // A trigger's error names no ids: the code's text.
    expect(
      text(AppErrorCode.COMPOUND_CHILD_SPLIT, [{ entity: 'Movement', field: 'parentId' }]),
    ).toBe(service.text(AppErrorCode.COMPOUND_CHILD_SPLIT));
  });

  it('fills the periodic movement templates', () => {
    const periodic = { entity: 'PeriodicMovement', field: 'id', value: 3 };
    const inUse = new AppError(AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES, {
      details: [periodic],
      reason: '4',
    });
    expect(service.describe(inUse)).toBe(
      'Periodic movement 3 has 4 instances: deactivate it instead.',
    );
    const done = new AppError(AppErrorCode.PERIODIC_ALREADY_INSTANTIATED, {
      details: [periodic, { entity: 'Movement', field: 'id', value: 9 }],
    });
    expect(service.describe(done)).toBe("Periodic movement 3 already has this month's instance.");
    const future = new AppError(AppErrorCode.PERIODIC_DATE_FUTURE, {
      details: [periodic, { entity: 'Movement', field: 'date', value: '2099-01-01' }],
    });
    expect(service.describe(future)).toBe(
      "Periodic movement 3 can't be instantiated on 2099-01-01: it's after the current month.",
    );
  });

  it('fills the transfer template', () => {
    const same = new AppError(AppErrorCode.TRANSFER_SAME_ENVELOPE, {
      details: [{ entity: 'Transfer', field: 'fromEnvelopeId', value: 5 }],
    });
    expect(service.describe(same)).toBe("A transfer can't go from envelope 5 to itself.");
  });

  it('fills the ENVELOPE_STARTING_BALANCE_NOT_ZERO template', () => {
    const notZero = new AppError(AppErrorCode.ENVELOPE_STARTING_BALANCE_NOT_ZERO, {
      details: [{ entity: 'Envelope', field: 'startingBalance', value: 100 }],
    });
    expect(service.describe(notZero)).toBe('A new envelope must start at 0, got 100.');
  });

  it('fills the ENVELOPE_IN_USE and ENVELOPE_MERGE_INTO_SELF templates', () => {
    const inUse = new AppError(AppErrorCode.ENVELOPE_IN_USE, {
      details: [{ entity: 'Envelope', field: 'id', value: 4 }],
      reason: '2 movements, 0 periodic movements, 1 transfers',
    });
    expect(service.describe(inUse)).toBe(
      'Envelope 4 is used by 2 movements, 0 periodic movements, 1 transfers. Merge it instead.',
    );
    const self = new AppError(AppErrorCode.ENVELOPE_MERGE_INTO_SELF, {
      details: [{ entity: 'Envelope', field: 'id', value: 4 }],
    });
    expect(service.describe(self)).toBe("Envelope 4 can't be merged into itself.");
  });

  it('fills the DATE_BEFORE_START template', () => {
    const early = new AppError(AppErrorCode.DATE_BEFORE_START, {
      details: [
        { entity: 'Movement', field: 'date', value: '2026-03-14' },
        { entity: 'Account', field: 'creationDate', value: '2026-03-15' },
      ],
    });
    expect(service.describe(early)).toBe(
      'Movement.date (2026-03-14) is before Account.creationDate (2026-03-15).',
    );
    const raw = new AppError(AppErrorCode.DATE_BEFORE_START, {
      details: [{ entity: 'Movement', field: 'date' }],
    });
    expect(service.describe(raw)).toBe(service.text(AppErrorCode.DATE_BEFORE_START));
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

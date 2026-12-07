import { describe, it, expect } from '@jest/globals';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { fromSqliteError } from '../../repository/sqlite-errors';

/** What better-sqlite3 throws: an Error with SQLite's extended code. */
const sqlite = (code: string, message: string) => Object.assign(new Error(message), { code });

describe('fromSqliteError', () => {
  it("maps a trigger's RAISE text to its code, entity and field", () => {
    const e = sqlite('SQLITE_CONSTRAINT_TRIGGER', 'FIELD_FINAL:Movement.accountId');
    const error = fromSqliteError(e)!;
    expect(error.code).toBe(AppErrorCode.FIELD_FINAL);
    expect(error.details).toEqual([{ entity: 'Movement', field: 'accountId' }]);
    expect(error.cause).toBe(e);
  });

  it("maps a named CHECK's name the same way", () => {
    const error = fromSqliteError(
      sqlite(
        'SQLITE_CONSTRAINT_CHECK',
        'CHECK constraint failed: FIELD_INVALID:PeriodicMovement.dayOfMonth',
      ),
    )!;
    expect(error.code).toBe(AppErrorCode.FIELD_INVALID);
    expect(error.details).toEqual([{ entity: 'PeriodicMovement', field: 'dayOfMonth' }]);
  });

  it('accepts a code alone, or with only an entity', () => {
    expect(
      fromSqliteError(sqlite('SQLITE_CONSTRAINT_TRIGGER', 'DEFAULT_MISSING'))!.details,
    ).toEqual([]);
    expect(
      fromSqliteError(sqlite('SQLITE_CONSTRAINT_TRIGGER', 'DEFAULT_DELETE:Account'))!.details,
    ).toEqual([{ entity: 'Account' }]);
  });

  it('gives CONSTRAINT_VIOLATION for an unnamed CHECK or a text that is not one of our codes', () => {
    expect(
      fromSqliteError(
        sqlite('SQLITE_CONSTRAINT_CHECK', 'CHECK constraint failed: amount_cents > 0'),
      )!.code,
    ).toBe(AppErrorCode.CONSTRAINT_VIOLATION);
    expect(fromSqliteError(sqlite('SQLITE_CONSTRAINT_TRIGGER', 'NOT_A_CODE:X.y'))!.code).toBe(
      AppErrorCode.CONSTRAINT_VIOLATION,
    );
  });

  it('maps NOT NULL to FIELD_REQUIRED, with the column as the field', () => {
    const error = fromSqliteError(
      sqlite('SQLITE_CONSTRAINT_NOTNULL', 'NOT NULL constraint failed: movements.quantity_cents'),
    )!;
    expect(error.code).toBe(AppErrorCode.FIELD_REQUIRED);
    expect(error.details).toEqual([{ entity: 'Movement', field: 'quantityCents' }]);
  });

  it('maps UNIQUE to DUPLICATE, one detail per column', () => {
    const error = fromSqliteError(
      sqlite('SQLITE_CONSTRAINT_UNIQUE', 'UNIQUE constraint failed: tags.type, tags.name'),
    )!;
    expect(error.code).toBe(AppErrorCode.DUPLICATE);
    expect(error.details).toEqual([
      { entity: 'Tag', field: 'type' },
      { entity: 'Tag', field: 'name' },
    ]);
  });

  it("maps a junction table's primary key to its owner's field, once", () => {
    const error = fromSqliteError(
      sqlite(
        'SQLITE_CONSTRAINT_PRIMARYKEY',
        'UNIQUE constraint failed: movement_envelopes.movement_id, movement_envelopes.envelope_id',
      ),
    )!;
    expect(error.code).toBe(AppErrorCode.DUPLICATE);
    expect(error.details).toEqual([{ entity: 'Movement', field: 'envelopeIdMap' }]);
  });

  it('gives DUPLICATE without details for a unique index on an expression', () => {
    const error = fromSqliteError(
      sqlite('SQLITE_CONSTRAINT_UNIQUE', "UNIQUE constraint failed: index 'uq_period_summary_key'"),
    )!;
    expect(error.code).toBe(AppErrorCode.DUPLICATE);
    expect(error.details).toEqual([]);
  });

  it('maps a foreign key to REFERENCE_INVALID, with no details (SQLite names none)', () => {
    const error = fromSqliteError(
      sqlite('SQLITE_CONSTRAINT_FOREIGNKEY', 'FOREIGN KEY constraint failed'),
    )!;
    expect(error.code).toBe(AppErrorCode.REFERENCE_INVALID);
    expect(error.details).toEqual([]);
  });

  it('gives null for anything that is not a constraint error', () => {
    expect(fromSqliteError(new Error('boom'))).toBeNull();
    expect(fromSqliteError(sqlite('SQLITE_BUSY', 'database is locked'))).toBeNull();
    expect(fromSqliteError(new AppError(AppErrorCode.UNKNOWN))).toBeNull();
  });
});

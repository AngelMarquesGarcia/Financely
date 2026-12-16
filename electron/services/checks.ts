import { AppError, AppErrorCode, type ErrorDetailValue } from '@shared/error-codes';
import { dateToISO } from '../repository/date-utils';

/**
 * The checks services run on an entity's fields before writing it (docs/functional/backend/rules.md, _Rules
 * by entity_), each throwing its rule's generic code with the entity and field as details
 * (docs/functional/shared/error-handling.md, _Error details_). The database checks the same rules again
 * where it can (docs/functional/backend/rules-enforcement.md).
 */

/** A value as a detail: plain values as they are, the rest as short text. */
export function detailValue(value: unknown): ErrorDetailValue {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
    return value as ErrorDetailValue;
  }
  return String(value).slice(0, 50);
}

/** NOT NULL, NOT EMPTY text: a string with something other than spaces. FIELD_REQUIRED otherwise. */
export function checkText(value: unknown, entity: string, field: string): void {
  if (typeof value === 'string' && value.trim() !== '') return;
  throw new AppError(AppErrorCode.FIELD_REQUIRED, { details: [{ entity, field }] });
}

export interface IntegerRule {
  /** Whole cents rather than a plain whole number (only changes the reason's wording). */
  cents?: boolean;
  min?: number;
  max?: number;
  /** null (and undefined) allowed. */
  optional?: boolean;
}

/**
 * A whole number, within the range if one is given. Missing: FIELD_REQUIRED (unless optional). Of
 * another type or out of range: FIELD_INVALID, with what it needs to be as the reason.
 */
export function checkInteger(
  value: unknown,
  entity: string,
  field: string,
  rule: IntegerRule = {},
): void {
  if (value === null || value === undefined) {
    if (rule.optional) return;
    throw new AppError(AppErrorCode.FIELD_REQUIRED, { details: [{ entity, field }] });
  }
  const { min, max } = rule;
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    (min === undefined || value >= min) &&
    (max === undefined || value <= max)
  ) {
    return;
  }
  throw new AppError(AppErrorCode.FIELD_INVALID, {
    details: [{ entity, field, value: detailValue(value) }],
    reason: integerReason(rule),
  });
}

function integerReason({ cents, min, max }: IntegerRule): string {
  const kind = cents ? 'a whole number of cents' : 'a whole number';
  if (min !== undefined && max !== undefined) return `${kind} from ${min} to ${max}`;
  if (min !== undefined) return `${kind}, at least ${min}`;
  if (max !== undefined) return `${kind}, at most ${max}`;
  return kind;
}

/** A boolean. FIELD_INVALID otherwise. */
export function checkBoolean(value: unknown, entity: string, field: string): void {
  if (typeof value === 'boolean') return;
  throw new AppError(AppErrorCode.FIELD_INVALID, {
    details: [{ entity, field, value: detailValue(value) }],
    reason: 'true or false',
  });
}

/** A valid date (a `Date` that isn't Invalid Date). Missing: FIELD_REQUIRED; otherwise FIELD_INVALID. */
export function checkDate(value: unknown, entity: string, field: string): void {
  if (value === null || value === undefined) {
    throw new AppError(AppErrorCode.FIELD_REQUIRED, { details: [{ entity, field }] });
  }
  if (value instanceof Date && !isNaN(value.getTime())) return;
  throw new AppError(AppErrorCode.FIELD_INVALID, {
    details: [{ entity, field, value: detailValue(value) }],
    reason: 'a valid date',
  });
}

/**
 * A `YearMonth` (`{ year, month }`): an integer year from 1970 and an integer month 0–11.
 * FIELD_REQUIRED when missing (unless optional), FIELD_INVALID otherwise.
 */
export function checkYearMonth(
  value: unknown,
  entity: string,
  field: string,
  { optional = false }: { optional?: boolean } = {},
): void {
  if (value == null) {
    if (optional) return;
    throw new AppError(AppErrorCode.FIELD_REQUIRED, { details: [{ entity, field }] });
  }
  const { year, month } = value as { year?: unknown; month?: unknown };
  if (
    Number.isInteger(year) &&
    (year as number) >= 1970 &&
    Number.isInteger(month) &&
    (month as number) >= 0 &&
    (month as number) <= 11
  ) {
    return;
  }
  throw new AppError(AppErrorCode.FIELD_INVALID, {
    details: [{ entity, field, value: String(JSON.stringify(value)).slice(0, 50) }],
    reason: 'a year from 1970 and a month from 0 to 11',
  });
}

/** FINAL: the update must keep the stored value. FIELD_FINAL with the value it was given. */
export function checkFinal(stored: unknown, next: unknown, entity: string, field: string): void {
  if ((stored ?? null) === (next ?? null)) return;
  throw new AppError(AppErrorCode.FIELD_FINAL, {
    details: [{ entity, field, value: detailValue(next) }],
  });
}

/** The entity a request acts on: NOT_FOUND if there's none. */
export function existing<T>(item: T | null | undefined, entity: string, id: number): T {
  if (item == null) throw notFound(entity, id);
  return item;
}

/** NOT_FOUND for an entity by its id (or another field). */
export function notFound(entity: string, value: ErrorDetailValue, field = 'id'): AppError {
  return new AppError(AppErrorCode.NOT_FOUND, { details: [{ entity, field, value }] });
}

/** A reference to an entity that doesn't exist: REFERENCE_INVALID. */
export function referenceInvalid(
  entity: string,
  field: string,
  value: ErrorDetailValue,
  other: string,
): AppError {
  return new AppError(AppErrorCode.REFERENCE_INVALID, {
    details: [{ entity, field, value }, { entity: other }],
  });
}

/** UNIQUE: another row already has the value. DUPLICATE. */
export function duplicate(entity: string, field: string, value: ErrorDetailValue): AppError {
  return new AppError(AppErrorCode.DUPLICATE, { details: [{ entity, field, value }] });
}

/**
 * DATE_BEFORE_START: the dated value (`entity.field`) is before the start it can't precede
 * (`parent.parentField`, a creation date). Dates as `YYYY-MM-DD`.
 */
export function dateBeforeStart(
  entity: string,
  field: string,
  date: string,
  parent: string,
  start: string,
  parentField = 'creationDate',
): AppError {
  return new AppError(AppErrorCode.DATE_BEFORE_START, {
    details: [
      { entity, field, value: date },
      { entity: parent, field: parentField, value: start },
    ],
  });
}

/** DATE_BEFORE_START unless `date` (`entity.field`) is on or after `start` (`parent`'s creation date). */
export function checkNotBeforeStart(
  date: Date | string,
  entity: string,
  field: string,
  parent: string,
  start: Date | string,
): void {
  const day = typeof date === 'string' ? date : dateToISO(date);
  const startDay = typeof start === 'string' ? start : dateToISO(start);
  if (day < startDay) throw dateBeforeStart(entity, field, day, parent, startDay);
}

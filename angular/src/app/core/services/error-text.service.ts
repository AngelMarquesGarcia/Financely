import { Injectable } from '@angular/core';
import {
  AppError,
  AppErrorCode,
  type ErrorDetail,
  type ErrorDetailValue,
} from '@shared/error-codes';

/**
 * Text for every code, used when the error has no details to fill its template (below). A Record
 * over AppErrorCode, so a new code without text doesn't compile.
 */
const ERROR_MESSAGES: Record<AppErrorCode, string> = {
  [AppErrorCode.FIELD_REQUIRED]: 'A required field is empty.',
  [AppErrorCode.FIELD_INVALID]: 'A field has an invalid value.',
  [AppErrorCode.FIELDS_INCOMPLETE]: 'Some fields that go together are only partly set.',
  [AppErrorCode.FIELD_FINAL]: "A field that can't change was modified.",
  [AppErrorCode.REFERENCE_INVALID]: "Something this refers to doesn't exist.",
  [AppErrorCode.REFERENCE_CROSS_ACCOUNT]: "Items from different accounts can't be linked.",
  [AppErrorCode.DUPLICATE]: 'This item already exists.',
  [AppErrorCode.NOT_FOUND]: 'Not found.',
  [AppErrorCode.ID_INVALID]: 'An invalid id was sent.',
  [AppErrorCode.DEFAULT_DELETE]: "The default can't be deleted.",
  [AppErrorCode.DEFAULT_MISSING]: 'Something went wrong: a default is missing.',
  [AppErrorCode.SPLIT_SUM_MISMATCH]: "The parts don't add up to the total.",
  [AppErrorCode.DATE_BEFORE_START]:
    'A date is before the creation date of its account or envelope.',
  [AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST]:
    'An earlier month still has movements awaiting review. Confirm or cancel those first.',
  [AppErrorCode.MOVEMENT_NOT_TENTATIVE]: 'This movement is not awaiting review.',
  [AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES]:
    'This template already generated movements. Deactivate it instead of deleting.',
  [AppErrorCode.PERIODIC_DATE_FUTURE]: "The date can't be after the current month.",
  [AppErrorCode.PERIODIC_ALREADY_INSTANTIATED]: "This month's instance was already created.",
  [AppErrorCode.ENVELOPE_OVERFLOWS_TO_SELF]: 'An envelope cannot overflow into itself.',
  [AppErrorCode.ENVELOPE_STARTING_BALANCE_NOT_ZERO]:
    'A new envelope starts at 0: only the envelopes created with their account have a starting balance.',
  [AppErrorCode.ENVELOPE_DEFAULT_CAN_OVERFLOW]:
    "The default envelope can't have a savings cap or an overflow target.",
  [AppErrorCode.ENVELOPE_IN_USE]:
    'This envelope has movements or transfers. Merge it into another envelope instead.',
  [AppErrorCode.ENVELOPE_MERGE_INTO_SELF]: "An envelope can't be merged into itself.",
  [AppErrorCode.TRANSFER_SAME_ENVELOPE]: 'A transfer must be between two different envelopes.',
  [AppErrorCode.PERIODSUMMARY_NOT_FOUND]: 'Monthly summary not found.',
  [AppErrorCode.PERIODSUMMARY_ALREADY_EXISTS]: 'This month already has a summary.',
  [AppErrorCode.PERIODSUMMARY_PERIOD_EMPTY]:
    'This month has no movements or transfers to summarise.',
  [AppErrorCode.COMPOUND_TOO_FEW_CHILDREN]: 'A compound needs at least two movements.',
  [AppErrorCode.COMPOUND_CHILD_SPLIT]: 'A split movement cannot be part of a compound.',
  [AppErrorCode.COMPOUND_CHILD_PERIODIC]:
    'A generated periodic movement cannot be part of a compound.',
  [AppErrorCode.COMPOUND_CHILD_TENTATIVE]:
    'A movement awaiting review cannot be part of a compound.',
  [AppErrorCode.COMPOUND_CHILD_ALREADY_PARENTED]:
    'That movement already belongs to another compound.',
  [AppErrorCode.COMPOUND_CHILD_NOT_MEMBER]: 'That movement is not a member of this compound.',
  [AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE]:
    'A cancelable compound requires all its movements to share one envelope.',
  [AppErrorCode.COMPOUND_ANOMALY_CHILD_CONFLICT]:
    'A movement cannot be marked non-anomalous while its compound is anomalous.',
  [AppErrorCode.EXPORT_CONTAINS_TENTATIVE]:
    'This selection has movements awaiting review — confirm or cancel them before exporting.',
  [AppErrorCode.IMPORT_ACCOUNT_HAS_TENTATIVE]:
    'The target account has movements awaiting review — confirm or cancel them before importing.',
  [AppErrorCode.IMPORT_MISSING_COLUMNS]:
    'The CSV must have at least concept, quantity and date columns.',
  [AppErrorCode.BACKUP_FAILED]: 'The database backup could not be completed.',
  [AppErrorCode.RESTORE_INVALID_FILE]: "That file isn't a valid Financely backup.",
  [AppErrorCode.CONSTRAINT_VIOLATION]: 'Something went wrong: the database refused the change.',
  [AppErrorCode.INTEGRITY_CHECK_FAILED]:
    'Something went wrong: the data is in an unexpected state.',
  [AppErrorCode.UNKNOWN]: 'Something went wrong.',
};

const FALLBACK = 'Something went wrong.';

type Template = (details: ErrorDetail[], reason?: string) => string | null;

/**
 * Message templates for the codes whose errors carry details: one per code, so the same error always
 * reads the same (docs/functional/shared/error-handling.md, _Error details_). A template returns null when
 * the details it needs are missing (a foreign key's error names nothing); the code's text is used
 * then.
 */
const TEMPLATES: Partial<Record<AppErrorCode, Template>> = {
  [AppErrorCode.FIELD_REQUIRED]: ([d]) => (name(d) ? `${name(d)} is not set.` : null),
  [AppErrorCode.FIELD_INVALID]: ([d], reason) => {
    if (!name(d)) return null;
    if (d.value === undefined || reason === undefined) return `Invalid ${name(d)}.`;
    return `${name(d)} = ${show(d.value)} needs to be ${reason}.`;
  },
  [AppErrorCode.FIELDS_INCOMPLETE]: ([a, b]) =>
    name(a) && name(b) ? `${name(a)} is set while ${name(b)} is null.` : null,
  [AppErrorCode.FIELD_FINAL]: ([d]) => (name(d) ? `Attempted to modify ${name(d)}.` : null),
  [AppErrorCode.REFERENCE_INVALID]: ([d, other]) =>
    name(d) && d.value !== undefined && other?.entity
      ? `${name(d)} = ${show(d.value)} references no existing ${other.entity}.`
      : null,
  [AppErrorCode.REFERENCE_CROSS_ACCOUNT]: ([d, other]) =>
    d?.entity && other?.entity && d.value !== undefined && other.value !== undefined
      ? `${d.entity} from account ${show(d.value)} points to a ${other.entity} from account ${show(other.value)}.`
      : null,
  [AppErrorCode.DUPLICATE]: (details) => {
    const entity = details[0]?.entity;
    const fields = details.filter((d) => d.field !== undefined);
    if (!entity || fields.length === 0) return null;
    const parts = fields.map((d) =>
      d.value === undefined ? `the same ${d.field}` : `${d.field} = ${show(d.value)}`,
    );
    return `${entity} with ${parts.join(' and ')} already exists.`;
  },
  [AppErrorCode.NOT_FOUND]: ([d]) =>
    d?.entity && d.field && d.value !== undefined
      ? `${d.entity} with ${d.field} = ${show(d.value)} not found.`
      : null,
  [AppErrorCode.ID_INVALID]: ([d]) =>
    d?.entity
      ? `${d.entity} got an invalid id${d.value === undefined ? '' : ` ${show(d.value)}`}.`
      : null,
  [AppErrorCode.DEFAULT_DELETE]: ([d]) =>
    d?.entity ? `Attempted to delete the default ${d.entity}.` : null,
  [AppErrorCode.DEFAULT_MISSING]: ([d]) =>
    d?.entity ? `There is no default ${d.entity} (should never happen).` : null,
  [AppErrorCode.DATE_BEFORE_START]: ([d, start]) =>
    name(d) && d.value != null && name(start) && start.value != null
      ? `${name(d)} (${String(d.value)}) is before ${name(start)} (${String(start.value)}).`
      : null,
  [AppErrorCode.ENVELOPE_STARTING_BALANCE_NOT_ZERO]: ([d]) =>
    d?.value != null ? `A new envelope must start at 0, got ${show(d.value)}.` : null,
  [AppErrorCode.ENVELOPE_IN_USE]: ([d], reason) =>
    d?.value != null
      ? `Envelope ${show(d.value)} is used by ${reason ?? 'movements or transfers'}. Merge it instead.`
      : null,
  [AppErrorCode.ENVELOPE_MERGE_INTO_SELF]: ([d]) =>
    d?.value != null ? `Envelope ${show(d.value)} can't be merged into itself.` : null,
  [AppErrorCode.ENVELOPE_OVERFLOWS_TO_SELF]: ([d]) =>
    d?.value != null ? `Envelope ${show(d.value)} can't overflow into itself.` : null,
  [AppErrorCode.ENVELOPE_DEFAULT_CAN_OVERFLOW]: ([envelope, d]) =>
    envelope?.value != null && d?.field
      ? `Default envelope ${show(envelope.value)} can't have ${d.field} set.`
      : null,
  [AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST]: ([d, tentative]) =>
    d?.value != null && tentative?.value != null
      ? `Movement ${show(tentative.value)} is still tentative, in a month before ${String(d.value)}.`
      : null,
  [AppErrorCode.MOVEMENT_NOT_TENTATIVE]: ([d]) =>
    d?.value != null ? `Movement ${show(d.value)} isn't tentative.` : null,
  [AppErrorCode.COMPOUND_CHILD_ALREADY_PARENTED]: ([child, parent]) =>
    child?.value != null && parent?.value != null
      ? `Movement ${show(child.value)} already belongs to compound ${show(parent.value)}.`
      : null,
  [AppErrorCode.COMPOUND_CHILD_SPLIT]: ([d]) =>
    d?.value != null ? `Movement ${show(d.value)} is split, so it can't be in a compound.` : null,
  [AppErrorCode.COMPOUND_CHILD_PERIODIC]: ([d]) =>
    d?.value != null
      ? `Movement ${show(d.value)} is a periodic instance, so it can't be in a compound.`
      : null,
  [AppErrorCode.COMPOUND_CHILD_TENTATIVE]: ([d]) =>
    d?.value != null
      ? `Movement ${show(d.value)} is tentative, so it can't be in a compound.`
      : null,
  [AppErrorCode.COMPOUND_CHILD_NOT_MEMBER]: ([child, compound]) =>
    child?.value != null && compound?.value != null
      ? `Movement ${show(child.value)} isn't in compound ${show(compound.value)}.`
      : null,
  [AppErrorCode.COMPOUND_TOO_FEW_CHILDREN]: ([d], reason) => {
    if (reason === undefined) return null;
    const compound = d?.value != null ? `Compound ${show(d.value)}` : 'The compound';
    return `${compound} would have ${reason} ${reason === '1' ? 'child' : 'children'}; it needs at least 2.`;
  },
  [AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE]: ([d, ...envelopes]) => {
    const ids = envelopes.filter((e) => e.value != null).map((e) => show(e.value!));
    if (ids.length === 0) return null;
    const compound =
      d?.value != null ? `Cancelable compound ${show(d.value)}` : 'A cancelable compound';
    return `${compound} spans envelopes ${ids.join(', ')}.`;
  },
  [AppErrorCode.COMPOUND_ANOMALY_CHILD_CONFLICT]: ([compound, child]) =>
    compound?.value != null && child?.value != null
      ? `Child ${show(child.value)} of anomalous compound ${show(compound.value)} isn't anomalous.`
      : null,
  [AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES]: ([d], reason) =>
    d?.value != null && reason !== undefined
      ? `Periodic movement ${show(d.value)} has ${reason} ${reason === '1' ? 'instance' : 'instances'}: deactivate it instead.`
      : null,
  [AppErrorCode.PERIODIC_ALREADY_INSTANTIATED]: ([d]) =>
    d?.value != null
      ? `Periodic movement ${show(d.value)} already has this month's instance.`
      : null,
  [AppErrorCode.PERIODIC_DATE_FUTURE]: ([d, date]) =>
    d?.value != null && date?.value != null
      ? `Periodic movement ${show(d.value)} can't be instantiated on ${String(date.value)}: it's after the current month.`
      : null,
  [AppErrorCode.TRANSFER_SAME_ENVELOPE]: ([d]) =>
    d?.value != null ? `A transfer can't go from envelope ${show(d.value)} to itself.` : null,
  [AppErrorCode.SPLIT_SUM_MISMATCH]: ([owner, total], reason) =>
    owner?.entity &&
    owner.value !== undefined &&
    total?.field &&
    total.value !== undefined &&
    reason !== undefined
      ? `${owner.entity} ${show(owner.value)} has ${total.field} = ${show(total.value)}, but its parts add up to ${reason}.`
      : null,
};

/** A detail's `Entity.field`, or null when it names neither. */
function name(d: ErrorDetail | undefined): string | null {
  if (!d || (d.entity === undefined && d.field === undefined)) return null;
  return [d.entity, d.field].filter((part) => part !== undefined).join('.');
}

/** A value as the message shows it: text in quotes, the rest as is. */
function show(value: ErrorDetailValue): string {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}

/** Readable text for backend errors (AppErrorCode). The seam where translations will go. */
@Injectable({ providedIn: 'root' })
export class ErrorTextService {
  /** Text for a code, without details. */
  text(code: AppErrorCode): string {
    return ERROR_MESSAGES[code] ?? FALLBACK;
  }

  /**
   * Text for anything caught: an AppError's template filled with its details (or its code's text if
   * it has none), or the generic text for anything else.
   */
  describe(error: unknown): string {
    if (!(error instanceof AppError)) return FALLBACK;
    const template = TEMPLATES[error.code];
    return template?.(error.details, error.reason) ?? this.text(error.code);
  }
}

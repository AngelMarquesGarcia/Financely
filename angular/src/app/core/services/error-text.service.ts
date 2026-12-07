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
  [AppErrorCode.MOVEMENT_NAME_REQUIRED]: 'Movement name cannot be empty.',
  [AppErrorCode.MOVEMENT_AMOUNT_INVALID]: 'Amount must be a positive whole number of cents.',
  [AppErrorCode.MOVEMENT_DATE_INVALID]: 'The movement date is invalid.',
  [AppErrorCode.MOVEMENT_CATEGORY_REQUIRED]: 'A valid category must be selected.',
  [AppErrorCode.MOVEMENT_ENVELOPE_REQUIRED]: 'A valid envelope must be selected.',
  [AppErrorCode.MOVEMENT_PREVIOUS_MONTH_TENTATIVE]:
    'A previous month still has movements awaiting review. Confirm or cancel those first.',
  [AppErrorCode.MOVEMENT_NOT_TENTATIVE]: 'This movement is not awaiting review.',
  [AppErrorCode.MOVEMENT_SPLIT_SUM_MISMATCH]:
    'The amounts assigned to each envelope must add up to the movement total.',
  [AppErrorCode.MOVEMENT_SPLIT_AMOUNT_INVALID]:
    'Each envelope share must be a positive whole number of cents.',
  [AppErrorCode.MOVEMENT_SPLIT_ENVELOPE_INVALID]: 'A split references an invalid envelope.',
  [AppErrorCode.PERIODIC_NAME_REQUIRED]: 'Periodic movement name cannot be empty.',
  [AppErrorCode.PERIODIC_NAME_DUPLICATE]: 'A periodic movement with this name already exists.',
  [AppErrorCode.PERIODIC_AMOUNT_INVALID]: 'Amount must be a positive whole number of cents.',
  [AppErrorCode.PERIODIC_DAY_INVALID]: 'Day of month must be between 1 and 31.',
  [AppErrorCode.PERIODIC_ACCOUNT_REQUIRED]: 'A valid account must be selected.',
  [AppErrorCode.PERIODIC_CATEGORY_REQUIRED]: 'A valid category must be selected.',
  [AppErrorCode.PERIODIC_ENVELOPE_REQUIRED]: 'A valid envelope must be selected.',
  [AppErrorCode.PERIODIC_NOT_FOUND]: 'Periodic movement not found.',
  [AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES]:
    'This template already generated movements. Deactivate it instead of deleting.',
  [AppErrorCode.PERIODIC_DATE_FUTURE]: 'The date cannot be in the future.',
  [AppErrorCode.PERIODIC_ALREADY_INSTANTIATED]: "This month's instance was already created.",
  [AppErrorCode.CATEGORY_NAME_REQUIRED]: 'Category name cannot be empty.',
  [AppErrorCode.CATEGORY_DELETE_DEFAULT]: 'Cannot delete the default category.',
  [AppErrorCode.CATEGORY_NO_DEFAULT]: 'Set a default category before deleting any category.',
  [AppErrorCode.CATEGORY_NOT_FOUND]: 'Category not found.',
  [AppErrorCode.ACCOUNT_NAME_REQUIRED]: 'Account name cannot be empty.',
  [AppErrorCode.ACCOUNT_DELETE_DEFAULT]: 'Cannot delete the default account.',
  [AppErrorCode.ENVELOPE_NAME_REQUIRED]: 'Envelope name cannot be empty.',
  [AppErrorCode.ENVELOPE_ACCOUNT_REQUIRED]: 'An envelope must belong to an account.',
  [AppErrorCode.ENVELOPE_UPDATE_DEFAULT]:
    'Only the budget and savings cap of the default envelope can be changed. Use "Set as default" to change which envelope is the default.',
  [AppErrorCode.ENVELOPE_DELETE_DEFAULT]: 'Cannot delete the default envelope.',
  [AppErrorCode.ENVELOPE_ACCOUNT_NO_DEFAULT]:
    'Set a default envelope for this account before deleting.',
  [AppErrorCode.ENVELOPE_NOT_FOUND]: 'Envelope not found.',
  [AppErrorCode.ENVELOPE_BUDGET_NEGATIVE]: 'Budget cannot be negative.',
  [AppErrorCode.ENVELOPE_MAXSAVINGS_NEGATIVE]: 'Max savings cannot be negative.',
  [AppErrorCode.ENVELOPE_OVERFLOWS_TO_SELF]: 'An envelope cannot overflow into itself.',
  [AppErrorCode.TRANSFER_SAME_ENVELOPE]: 'A transfer must be between two different envelopes.',
  [AppErrorCode.TRANSFER_AMOUNT_INVALID]:
    'Transfer amount must be a positive whole number of cents.',
  [AppErrorCode.TRANSFER_CROSS_ACCOUNT]:
    'Transfers are only allowed between envelopes of the same account.',
  [AppErrorCode.TRANSFER_DATE_INVALID]: 'The transfer date is invalid.',
  [AppErrorCode.TRANSFER_NOT_FOUND]: 'Transfer not found.',
  [AppErrorCode.ACCOUNT_NOT_FOUND]: 'Account not found.',
  [AppErrorCode.MOVEMENT_NOT_FOUND]: 'Movement not found.',
  [AppErrorCode.PERIODSUMMARY_NOT_FOUND]: 'Monthly summary not found.',
  [AppErrorCode.PERIODSUMMARY_ALREADY_EXISTS]: 'This month already has a summary.',
  [AppErrorCode.PERIODSUMMARY_PERIOD_EMPTY]:
    'This month has no movements or transfers to summarise.',
  [AppErrorCode.TAG_TYPE_REQUIRED]: 'Tag type cannot be empty.',
  [AppErrorCode.TAG_NAME_REQUIRED]: 'Tag name cannot be empty.',
  [AppErrorCode.TAG_NOT_FOUND]: 'Tag not found.',
  [AppErrorCode.COMPOUND_NAME_REQUIRED]: 'Compound name cannot be empty.',
  [AppErrorCode.COMPOUND_NOT_FOUND]: 'Compound movement not found.',
  [AppErrorCode.COMPOUND_TOO_FEW_CHILDREN]: 'A compound needs at least two movements.',
  [AppErrorCode.COMPOUND_CROSS_ACCOUNT]:
    'All movements in a compound must belong to the same account.',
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
  [AppErrorCode.COMPOUND_OWNER_MONTH_INVALID]:
    'The owner month must be one of the months its movements fall in.',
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
 * reads the same (docs/functional/error-handling.md, _Error details_). A template returns null when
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

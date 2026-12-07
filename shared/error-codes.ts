export const AppErrorCode = {
  // Generic: one code per family of rules, the entity and field in the details
  // (docs/functional/rules.md, Rules inventory). Replacing the specific codes below, entity by entity.
  FIELD_REQUIRED: 'FIELD_REQUIRED',
  FIELD_INVALID: 'FIELD_INVALID',
  FIELDS_INCOMPLETE: 'FIELDS_INCOMPLETE',
  FIELD_FINAL: 'FIELD_FINAL',
  REFERENCE_INVALID: 'REFERENCE_INVALID',
  REFERENCE_CROSS_ACCOUNT: 'REFERENCE_CROSS_ACCOUNT',
  DUPLICATE: 'DUPLICATE',
  NOT_FOUND: 'NOT_FOUND',
  ID_INVALID: 'ID_INVALID',
  DEFAULT_DELETE: 'DEFAULT_DELETE',
  DEFAULT_MISSING: 'DEFAULT_MISSING',
  SPLIT_SUM_MISMATCH: 'SPLIT_SUM_MISMATCH',
  // Specific
  MOVEMENT_NAME_REQUIRED: 'MOVEMENT_NAME_REQUIRED',
  MOVEMENT_AMOUNT_INVALID: 'MOVEMENT_AMOUNT_INVALID',
  MOVEMENT_DATE_INVALID: 'MOVEMENT_DATE_INVALID',
  MOVEMENT_CATEGORY_REQUIRED: 'MOVEMENT_CATEGORY_REQUIRED',
  MOVEMENT_ENVELOPE_REQUIRED: 'MOVEMENT_ENVELOPE_REQUIRED',
  MOVEMENT_PREVIOUS_MONTH_TENTATIVE: 'MOVEMENT_PREVIOUS_MONTH_TENTATIVE',
  MOVEMENT_NOT_TENTATIVE: 'MOVEMENT_NOT_TENTATIVE',
  MOVEMENT_SPLIT_SUM_MISMATCH: 'MOVEMENT_SPLIT_SUM_MISMATCH',
  MOVEMENT_SPLIT_AMOUNT_INVALID: 'MOVEMENT_SPLIT_AMOUNT_INVALID',
  MOVEMENT_SPLIT_ENVELOPE_INVALID: 'MOVEMENT_SPLIT_ENVELOPE_INVALID',
  PERIODIC_NAME_REQUIRED: 'PERIODIC_NAME_REQUIRED',
  PERIODIC_NAME_DUPLICATE: 'PERIODIC_NAME_DUPLICATE',
  PERIODIC_AMOUNT_INVALID: 'PERIODIC_AMOUNT_INVALID',
  PERIODIC_DAY_INVALID: 'PERIODIC_DAY_INVALID',
  PERIODIC_ACCOUNT_REQUIRED: 'PERIODIC_ACCOUNT_REQUIRED',
  PERIODIC_CATEGORY_REQUIRED: 'PERIODIC_CATEGORY_REQUIRED',
  PERIODIC_ENVELOPE_REQUIRED: 'PERIODIC_ENVELOPE_REQUIRED',
  PERIODIC_NOT_FOUND: 'PERIODIC_NOT_FOUND',
  PERIODIC_DELETE_HAS_INSTANCES: 'PERIODIC_DELETE_HAS_INSTANCES',
  PERIODIC_DATE_FUTURE: 'PERIODIC_DATE_FUTURE',
  PERIODIC_ALREADY_INSTANTIATED: 'PERIODIC_ALREADY_INSTANTIATED',
  COMPOUND_NAME_REQUIRED: 'COMPOUND_NAME_REQUIRED',
  COMPOUND_NOT_FOUND: 'COMPOUND_NOT_FOUND',
  COMPOUND_TOO_FEW_CHILDREN: 'COMPOUND_TOO_FEW_CHILDREN',
  COMPOUND_CROSS_ACCOUNT: 'COMPOUND_CROSS_ACCOUNT',
  COMPOUND_CHILD_SPLIT: 'COMPOUND_CHILD_SPLIT',
  COMPOUND_CHILD_PERIODIC: 'COMPOUND_CHILD_PERIODIC',
  COMPOUND_CHILD_TENTATIVE: 'COMPOUND_CHILD_TENTATIVE',
  COMPOUND_CHILD_ALREADY_PARENTED: 'COMPOUND_CHILD_ALREADY_PARENTED',
  COMPOUND_CHILD_NOT_MEMBER: 'COMPOUND_CHILD_NOT_MEMBER',
  COMPOUND_CANCELABLE_MULTI_ENVELOPE: 'COMPOUND_CANCELABLE_MULTI_ENVELOPE',
  COMPOUND_OWNER_MONTH_INVALID: 'COMPOUND_OWNER_MONTH_INVALID',
  COMPOUND_ANOMALY_CHILD_CONFLICT: 'COMPOUND_ANOMALY_CHILD_CONFLICT',
  CATEGORY_NAME_REQUIRED: 'CATEGORY_NAME_REQUIRED',
  CATEGORY_DELETE_DEFAULT: 'CATEGORY_DELETE_DEFAULT',
  CATEGORY_NO_DEFAULT: 'CATEGORY_NO_DEFAULT',
  CATEGORY_NOT_FOUND: 'CATEGORY_NOT_FOUND',
  ACCOUNT_NAME_REQUIRED: 'ACCOUNT_NAME_REQUIRED',
  ACCOUNT_DELETE_DEFAULT: 'ACCOUNT_DELETE_DEFAULT',
  ENVELOPE_NAME_REQUIRED: 'ENVELOPE_NAME_REQUIRED',
  ENVELOPE_ACCOUNT_REQUIRED: 'ENVELOPE_ACCOUNT_REQUIRED',
  ENVELOPE_UPDATE_DEFAULT: 'ENVELOPE_UPDATE_DEFAULT',
  ENVELOPE_DELETE_DEFAULT: 'ENVELOPE_DELETE_DEFAULT',
  ENVELOPE_ACCOUNT_NO_DEFAULT: 'ENVELOPE_ACCOUNT_NO_DEFAULT',
  ENVELOPE_NOT_FOUND: 'ENVELOPE_NOT_FOUND',
  ENVELOPE_BUDGET_NEGATIVE: 'ENVELOPE_BUDGET_NEGATIVE',
  ENVELOPE_MAXSAVINGS_NEGATIVE: 'ENVELOPE_MAXSAVINGS_NEGATIVE',
  ENVELOPE_OVERFLOWS_TO_SELF: 'ENVELOPE_OVERFLOWS_TO_SELF',
  TRANSFER_SAME_ENVELOPE: 'TRANSFER_SAME_ENVELOPE',
  TRANSFER_AMOUNT_INVALID: 'TRANSFER_AMOUNT_INVALID',
  TRANSFER_CROSS_ACCOUNT: 'TRANSFER_CROSS_ACCOUNT',
  TRANSFER_DATE_INVALID: 'TRANSFER_DATE_INVALID',
  TRANSFER_NOT_FOUND: 'TRANSFER_NOT_FOUND',
  ACCOUNT_NOT_FOUND: 'ACCOUNT_NOT_FOUND',
  PERIODSUMMARY_NOT_FOUND: 'PERIODSUMMARY_NOT_FOUND',
  MOVEMENT_NOT_FOUND: 'MOVEMENT_NOT_FOUND',
  PERIODSUMMARY_ALREADY_EXISTS: 'PERIODSUMMARY_ALREADY_EXISTS',
  PERIODSUMMARY_PERIOD_EMPTY: 'PERIODSUMMARY_PERIOD_EMPTY',
  TAG_TYPE_REQUIRED: 'TAG_TYPE_REQUIRED',
  TAG_NAME_REQUIRED: 'TAG_NAME_REQUIRED',
  TAG_NOT_FOUND: 'TAG_NOT_FOUND',
  // Import / export / backup
  EXPORT_CONTAINS_TENTATIVE: 'EXPORT_CONTAINS_TENTATIVE',
  IMPORT_ACCOUNT_HAS_TENTATIVE: 'IMPORT_ACCOUNT_HAS_TENTATIVE',
  IMPORT_MISSING_COLUMNS: 'IMPORT_MISSING_COLUMNS',
  BACKUP_FAILED: 'BACKUP_FAILED',
  RESTORE_INVALID_FILE: 'RESTORE_INVALID_FILE',
  CONSTRAINT_VIOLATION: 'CONSTRAINT_VIOLATION',
  INTEGRITY_CHECK_FAILED: 'INTEGRITY_CHECK_FAILED',
  UNKNOWN: 'UNKNOWN',
} as const;

export type AppErrorCode = (typeof AppErrorCode)[keyof typeof AppErrorCode];

/**
 * How serious a failure is, which also picks how it's shown by default (the notification type) and
 * the level the backend logs it at (SEVERITY_LOG_LEVEL in logging.ts). `warning`: the user did
 * something the data refuses and can fix it (a duplicate name, pending tentatives, a bad file).
 * `error`: the code is wrong, the frontend's (a request it shouldn't have sent) or the backend's (a
 * failure). See the faults in docs/functional/logging.md (_Fault_).
 */
export type ErrorSeverity = 'warning' | 'error';

/**
 * Default severity of each code; a throw can override it. A Record over every code, so adding a code
 * without a severity doesn't compile. It follows the code's fault (user → warning; frontend, backend
 * → error), given in docs/functional/rules.md (_Rules inventory_).
 */
export const ERROR_SEVERITY: Record<AppErrorCode, ErrorSeverity> = {
  FIELD_REQUIRED: 'error',
  FIELD_INVALID: 'error',
  FIELDS_INCOMPLETE: 'error',
  FIELD_FINAL: 'error',
  REFERENCE_INVALID: 'error',
  REFERENCE_CROSS_ACCOUNT: 'error',
  DUPLICATE: 'warning',
  NOT_FOUND: 'error',
  ID_INVALID: 'error',
  DEFAULT_DELETE: 'error',
  DEFAULT_MISSING: 'error',
  SPLIT_SUM_MISMATCH: 'error',
  MOVEMENT_NAME_REQUIRED: 'error',
  MOVEMENT_AMOUNT_INVALID: 'error',
  MOVEMENT_DATE_INVALID: 'error',
  MOVEMENT_CATEGORY_REQUIRED: 'error',
  MOVEMENT_ENVELOPE_REQUIRED: 'error',
  MOVEMENT_PREVIOUS_MONTH_TENTATIVE: 'warning',
  MOVEMENT_NOT_TENTATIVE: 'error',
  MOVEMENT_SPLIT_SUM_MISMATCH: 'error',
  MOVEMENT_SPLIT_AMOUNT_INVALID: 'error',
  MOVEMENT_SPLIT_ENVELOPE_INVALID: 'error',
  PERIODIC_NAME_REQUIRED: 'error',
  PERIODIC_NAME_DUPLICATE: 'warning',
  PERIODIC_AMOUNT_INVALID: 'error',
  PERIODIC_DAY_INVALID: 'error',
  PERIODIC_ACCOUNT_REQUIRED: 'error',
  PERIODIC_CATEGORY_REQUIRED: 'error',
  PERIODIC_ENVELOPE_REQUIRED: 'error',
  PERIODIC_NOT_FOUND: 'error',
  PERIODIC_DELETE_HAS_INSTANCES: 'warning',
  PERIODIC_DATE_FUTURE: 'error',
  PERIODIC_ALREADY_INSTANTIATED: 'error',
  COMPOUND_NAME_REQUIRED: 'error',
  COMPOUND_NOT_FOUND: 'error',
  COMPOUND_TOO_FEW_CHILDREN: 'error',
  COMPOUND_CROSS_ACCOUNT: 'error',
  COMPOUND_CHILD_SPLIT: 'error',
  COMPOUND_CHILD_PERIODIC: 'error',
  COMPOUND_CHILD_TENTATIVE: 'error',
  COMPOUND_CHILD_ALREADY_PARENTED: 'error',
  COMPOUND_CHILD_NOT_MEMBER: 'error',
  COMPOUND_CANCELABLE_MULTI_ENVELOPE: 'error',
  COMPOUND_OWNER_MONTH_INVALID: 'error',
  COMPOUND_ANOMALY_CHILD_CONFLICT: 'error',
  CATEGORY_NAME_REQUIRED: 'error',
  CATEGORY_DELETE_DEFAULT: 'error',
  CATEGORY_NO_DEFAULT: 'error',
  CATEGORY_NOT_FOUND: 'error',
  ACCOUNT_NAME_REQUIRED: 'error',
  ACCOUNT_DELETE_DEFAULT: 'error',
  ENVELOPE_NAME_REQUIRED: 'error',
  ENVELOPE_ACCOUNT_REQUIRED: 'error',
  ENVELOPE_UPDATE_DEFAULT: 'error',
  ENVELOPE_DELETE_DEFAULT: 'error',
  ENVELOPE_ACCOUNT_NO_DEFAULT: 'error',
  ENVELOPE_NOT_FOUND: 'error',
  ENVELOPE_BUDGET_NEGATIVE: 'error',
  ENVELOPE_MAXSAVINGS_NEGATIVE: 'error',
  ENVELOPE_OVERFLOWS_TO_SELF: 'error',
  TRANSFER_SAME_ENVELOPE: 'error',
  TRANSFER_AMOUNT_INVALID: 'error',
  TRANSFER_CROSS_ACCOUNT: 'error',
  TRANSFER_DATE_INVALID: 'error',
  TRANSFER_NOT_FOUND: 'error',
  ACCOUNT_NOT_FOUND: 'error',
  PERIODSUMMARY_NOT_FOUND: 'error',
  MOVEMENT_NOT_FOUND: 'error',
  PERIODSUMMARY_ALREADY_EXISTS: 'error',
  PERIODSUMMARY_PERIOD_EMPTY: 'error',
  TAG_TYPE_REQUIRED: 'error',
  TAG_NAME_REQUIRED: 'error',
  TAG_NOT_FOUND: 'error',
  EXPORT_CONTAINS_TENTATIVE: 'warning',
  IMPORT_ACCOUNT_HAS_TENTATIVE: 'warning',
  IMPORT_MISSING_COLUMNS: 'warning',
  BACKUP_FAILED: 'error',
  RESTORE_INVALID_FILE: 'warning',
  CONSTRAINT_VIOLATION: 'error',
  INTEGRITY_CHECK_FAILED: 'error',
  UNKNOWN: 'error',
};

/** A value in an error's details. Plain values only: they cross IPC. */
export type ErrorDetailValue = string | number | boolean | null;

/**
 * What an error is about: an entity, one of its fields, the value it had; each part optional. Built
 * into the message the user sees by the frontend, from the code's template
 * (docs/functional/error-handling.md, _Error details_).
 */
export interface ErrorDetail {
  entity?: string;
  field?: string;
  value?: ErrorDetailValue;
}

export interface AppErrorOptions {
  /** Overrides the code's default severity (ERROR_SEVERITY) for this throw. */
  severity?: ErrorSeverity;
  /** The error we caught and turned into this code (the standard Error option). Logged with it. */
  cause?: unknown;
  /**
   * What our own check found, for the log: mostly ids and counts, no movement names or notes. Goes
   * after the code in Error.message. Generic codes (INTEGRITY_CHECK_FAILED) always carry one.
   */
  message?: string;
  /** What the error is about. Crosses to the renderer, and goes in Error.message (so in the log). */
  details?: ErrorDetail[];
  /** Why, where the code's message needs it (FIELD_INVALID: what the value needs to be). */
  reason?: string;
}

/**
 * The error services throw for anything expected. Its message is the code, then its details and
 * reason, then the message option (`FIELD_FINAL Movement.accountId=2: movement 12`). Code, severity,
 * details and reason cross to the renderer, which rebuilds the AppError from them (ElectronService);
 * cause and message stay in the main process, in its log.
 */
export class AppError extends Error {
  readonly severity: ErrorSeverity;
  readonly details: ErrorDetail[];
  readonly reason?: string;

  constructor(
    public readonly code: AppErrorCode,
    options: AppErrorOptions = {},
  ) {
    const about = describeDetails(options.details ?? [], options.reason);
    const head = about ? `${code} ${about}` : code;
    super(
      options.message ? `${head}: ${options.message}` : head,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = 'AppError';
    this.severity = options.severity ?? ERROR_SEVERITY[code];
    this.details = options.details ?? [];
    if (options.reason !== undefined) this.reason = options.reason;
  }
}

/** Details and reason as one line for the log: `Movement.accountId=2, Movement.id=12 (reason)`. */
export function describeDetails(details: ErrorDetail[], reason?: string): string {
  const parts = details.map((d) => {
    const name = [d.entity, d.field].filter((part) => part !== undefined).join('.');
    if (d.value === undefined) return name;
    const value = typeof d.value === 'string' ? JSON.stringify(d.value) : String(d.value);
    return name ? `${name}=${value}` : value;
  });
  const text = parts.join(', ');
  if (reason === undefined) return text;
  return text ? `${text} (${reason})` : `(${reason})`;
}

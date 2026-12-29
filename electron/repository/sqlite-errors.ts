import { AppError, AppErrorCode, type ErrorDetail } from '@shared/error-codes';
import { tables } from '../constants';

/**
 * Turns the errors SQLite raises when it refuses a write into AppErrors, so a rule the database
 * enforces arrives with the same code and details as when a service checks it
 * (docs/functional/backend/rules-enforcement.md, _Mapping its errors to codes_):
 *
 * - A trigger's `RAISE` text, or a named `CHECK`'s name, is `CODE:Entity.field` (or `CODE`, or
 *   `CODE:Entity`): that code, with the entity and field as its detail.
 * - `NOT NULL` → FIELD_REQUIRED and `UNIQUE` (or a primary key) → DUPLICATE, with the columns from
 *   SQLite's message as details.
 * - A foreign key → REFERENCE_INVALID, with no details: SQLite doesn't say which.
 * - Any other constraint error, or a trigger or `CHECK` that doesn't follow the form →
 *   CONSTRAINT_VIOLATION.
 *
 * The SQLite error is kept as the cause, so the log has its message. Anything that isn't a
 * constraint error gives null.
 */
export function fromSqliteError(e: unknown): AppError | null {
  const sqliteCode = (e as { code?: unknown } | null)?.code;
  if (typeof sqliteCode !== 'string' || !sqliteCode.startsWith('SQLITE_CONSTRAINT')) return null;
  const message = e instanceof Error ? e.message : '';
  const options = (details: ErrorDetail[] = []) => ({ cause: e, details });

  switch (sqliteCode) {
    case 'SQLITE_CONSTRAINT_TRIGGER':
    case 'SQLITE_CONSTRAINT_CHECK': {
      const coded = parseCoded(message.replace(/^CHECK constraint failed: /, ''));
      if (coded) return new AppError(coded.code, options(coded.details));
      break;
    }
    case 'SQLITE_CONSTRAINT_NOTNULL':
      return new AppError(AppErrorCode.FIELD_REQUIRED, options(columns(message)));
    case 'SQLITE_CONSTRAINT_UNIQUE':
    case 'SQLITE_CONSTRAINT_PRIMARYKEY':
      return new AppError(AppErrorCode.DUPLICATE, options(columns(message)));
    case 'SQLITE_CONSTRAINT_FOREIGNKEY':
      return new AppError(AppErrorCode.REFERENCE_INVALID, options());
  }
  return new AppError(AppErrorCode.CONSTRAINT_VIOLATION, options());
}

const CODES = new Set<string>(Object.values(AppErrorCode));

/** `CODE`, `CODE:Entity` or `CODE:Entity.field`, where CODE is one of ours. */
function parseCoded(text: string): { code: AppErrorCode; details: ErrorDetail[] } | null {
  const match = /^([A-Z][A-Z_]*)(?::([A-Za-z]+)(?:\.([A-Za-z]+))?)?$/.exec(text.trim());
  if (!match || !CODES.has(match[1])) return null;
  const [, code, entity, field] = match;
  const detail: ErrorDetail = {};
  if (entity !== undefined) detail.entity = entity;
  if (field !== undefined) detail.field = field;
  return { code: code as AppErrorCode, details: entity === undefined ? [] : [detail] };
}

/** The domain entity each table's rows are. A junction table counts as its owner's field. */
const ENTITY: Record<string, string> = {
  [tables.accounts]: 'Account',
  [tables.envelopes]: 'Envelope',
  [tables.categories]: 'Category',
  [tables.defaults]: 'Defaults',
  [tables.movements]: 'Movement',
  [tables.compoundMovements]: 'CompoundMovement',
  [tables.transfers]: 'Transfer',
  [tables.tags]: 'Tag',
  [tables.periodicMovements]: 'PeriodicMovement',
  [tables.periodSummaries]: 'PeriodSummary',
  [tables.movementEnvelopes]: 'Movement',
  [tables.periodicMovementEnvelopes]: 'PeriodicMovement',
  [tables.movementTags]: 'MovementTag',
  [tables.periodicMovementTags]: 'PeriodicMovementTag',
};

/** Columns whose field isn't just the column in camelCase, by table or by `table.column`. */
const FIELD: Record<string, string> = {
  [tables.movementEnvelopes]: 'envelopeIdMap',
  [tables.periodicMovementEnvelopes]: 'envelopeIdMap',
  // Computed from is_default (docs/functional/backend/rules-enforcement.md, _Defaults_).
  [`${tables.envelopes}.default_for`]: 'isDefault',
  // A year and a month stored as two columns, one YearMonth field; a compound's can also be 'yearly'.
  [`${tables.compoundMovements}.owner_year`]: 'ownerMonth',
  [`${tables.compoundMovements}.is_yearly`]: 'ownerMonth',
  [`${tables.periodicMovements}.start_year`]: 'startMonth',
  [`${tables.periodicMovements}.last_created_year`]: 'lastCreatedMonth',
};

/**
 * The `table.column` list at the end of a NOT NULL or UNIQUE message (`UNIQUE constraint failed:
 * tags.type, tags.name`), as `Entity.field` details. A unique index on an expression is reported by
 * its name instead (`index 'uq_period_summary_key'`): no details then.
 */
function columns(message: string): ErrorDetail[] {
  const list = message.slice(message.indexOf(':') + 1).trim();
  const details: ErrorDetail[] = [];
  for (const item of list.split(',')) {
    const match = /^([a-z_]+)\.([A-Za-z_]+)$/.exec(item.trim());
    if (!match) continue;
    const [, table, column] = match;
    details.push({
      entity: ENTITY[table] ?? table,
      field: FIELD[`${table}.${column}`] ?? FIELD[table] ?? camelCase(column),
    });
  }
  // A junction table's columns all map to the same field: keep it once.
  return details.filter(
    (d, i) => details.findIndex((o) => o.entity === d.entity && o.field === d.field) === i,
  );
}

function camelCase(column: string): string {
  return column.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

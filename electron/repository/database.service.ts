import { app } from 'electron';
import path from 'path';

import Database from 'better-sqlite3';
import {
  AccountSchema,
  CategorySchema,
  CompoundMovementSchema,
  DefaultsSchema,
  EnvelopeSchema,
  MovementEnvelopeSchema,
  MovementSchema,
  MovementTagSchema,
  PeriodicMovementEnvelopeSchema,
  PeriodicMovementSchema,
  PeriodicMovementTagSchema,
  PeriodSummarySchema,
  TagSchema,
  TransferSchema,
  WriteFlagsSchema,
} from './schema';
import { DEFAULT_ENVELOPE_NAME, tables } from '../constants';
import { firstInstanceSql } from './date-utils';
import { AppError, AppErrorCode } from '@shared/error-codes';

export class DatabaseService {
  private static instance: DatabaseService;

  private readonly SCHEMA_VERSION = 1;

  /** Single long-lived connection. Every repository captures this handle at module load, so it must
   *  never be reopened — `restore()` copies data in-place (ATTACH) rather than swapping the file. */
  readonly db: InstanceType<typeof Database>;

  /** Data tables in FK dependency order (parents → children); reversed for deletes. Excludes `meta`. */
  private get dataTablesParentFirst(): string[] {
    return this.schemas.map(([table]) => table);
  }

  /**
   * Called with the SQL of every statement run (better-sqlite3's `verbose` option); main.ts sets it
   * to log them at debug. Read on each call, since the connection opens at module load, before
   * main.ts runs. Keeps this layer free of the logger.
   */
  static onStatement: ((sql: string) => void) | null = null;

  private constructor() {
    this.db = new Database(path.join(app.getPath('userData'), 'electron_database.db'), {
      verbose: (sql) => DatabaseService.onStatement?.(String(sql)),
    });
  }

  static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  /**
   * Runs `fn` in one transaction: committed if it returns, rolled back if it throws. A transaction
   * opened inside it (a repository's own) becomes a savepoint, so the outer one still decides.
   * `fn` must be synchronous: better-sqlite3 transactions can't span an `await` (it throws if `fn`
   * returns a promise). The IPC wrapper runs every request in one (docs/functional/backend/rules-enforcement.md,
   * _Transactions_).
   */
  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  /**
   * Runs on every app start. Idempotent and non-destructive: creates any missing tables/indexes and
   * seeds the minimal defaults the app needs to function, preserving existing data. Populating the app
   * with demo data (and wiping it) is now explicit and front-triggered via `createExampleData()` /
   * `dropAllTables()`.
   */
  migrate(): void {
    this.ensureSchema();
  }

  /** Every data table and its columns, parents first (the order they're created in). */
  private readonly schemas: [string, string][] = [
    [tables.accounts, AccountSchema],
    [tables.tags, TagSchema],
    [tables.envelopes, EnvelopeSchema],
    [tables.categories, CategorySchema],
    [tables.defaults, DefaultsSchema],
    [tables.periodicMovements, PeriodicMovementSchema],
    [tables.periodicMovementEnvelopes, PeriodicMovementEnvelopeSchema],
    // compound_movements before movements (movements.parent_id references it).
    [tables.compoundMovements, CompoundMovementSchema],
    [tables.movements, MovementSchema],
    [tables.movementEnvelopes, MovementEnvelopeSchema],
    [tables.transfers, TransferSchema],
    [tables.movementTags, MovementTagSchema],
    [tables.periodicMovementTags, PeriodicMovementTagSchema],
    [tables.periodSummaries, PeriodSummarySchema],
    [tables.writeFlags, WriteFlagsSchema],
  ];

  /** Creates tables/indexes if absent and seeds the minimal bootstrap defaults. Data-preserving. */
  private ensureSchema(): void {
    //#region Create Tables (idempotent — FK dependency order: parent → child → junction)
    this.db
      .prepare(`CREATE TABLE IF NOT EXISTS ${tables.metadata} (key TEXT PRIMARY KEY, value TEXT)`)
      .run();
    for (const [table, schema] of this.schemas) {
      this.db.prepare(`CREATE TABLE IF NOT EXISTS ${table} (${schema})`).run();
    }
    this.checkTablesMatchSchema();

    // Per-envelope allocation lookups (listing an envelope's movements joins on envelope_id).
    this.db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_movement_envelopes_envelope ON ${tables.movementEnvelopes}(envelope_id)`,
      )
      .run();
    this.db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_periodic_movement_envelopes_envelope ON ${tables.periodicMovementEnvelopes}(envelope_id)`,
      )
      .run();
    // Compound membership lookups (listing a compound's children filters on parent_id).
    this.db
      .prepare(`CREATE INDEX IF NOT EXISTS idx_movements_parent ON ${tables.movements}(parent_id)`)
      .run();

    // Logical key of a period summary. COALESCE(envelope_id, -1) because SQLite treats NULLs as
    // distinct in a plain UNIQUE, which would let duplicate account-level rows (null envelope) slip in.
    this.db
      .prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS uq_period_summary_key
           ON ${tables.periodSummaries}(account_id, COALESCE(envelope_id, -1), year, month)`,
      )
      .run();
    //#endregion

    // A tag's links: the cascades when the tag is deleted.
    this.db
      .prepare(`CREATE INDEX IF NOT EXISTS idx_movement_tags_tag ON ${tables.movementTags}(tag_id)`)
      .run();
    this.db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_periodic_movement_tags_tag ON ${tables.periodicMovementTags}(tag_id)`,
      )
      .run();
    // A category's movements: the foreign key check when it's deleted, and moving them to the default.
    this.db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_movements_category ON ${tables.movements}(category_id)`,
      )
      .run();
    // The envelopes overflowing into one: the foreign key (SET NULL) when it's deleted.
    this.db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_envelopes_overflows_to ON ${tables.envelopes}(overflows_to)`,
      )
      .run();
    // The tentative suffix check (an account's movements before a date), and an account's movements.
    this.db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_movements_account_date ON ${tables.movements}(account_id, date)`,
      )
      .run();
    // An envelope's transfers, either way (a MULTI-INDEX OR), and the cascades when it's deleted.
    for (const column of ['from_envelope_id', 'to_envelope_id']) {
      this.db
        .prepare(
          `CREATE INDEX IF NOT EXISTS idx_transfers_${column.replace('_id', '')} ON ${tables.transfers}(${column})`,
        )
        .run();
    }
    // A template's instances: the foreign key check when it's deleted (NO ACTION), counting and
    // listing them.
    this.db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_movements_template ON ${tables.movements}(template_id)`,
      )
      .run();
    // An account's envelopes: listing them, and the cascade when the account is deleted.
    this.db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_envelopes_account ON ${tables.envelopes}(account_id)`,
      )
      .run();

    //#region Defaults (docs/functional/backend/rules-enforcement.md, _Defaults_)
    // At most one default envelope per account: only the default has a default_for, and NULLs don't
    // clash. The accounts' foreign key to it is the "at least one".
    this.db
      .prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS uq_envelope_default_for ON ${tables.envelopes}(default_for)`,
      )
      .run();
    //#endregion

    this.createTriggers();
    this.ensureBootstrapRows();

    //#region Handle Schema version
    const row = this.db
      .prepare(`SELECT value FROM ${tables.metadata} WHERE key = 'schema_version'`)
      .get() as { value: string } | undefined;
    const currentSchemaVersion = row ? parseInt(row.value) : 0;

    if (currentSchemaVersion < this.SCHEMA_VERSION) {
      this.db
        .prepare(
          `INSERT OR REPLACE INTO ${tables.metadata} (key, value) VALUES ('schema_version', '${this.SCHEMA_VERSION}')`,
        )
        .run();
    }
    //#endregion
  }

  /**
   * The rules the database enforces with triggers (docs/functional/backend/rules-enforcement.md, _Per code_).
   * Each RAISE text is `CODE:Entity.field`, which sqlite-errors.ts maps back to the AppError. The
   * `guard_delete_` ones refuse deleting a row; restore drops them while it replaces every row.
   */
  private createTriggers(): void {
    const trigger = (name: string, body: string) =>
      this.db.prepare(`CREATE TRIGGER IF NOT EXISTS ${name} ${body}`).run();

    trigger(
      'final_movement_account_id',
      `BEFORE UPDATE OF account_id ON ${tables.movements}
       WHEN NEW.account_id IS NOT OLD.account_id
       BEGIN SELECT RAISE(ABORT, 'FIELD_FINAL:Movement.accountId'); END`,
    );

    // Movement (docs/functional/backend/rules.md, Movement). isTentative never goes back to 1.
    trigger(
      'movement_not_tentative',
      `BEFORE UPDATE OF is_tentative ON ${tables.movements}
       WHEN OLD.is_tentative = 0 AND NEW.is_tentative = 1
       BEGIN SELECT RAISE(ABORT, 'MOVEMENT_NOT_TENTATIVE:Movement.isTentative'); END`,
    );
    // Tentatives form a suffix per account: a confirmed movement can't come in a month after one with
    // a tentative.
    const tentativeNotLast = `
       WHEN NEW.is_tentative = 0 AND EXISTS (SELECT 1 FROM ${tables.movements}
         WHERE account_id = NEW.account_id AND date < date(NEW.date, 'start of month')
           AND is_tentative = 1 AND id IS NOT NEW.id)
       BEGIN SELECT RAISE(ABORT, 'MOVEMENT_TENTATIVE_NOT_LAST:Movement.date'); END`;
    trigger(
      'movement_tentative_not_last_insert',
      `BEFORE INSERT ON ${tables.movements} ${tentativeNotLast}`,
    );
    trigger(
      'movement_tentative_not_last_update',
      `BEFORE UPDATE OF date, is_tentative ON ${tables.movements} ${tentativeNotLast}`,
    );
    // Each allocation's envelope in the movement's account (a missing one is the foreign key's).
    const allocationCrossAccount = `
       WHEN EXISTS (SELECT 1 FROM ${tables.envelopes} e, ${tables.movements} m
         WHERE e.id = NEW.envelope_id AND m.id = NEW.movement_id AND e.account_id IS NOT m.account_id)
       BEGIN SELECT RAISE(ABORT, 'REFERENCE_CROSS_ACCOUNT:Movement.envelopeIdMap'); END`;
    trigger(
      'movement_envelope_cross_account_insert',
      `BEFORE INSERT ON ${tables.movementEnvelopes} ${allocationCrossAccount}`,
    );
    trigger(
      'movement_envelope_cross_account_update',
      `BEFORE UPDATE OF envelope_id, movement_id ON ${tables.movementEnvelopes} ${allocationCrossAccount}`,
    );

    // Compound movement (docs/functional/backend/rules.md, Compound movement, and Movement's parentId).
    trigger(
      'final_compound_movement_account_id',
      `BEFORE UPDATE OF account_id ON ${tables.compoundMovements}
       WHEN NEW.account_id IS NOT OLD.account_id
       BEGIN SELECT RAISE(ABORT, 'FIELD_FINAL:CompoundMovement.accountId'); END`,
    );
    // From one compound straight to another (none → one and one → none are fine).
    trigger(
      'compound_child_already_parented',
      `BEFORE UPDATE OF parent_id ON ${tables.movements}
       WHEN OLD.parent_id IS NOT NULL AND NEW.parent_id IS NOT NULL
         AND NEW.parent_id IS NOT OLD.parent_id
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_CHILD_ALREADY_PARENTED:Movement.parentId'); END`,
    );
    // The compound in the movement's account (a missing one is the foreign key's).
    const parentCrossAccount = `
       WHEN NEW.parent_id IS NOT NULL AND EXISTS (SELECT 1 FROM ${tables.compoundMovements}
         WHERE id = NEW.parent_id AND account_id IS NOT NEW.account_id)
       BEGIN SELECT RAISE(ABORT, 'REFERENCE_CROSS_ACCOUNT:Movement.parentId'); END`;
    trigger(
      'movement_parent_cross_account_insert',
      `BEFORE INSERT ON ${tables.movements} ${parentCrossAccount}`,
    );
    trigger(
      'movement_parent_cross_account_update',
      `BEFORE UPDATE OF parent_id ON ${tables.movements} ${parentCrossAccount}`,
    );
    // A child has one allocation. "At least one" is a set rule (the repository's), so these refuse a
    // second: joining with more than one, or adding one to a child that has one (inserted, or an
    // allocation moved to it).
    trigger(
      'compound_child_split_parent',
      `BEFORE UPDATE OF parent_id ON ${tables.movements}
       WHEN NEW.parent_id IS NOT NULL
         AND (SELECT COUNT(*) FROM ${tables.movementEnvelopes} WHERE movement_id = NEW.id) > 1
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_CHILD_SPLIT:Movement.parentId'); END`,
    );
    trigger(
      'compound_child_split_allocation',
      `BEFORE INSERT ON ${tables.movementEnvelopes}
       WHEN (SELECT parent_id FROM ${tables.movements} WHERE id = NEW.movement_id) IS NOT NULL
         AND EXISTS (SELECT 1 FROM ${tables.movementEnvelopes} WHERE movement_id = NEW.movement_id)
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_CHILD_SPLIT:Movement.envelopeIdMap'); END`,
    );
    trigger(
      'compound_child_split_allocation_update',
      `BEFORE UPDATE OF movement_id ON ${tables.movementEnvelopes}
       WHEN NEW.movement_id IS NOT OLD.movement_id
         AND (SELECT parent_id FROM ${tables.movements} WHERE id = NEW.movement_id) IS NOT NULL
         AND EXISTS (SELECT 1 FROM ${tables.movementEnvelopes} WHERE movement_id = NEW.movement_id)
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_CHILD_SPLIT:Movement.envelopeIdMap'); END`,
    );
    // A cancelable compound's children share one envelope: an allocation written for a child
    // (inserted or updated), a movement joining, the compound becoming cancelable. The update lets
    // the envelope merge through: it repoints every allocation of an envelope one row at a time, so
    // the children differ halfway through.
    const cancelableAllocation = `EXISTS (SELECT 1 FROM ${tables.movements} m
           JOIN ${tables.compoundMovements} c ON c.id = m.parent_id
           JOIN ${tables.movements} sibling ON sibling.parent_id = c.id AND sibling.id <> m.id
           JOIN ${tables.movementEnvelopes} a ON a.movement_id = sibling.id
         WHERE m.id = NEW.movement_id AND c.is_cancelable = 1 AND a.envelope_id <> NEW.envelope_id)`;
    trigger(
      'compound_cancelable_allocation',
      `BEFORE INSERT ON ${tables.movementEnvelopes}
       WHEN ${cancelableAllocation}
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_CANCELABLE_MULTI_ENVELOPE:Movement.envelopeIdMap'); END`,
    );
    trigger(
      'compound_cancelable_allocation_update',
      `BEFORE UPDATE OF envelope_id, movement_id ON ${tables.movementEnvelopes}
       WHEN NOT EXISTS (SELECT 1 FROM ${tables.writeFlags} WHERE name = 'merge') AND ${cancelableAllocation}
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_CANCELABLE_MULTI_ENVELOPE:Movement.envelopeIdMap'); END`,
    );
    trigger(
      'compound_cancelable_parent',
      `BEFORE UPDATE OF parent_id ON ${tables.movements}
       WHEN NEW.parent_id IS NOT NULL
         AND (SELECT is_cancelable FROM ${tables.compoundMovements} WHERE id = NEW.parent_id) = 1
         AND EXISTS (SELECT 1 FROM ${tables.movements} sibling
           JOIN ${tables.movementEnvelopes} a ON a.movement_id = sibling.id
           WHERE sibling.parent_id = NEW.parent_id AND sibling.id <> NEW.id
             AND a.envelope_id NOT IN
               (SELECT envelope_id FROM ${tables.movementEnvelopes} WHERE movement_id = NEW.id))
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_CANCELABLE_MULTI_ENVELOPE:Movement.parentId'); END`,
    );
    trigger(
      'compound_cancelable_compound',
      `BEFORE UPDATE OF is_cancelable ON ${tables.compoundMovements}
       WHEN NEW.is_cancelable = 1 AND (SELECT COUNT(DISTINCT a.envelope_id)
           FROM ${tables.movements} m JOIN ${tables.movementEnvelopes} a ON a.movement_id = m.id
           WHERE m.parent_id = NEW.id) > 1
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_CANCELABLE_MULTI_ENVELOPE:CompoundMovement.isCancelable'); END`,
    );
    // Every child of an anomalous compound is anomalous: on the child (joining, or un-flagged) and on
    // the compound (flagged while a child isn't). Children are marked first (writing order).
    const childNotAnomalous = `
       WHEN NEW.parent_id IS NOT NULL AND NEW.is_anomalous = 0
         AND (SELECT is_anomalous FROM ${tables.compoundMovements} WHERE id = NEW.parent_id) = 1
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_ANOMALY_CHILD_CONFLICT:Movement.isAnomalous'); END`;
    trigger(
      'compound_anomaly_child_insert',
      `BEFORE INSERT ON ${tables.movements} ${childNotAnomalous}`,
    );
    trigger(
      'compound_anomaly_child_update',
      `BEFORE UPDATE OF is_anomalous, parent_id ON ${tables.movements} ${childNotAnomalous}`,
    );
    trigger(
      'compound_anomaly_compound',
      `BEFORE UPDATE OF is_anomalous ON ${tables.compoundMovements}
       WHEN NEW.is_anomalous = 1 AND EXISTS (SELECT 1 FROM ${tables.movements}
         WHERE parent_id = NEW.id AND is_anomalous = 0)
       BEGIN SELECT RAISE(ABORT, 'COMPOUND_ANOMALY_CHILD_CONFLICT:CompoundMovement.isAnomalous'); END`,
    );

    // Periodic movement (docs/functional/backend/rules.md, Periodic movement, and Movement's templateId).
    trigger(
      'final_periodic_movement_account_id',
      `BEFORE UPDATE OF account_id ON ${tables.periodicMovements}
       WHEN NEW.account_id IS NOT OLD.account_id
       BEGIN SELECT RAISE(ABORT, 'FIELD_FINAL:PeriodicMovement.accountId'); END`,
    );
    // Its foreign key is NO ACTION, so nothing writes it after the insert.
    trigger(
      'final_movement_template_id',
      `BEFORE UPDATE OF template_id ON ${tables.movements}
       WHEN NEW.template_id IS NOT OLD.template_id
       BEGIN SELECT RAISE(ABORT, 'FIELD_FINAL:Movement.templateId'); END`,
    );
    // Each allocation's envelope in the template's account (a missing one is the foreign key's).
    const periodicAllocationCrossAccount = `
       WHEN EXISTS (SELECT 1 FROM ${tables.envelopes} e, ${tables.periodicMovements} p
         WHERE e.id = NEW.envelope_id AND p.id = NEW.periodic_movement_id
           AND e.account_id IS NOT p.account_id)
       BEGIN SELECT RAISE(ABORT, 'REFERENCE_CROSS_ACCOUNT:PeriodicMovement.envelopeIdMap'); END`;
    trigger(
      'periodic_movement_envelope_cross_account_insert',
      `BEFORE INSERT ON ${tables.periodicMovementEnvelopes} ${periodicAllocationCrossAccount}`,
    );
    trigger(
      'periodic_movement_envelope_cross_account_update',
      `BEFORE UPDATE OF envelope_id, periodic_movement_id ON ${tables.periodicMovementEnvelopes}
       ${periodicAllocationCrossAccount}`,
    );
    // An instance is never dated after the current month (decision 5): one created by hand can be
    // any day of it; generated ones are never later. Insert only: an instance's date is the user's
    // to edit afterwards.
    trigger(
      'periodic_date_future',
      `BEFORE INSERT ON ${tables.movements}
       WHEN NEW.template_id IS NOT NULL
         AND NEW.date >= date('now', 'localtime', 'start of month', '+1 month')
       BEGIN SELECT RAISE(ABORT, 'PERIODIC_DATE_FUTURE:Movement.date'); END`,
    );

    // Envelope (docs/functional/backend/rules.md, Envelope).
    trigger(
      'final_envelope_account_id',
      `BEFORE UPDATE OF account_id ON ${tables.envelopes}
       WHEN NEW.account_id IS NOT OLD.account_id
       BEGIN SELECT RAISE(ABORT, 'FIELD_FINAL:Envelope.accountId'); END`,
    );
    // Starting balances are FINAL (the account's and its envelopes' add up, checked at create). The
    // envelope merge adds A's to B's, through its flag.
    trigger(
      'final_account_starting_balance',
      `BEFORE UPDATE OF starting_balance ON ${tables.accounts}
       WHEN NEW.starting_balance IS NOT OLD.starting_balance
       BEGIN SELECT RAISE(ABORT, 'FIELD_FINAL:Account.startingBalance'); END`,
    );
    trigger(
      'final_envelope_starting_balance',
      `BEFORE UPDATE OF starting_balance ON ${tables.envelopes}
       WHEN NEW.starting_balance IS NOT OLD.starting_balance AND NOT EXISTS (SELECT 1 FROM ${tables.writeFlags} WHERE name = 'merge')
       BEGIN SELECT RAISE(ABORT, 'FIELD_FINAL:Envelope.startingBalance'); END`,
    );
    trigger(
      'envelope_overflows_to_self',
      `BEFORE UPDATE OF overflows_to ON ${tables.envelopes}
       WHEN NEW.overflows_to = NEW.id
       BEGIN SELECT RAISE(ABORT, 'ENVELOPE_OVERFLOWS_TO_SELF:Envelope.overflowsTo'); END`,
    );
    // The target in another account (a missing one is the foreign key's).
    const overflowsCrossAccount = `
       WHEN NEW.overflows_to IS NOT NULL AND EXISTS (SELECT 1 FROM ${tables.envelopes}
         WHERE id = NEW.overflows_to AND account_id IS NOT NEW.account_id)
       BEGIN SELECT RAISE(ABORT, 'REFERENCE_CROSS_ACCOUNT:Envelope.overflowsTo'); END`;
    trigger(
      'envelope_overflows_cross_account_insert',
      `BEFORE INSERT ON ${tables.envelopes} ${overflowsCrossAccount}`,
    );
    trigger(
      'envelope_overflows_cross_account_update',
      `BEFORE UPDATE OF overflows_to ON ${tables.envelopes} ${overflowsCrossAccount}`,
    );

    // Transfer (docs/functional/backend/rules.md, Transfer): never updated, so every column is FINAL. The
    // envelope merge repoints the envelopes, through its flag.
    const transferFields: [string, string][] = [
      ['from_envelope_id', 'fromEnvelopeId'],
      ['to_envelope_id', 'toEnvelopeId'],
      ['account_id', 'accountId'],
      ['quantity_cents', 'quantityCents'],
      ['date', 'date'],
      ['is_auto', 'isAuto'],
      ['notes', 'notes'],
    ];
    for (const [column, field] of transferFields) {
      const merging = column.endsWith('_envelope_id')
        ? ` AND NOT EXISTS (SELECT 1 FROM ${tables.writeFlags} WHERE name = 'merge')`
        : '';
      trigger(
        `final_transfer_${column}`,
        `BEFORE UPDATE OF ${column} ON ${tables.transfers}
         WHEN NEW.${column} IS NOT OLD.${column}${merging}
         BEGIN SELECT RAISE(ABORT, 'FIELD_FINAL:Transfer.${field}'); END`,
      );
    }
    // Both envelopes in the transfer's account (a missing one is the foreign key's).
    for (const [column, field] of transferFields.slice(0, 2)) {
      const body = `
         WHEN EXISTS (SELECT 1 FROM ${tables.envelopes}
           WHERE id = NEW.${column} AND account_id IS NOT NEW.account_id)
         BEGIN SELECT RAISE(ABORT, 'REFERENCE_CROSS_ACCOUNT:Transfer.${field}'); END`;
      trigger(
        `transfer_${column}_cross_account_insert`,
        `BEFORE INSERT ON ${tables.transfers} ${body}`,
      );
      trigger(
        `transfer_${column}_cross_account_update`,
        `BEFORE UPDATE OF ${column}, account_id ON ${tables.transfers} ${body}`,
      );
    }

    this.createStartDateTriggers(trigger);

    // Defaults. The foreign keys refuse the same deletes; these give the code.
    trigger(
      'guard_delete_defaults',
      `BEFORE DELETE ON ${tables.defaults}
       BEGIN SELECT RAISE(ABORT, 'DEFAULT_MISSING'); END`,
    );
    trigger(
      'guard_delete_default_account',
      `BEFORE DELETE ON ${tables.accounts}
       WHEN OLD.id = (SELECT account_id FROM ${tables.defaults})
       BEGIN SELECT RAISE(ABORT, 'DEFAULT_DELETE:Account'); END`,
    );
    trigger(
      'guard_delete_default_category',
      `BEFORE DELETE ON ${tables.categories}
       WHEN OLD.id = (SELECT category_id FROM ${tables.defaults})
       BEGIN SELECT RAISE(ABORT, 'DEFAULT_DELETE:Category'); END`,
    );
    // A template with instances (the foreign key refuses it too; this gives the code).
    trigger(
      'guard_delete_periodic_with_instances',
      `BEFORE DELETE ON ${tables.periodicMovements}
       WHEN EXISTS (SELECT 1 FROM ${tables.movements} WHERE template_id = OLD.id)
       BEGIN SELECT RAISE(ABORT, 'PERIODIC_DELETE_HAS_INSTANCES:PeriodicMovement'); END`,
    );
    // Unless the account is going too (its delete cascades to its envelopes).
    trigger(
      'guard_delete_default_envelope',
      `BEFORE DELETE ON ${tables.envelopes}
       WHEN OLD.is_default = 1 AND EXISTS (SELECT 1 FROM ${tables.accounts} WHERE id = OLD.account_id)
       BEGIN SELECT RAISE(ABORT, 'DEFAULT_DELETE:Envelope'); END`,
    );
    // One in use is merged instead (the foreign keys refuse it too; this gives the code). Unless the
    // account is going too: its delete takes the movements' allocations and the transfers with it.
    trigger(
      'guard_delete_envelope_in_use',
      `BEFORE DELETE ON ${tables.envelopes}
       WHEN EXISTS (SELECT 1 FROM ${tables.accounts} WHERE id = OLD.account_id)
         AND (EXISTS (SELECT 1 FROM ${tables.movementEnvelopes} WHERE envelope_id = OLD.id)
           OR EXISTS (SELECT 1 FROM ${tables.periodicMovementEnvelopes} WHERE envelope_id = OLD.id)
           OR EXISTS (SELECT 1 FROM ${tables.transfers}
             WHERE from_envelope_id = OLD.id OR to_envelope_id = OLD.id))
       BEGIN SELECT RAISE(ABORT, 'ENVELOPE_IN_USE:Envelope.id'); END`,
    );
  }

  /**
   * DATE_BEFORE_START (docs/functional/backend/rules.md): nothing is dated before the creation date of its
   * account or of its envelopes; an envelope isn't created before its account. An account's
   * creation date is only bounded by its envelopes': they bound everything dated in them (every
   * movement, transfer and periodic movement has at least one envelope). Moving a creation date
   * earlier is always allowed (except an envelope's, past its account's).
   */
  private createStartDateTriggers(trigger: (name: string, body: string) => void): void {
    const account = (id: string) =>
      `(SELECT creation_date FROM ${tables.accounts} WHERE id = ${id})`;
    const envelope = (id: string) =>
      `(SELECT creation_date FROM ${tables.envelopes} WHERE id = ${id})`;
    // A trigger runs before the CHECKs: an invalid value is left to its FIELD_INVALID.
    const valid = (column: string) => `date(${column}) IS ${column}`;

    // Envelope: not before its account's; not moved past anything dated in it.
    const envelopeBeforeAccount = `
       WHEN ${valid('NEW.creation_date')} AND NEW.creation_date < ${account('NEW.account_id')}
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:Envelope.creationDate'); END`;
    trigger(
      'envelope_before_account_insert',
      `BEFORE INSERT ON ${tables.envelopes} ${envelopeBeforeAccount}`,
    );
    trigger(
      'envelope_before_account_update',
      `BEFORE UPDATE OF creation_date ON ${tables.envelopes} ${envelopeBeforeAccount}`,
    );
    trigger(
      'envelope_creation_after_use',
      `BEFORE UPDATE OF creation_date ON ${tables.envelopes}
       WHEN ${valid('NEW.creation_date')} AND NEW.creation_date > OLD.creation_date AND (
         EXISTS (SELECT 1 FROM ${tables.movementEnvelopes} a
           JOIN ${tables.movements} m ON m.id = a.movement_id
           WHERE a.envelope_id = NEW.id AND m.date < NEW.creation_date)
         OR EXISTS (SELECT 1 FROM ${tables.transfers}
           WHERE (from_envelope_id = NEW.id OR to_envelope_id = NEW.id)
             AND date < NEW.creation_date)
         OR EXISTS (SELECT 1 FROM ${tables.periodicMovementEnvelopes} a
           JOIN ${tables.periodicMovements} p ON p.id = a.periodic_movement_id
           WHERE a.envelope_id = NEW.id AND ${firstInstanceSql('p')} < NEW.creation_date))
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:Envelope.creationDate'); END`,
    );
    // Account: not moved past its envelopes' (and so past anything dated in them).
    trigger(
      'account_creation_after_envelopes',
      `BEFORE UPDATE OF creation_date ON ${tables.accounts}
       WHEN ${valid('NEW.creation_date')} AND EXISTS (SELECT 1 FROM ${tables.envelopes}
         WHERE account_id = NEW.id AND creation_date < NEW.creation_date)
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:Account.creationDate'); END`,
    );

    // Movement: not before its account's, nor its envelopes' (its allocations).
    trigger(
      'movement_before_start_insert',
      `BEFORE INSERT ON ${tables.movements}
       WHEN ${valid('NEW.date')} AND NEW.date < ${account('NEW.account_id')}
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:Movement.date'); END`,
    );
    trigger(
      'movement_before_start_update',
      `BEFORE UPDATE OF date, account_id ON ${tables.movements}
       WHEN ${valid('NEW.date')} AND (NEW.date < ${account('NEW.account_id')}
         OR EXISTS (SELECT 1 FROM ${tables.movementEnvelopes} a
           JOIN ${tables.envelopes} e ON e.id = a.envelope_id
           WHERE a.movement_id = NEW.id AND e.creation_date > NEW.date))
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:Movement.date'); END`,
    );
    const allocationBeforeStart = `
       WHEN (SELECT date FROM ${tables.movements} WHERE id = NEW.movement_id)
         < ${envelope('NEW.envelope_id')}
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:Movement.date'); END`;
    trigger(
      'movement_envelope_before_start_insert',
      `BEFORE INSERT ON ${tables.movementEnvelopes} ${allocationBeforeStart}`,
    );
    trigger(
      'movement_envelope_before_start_update',
      `BEFORE UPDATE OF envelope_id, movement_id ON ${tables.movementEnvelopes}
       ${allocationBeforeStart}`,
    );

    // Transfer: not before either envelope's. Updated only by the merge (repointing an envelope).
    const transferBeforeStart = `
       WHEN ${valid('NEW.date')} AND (NEW.date < ${envelope('NEW.from_envelope_id')}
         OR NEW.date < ${envelope('NEW.to_envelope_id')})
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:Transfer.date'); END`;
    trigger(
      'transfer_before_start_insert',
      `BEFORE INSERT ON ${tables.transfers} ${transferBeforeStart}`,
    );
    trigger(
      'transfer_before_start_update',
      `BEFORE UPDATE OF from_envelope_id, to_envelope_id, date ON ${tables.transfers}
       ${transferBeforeStart}`,
    );

    // Periodic movement: its first instance not before its account's, nor its envelopes' (so
    // generating it never meets the movement's triggers above). A year before 1970 is its CHECK's.
    trigger(
      'periodic_movement_before_start_insert',
      `BEFORE INSERT ON ${tables.periodicMovements}
       WHEN NEW.start_year >= 1970 AND ${firstInstanceSql('NEW')} < ${account('NEW.account_id')}
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:PeriodicMovement.startMonth'); END`,
    );
    trigger(
      'periodic_movement_before_start_update',
      `BEFORE UPDATE OF start_year, start_month, day_of_month, account_id
         ON ${tables.periodicMovements}
       WHEN NEW.start_year >= 1970 AND (${firstInstanceSql('NEW')} < ${account('NEW.account_id')}
         OR EXISTS (SELECT 1 FROM ${tables.periodicMovementEnvelopes} a
           JOIN ${tables.envelopes} e ON e.id = a.envelope_id
           WHERE a.periodic_movement_id = NEW.id AND e.creation_date > ${firstInstanceSql('NEW')}))
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:PeriodicMovement.startMonth'); END`,
    );
    const periodicAllocationBeforeStart = `
       WHEN (SELECT ${firstInstanceSql('p')} FROM ${tables.periodicMovements} p
           WHERE p.id = NEW.periodic_movement_id)
         < ${envelope('NEW.envelope_id')}
       BEGIN SELECT RAISE(ABORT, 'DATE_BEFORE_START:PeriodicMovement.startMonth'); END`;
    trigger(
      'periodic_movement_envelope_before_start_insert',
      `BEFORE INSERT ON ${tables.periodicMovementEnvelopes} ${periodicAllocationBeforeStart}`,
    );
    trigger(
      'periodic_movement_envelope_before_start_update',
      `BEFORE UPDATE OF envelope_id, periodic_movement_id ON ${tables.periodicMovementEnvelopes}
       ${periodicAllocationBeforeStart}`,
    );
  }

  /**
   * The rows the app needs on an empty database: the default account with its default envelope
   * (`Unassigned`), the default category (`Uncategorized`: the reassign-on-delete target and the
   * import fallback), and the `defaults` row naming them. One transaction: the account's foreign key
   * to its default envelope is checked at the COMMIT.
   */
  private ensureBootstrapRows(): void {
    if (this.db.prepare(`SELECT 1 FROM ${tables.defaults} WHERE id = 1`).get()) return;
    this.transaction(() => {
      const idOf = (table: string, name: string) =>
        (
          this.db.prepare(`SELECT id FROM ${table} WHERE name = ?`).get(name) as
            | { id: number }
            | undefined
        )?.id;

      let accountId = idOf(tables.accounts, 'Default');
      if (accountId === undefined) {
        accountId = Number(
          this.db
            .prepare(
              `INSERT INTO ${tables.accounts} (name, creation_date)
               VALUES ('Default', date('now', 'localtime'))`,
            )
            .run().lastInsertRowid,
        );
        this.db
          .prepare(
            `INSERT INTO ${tables.envelopes} (name, account_id, is_default, creation_date)
             VALUES (?, ?, 1, date('now', 'localtime'))`,
          )
          .run(DEFAULT_ENVELOPE_NAME, accountId);
      }
      this.db
        .prepare(`INSERT OR IGNORE INTO ${tables.categories} (name) VALUES ('Uncategorized')`)
        .run();
      const categoryId = idOf(tables.categories, 'Uncategorized')!;
      this.db
        .prepare(`INSERT INTO ${tables.defaults} (id, account_id, category_id) VALUES (1, ?, ?)`)
        .run(accountId, categoryId);
    });
  }

  /**
   * `CREATE TABLE IF NOT EXISTS` leaves an existing table as it is, so a database created before a
   * table changed keeps the old one (and would fail on the new indexes and triggers, or later on a
   * write). There are no migrations while the schema version stays 1 (electron/CLAUDE.md): this stops
   * the start with a clear message instead. SQLite keeps each table's CREATE statement as written,
   * without the IF NOT EXISTS.
   */
  private checkTablesMatchSchema(): void {
    for (const [table, schema] of this.schemas) {
      const row = this.db
        .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`)
        .get(table) as { sql: string } | undefined;
      if (row && row.sql !== `CREATE TABLE ${table} (${schema})`) {
        throw new Error(
          `The database's ${table} table is from an older schema. Delete the database ` +
            `(${this.db.name}) and start again: there are no migrations while the schema version is 1.`,
        );
      }
    }
  }

  /**
   * TESTING / MAINTENANCE ONLY. Drops every data table (the `meta` table is preserved so persisted
   * settings survive). Exposed over the `Database` IPC surface for the dev-only "delete all data"
   * action — never call this from normal app flows.
   */
  dropAllTables(): void {
    // Drop in reverse FK dependency order: junction → child → parent. In one transaction: an account
    // points at its default envelope, checked at the COMMIT, when both tables are gone.
    this.transaction(() => {
      for (const table of [...this.dataTablesParentFirst].reverse()) {
        this.db.prepare(`DROP TABLE IF EXISTS ${table}`).run();
      }
    });
  }

  /**
   * TESTING / MAINTENANCE ONLY. Ensures the schema exists, then seeds the sample/demo dataset (example
   * accounts, envelopes, categories, tags, movements and periodic templates). Exposed over the
   * `Database` IPC surface for the dev-only "seed example data" action.
   */
  createExampleData(): void {
    this.ensureSchema();
    this.seedExampleData();
  }

  /** Full-database backup to `destPath` via SQLite's online backup API (safe while the app runs). */
  backup(destPath: string): Promise<void> {
    return this.db.backup(destPath).then(() => undefined);
  }

  /**
   * Restores a full backup, replacing ALL current data (all-or-nothing; not a merge). The file is
   * validated first, then its contents are copied into the live connection in a single transaction via
   * ATTACH — the connection object is never swapped, so the handles the repositories cache stay valid.
   */
  restore(srcPath: string): void {
    this.validateBackupFile(srcPath);
    this.ensureSchema();

    const escaped = srcPath.replace(/'/g, "''");
    this.db.exec(`ATTACH DATABASE '${escaped}' AS backup`);
    try {
      this.db.transaction(() => {
        // The guards refuse deleting the defaults: every row is replaced here, so they go while it
        // runs (dropping a trigger is undone with the transaction if the restore fails).
        const guards = this.db
          .prepare(
            `SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'guard_delete_%'`,
          )
          .all() as { name: string }[];
        for (const { name } of guards) this.db.prepare(`DROP TRIGGER ${name}`).run();
        // Delete children-first, then copy parents-first, naming the columns (a computed one can't
        // be written).
        for (const table of [...this.dataTablesParentFirst].reverse()) {
          this.db.prepare(`DELETE FROM main.${table}`).run();
        }
        for (const table of this.dataTablesParentFirst) {
          const columns = (
            this.db.pragma(`main.table_xinfo(${table})`) as { name: string; hidden: number }[]
          )
            .filter((c) => c.hidden === 0)
            .map((c) => c.name)
            .join(', ');
          this.db
            .prepare(
              `INSERT INTO main.${table} (${columns}) SELECT ${columns} FROM backup.${table}`,
            )
            .run();
        }
        this.createTriggers();
      })();
    } finally {
      this.db.exec(`DETACH DATABASE backup`);
    }
  }

  /** Opens the candidate file read-only and checks it looks like one of our databases. */
  private validateBackupFile(srcPath: string): void {
    let probe: InstanceType<typeof Database> | undefined;
    try {
      probe = new Database(srcPath, { readonly: true, fileMustExist: true });
      const hasTable = (name: string) =>
        probe!
          .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`)
          .get(name) != undefined;
      if (!hasTable(tables.metadata) || !hasTable(tables.movements)) {
        throw new AppError(AppErrorCode.RESTORE_INVALID_FILE);
      }
    } catch (e) {
      if (e instanceof AppError) throw e;
      throw new AppError(AppErrorCode.RESTORE_INVALID_FILE);
    } finally {
      probe?.close();
    }
  }

  /** The sample dataset, used by `createExampleData()`. Inserts via raw SQL (bypasses service hooks),
   *  so period summaries must be built afterwards by the caller (`backfillPeriodSummaries`). */
  private seedExampleData(): void {
    const insertCat = this.db.prepare(
      `INSERT OR IGNORE INTO ${tables.categories} (name, color, emoji) VALUES (:name, :color, :emoji)`,
    );
    for (const cat of [
      { name: 'Salary', color: '#22c55e', emoji: '💼' },
      { name: 'Food', color: '#ef4444', emoji: '🍕' },
      { name: 'Transport', color: '#3b82f6', emoji: '🚗' },
      { name: 'Housing', color: '#22c55e', emoji: '🏠' },
      { name: 'Entertainment', color: '#8b5cf6', emoji: '🎬' },
      { name: 'Health', color: '#f97316', emoji: '💊' },
    ])
      insertCat.run(cat);

    const insertTag = this.db.prepare(
      `INSERT OR IGNORE INTO ${tables.tags} (type, name, color) VALUES (:type, :name, :color)`,
    );
    for (const tag of [
      { type: 'frequency', name: 'Recurring', color: '#22c55e' },
      { type: 'frequency', name: 'One-time', color: '#3b82f6' },
      { type: 'priority', name: 'Urgent', color: '#ef4444' },
      { type: 'priority', name: 'Low', color: '#94a3b8' },
    ])
      insertTag.run(tag);

    const defaultAccountId = (
      this.db.prepare(`SELECT account_id AS id FROM ${tables.defaults}`).get() as { id: number }
    ).id;

    // The data starts in April 2026: the default account (created today on a fresh database) and
    // its envelopes start then. Moving a creation date earlier is always allowed, the account first.
    const seedStart = '2026-04-01';
    this.db
      .prepare(`UPDATE ${tables.accounts} SET creation_date = min(creation_date, ?) WHERE id = ?`)
      .run(seedStart, defaultAccountId);
    this.db
      .prepare(
        `UPDATE ${tables.envelopes} SET creation_date = min(creation_date, ?) WHERE account_id = ?`,
      )
      .run(seedStart, defaultAccountId);
    const insertEnv = this.db.prepare(
      `INSERT OR IGNORE INTO ${tables.envelopes} (name, account_id, creation_date) VALUES (?, ?, ?)`,
    );
    insertEnv.run('Monthly Expenses', defaultAccountId, seedStart);
    insertEnv.run('Savings', defaultAccountId, seedStart);

    const catId = (name: string) =>
      (
        this.db.prepare(`SELECT id FROM ${tables.categories} WHERE name = ?`).get(name) as {
          id: number;
        }
      ).id;
    const envId = (name: string) =>
      (
        this.db.prepare(`SELECT id FROM ${tables.envelopes} WHERE name = ?`).get(name) as {
          id: number;
        }
      ).id;
    const tagId = (name: string) =>
      (
        this.db.prepare(`SELECT id FROM ${tables.tags} WHERE name = ?`).get(name) as {
          id: number;
        }
      ).id;

    const monthly = envId('Monthly Expenses');
    const savings = envId('Savings');
    const unassigned = envId('Unassigned');
    const recurring = tagId('Recurring');
    const oneTime = tagId('One-time');
    const urgent = tagId('Urgent');

    const insertMov = this.db.prepare(
      `INSERT INTO ${tables.movements} (account_id, name, concept, quantity_cents, isPositive, date, category_id, additional_notes)
       VALUES (:accountId, :name, :concept, :quantityCents, :isPositive, :date, :categoryId, :notes)`,
    );
    const insertMovEnv = this.db.prepare(
      `INSERT INTO ${tables.movementEnvelopes} (movement_id, envelope_id, amount_cents) VALUES (?, ?, ?)`,
    );
    const insertMovTag = this.db.prepare(
      `INSERT OR IGNORE INTO ${tables.movementTags} (movement_id, tag_id) VALUES (?, ?)`,
    );

    const addMov = (
      m: Parameters<typeof insertMov.run>[0],
      envelopes: Map<number, number>,
      tags: number[] = [],
    ) => {
      const id = Number(insertMov.run(m).lastInsertRowid);
      for (const [envId, amount] of envelopes) insertMovEnv.run(id, envId, amount);
      for (const t of tags) insertMovTag.run(id, t);
    };

    addMov(
      {
        accountId: defaultAccountId,
        name: 'April salary',
        concept: 'NOMINA ABRIL',
        quantityCents: 220000,
        isPositive: 1,
        date: '2026-04-28',
        categoryId: catId('Salary'),
        notes: null,
      },
      new Map([[savings, 220000]]),
      [recurring],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'April rent',
        concept: 'ALQUILER ABR',
        quantityCents: 80000,
        isPositive: 0,
        date: '2026-04-01',
        categoryId: catId('Housing'),
        notes: null,
      },
      new Map([[monthly, 80000]]),
      [recurring, urgent],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'Grocery run',
        concept: 'MERCADONA',
        quantityCents: 6700,
        isPositive: 0,
        date: '2026-04-04',
        categoryId: catId('Food'),
        notes: null,
      },
      new Map([[monthly, 6700]]),
      [recurring],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'Bus monthly pass',
        concept: null,
        quantityCents: 4000,
        isPositive: 0,
        date: '2026-04-02',
        categoryId: catId('Transport'),
        notes: null,
      },
      new Map([[monthly, 4000]]),
      [recurring],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'Cinema tickets',
        concept: 'CINESA',
        quantityCents: 2200,
        isPositive: 0,
        date: '2026-04-12',
        categoryId: catId('Entertainment'),
        notes: null,
      },
      new Map([[monthly, 2200]]),
      [oneTime],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'Pharmacy',
        concept: null,
        quantityCents: 1800,
        isPositive: 0,
        date: '2026-04-15',
        categoryId: catId('Health'),
        notes: 'Ibuprofen and vitamins',
      },
      new Map([[monthly, 1800]]),
      [oneTime],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'May salary',
        concept: 'NOMINA MAYO',
        quantityCents: 220000,
        isPositive: 1,
        date: '2026-05-28',
        categoryId: catId('Salary'),
        notes: null,
      },
      new Map([[savings, 220000]]),
      [recurring],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'May rent',
        concept: 'ALQUILER MAY',
        quantityCents: 80000,
        isPositive: 0,
        date: '2026-05-01',
        categoryId: catId('Housing'),
        notes: null,
      },
      new Map([[monthly, 80000]]),
      [recurring, urgent],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'Grocery run',
        concept: 'MERCADONA',
        quantityCents: 5400,
        isPositive: 0,
        date: '2026-05-06',
        categoryId: catId('Food'),
        notes: null,
      },
      new Map([[monthly, 5400]]),
      [recurring],
    );
    addMov(
      {
        accountId: defaultAccountId,
        name: 'Freelance payment',
        concept: null,
        quantityCents: 35000,
        isPositive: 1,
        date: '2026-05-10',
        categoryId: catId('Salary'),
        notes: 'Logo design project',
      },
      new Map([[unassigned, 35000]]),
      [oneTime],
    );

    // Seed periodic-movement templates. Cursor is left null and the start period is recent, so the
    // first frontend-triggered runDue generates a couple of tentative instances for the current month.
    const insertPeriodic = this.db.prepare(
      `INSERT OR IGNORE INTO ${tables.periodicMovements}
         (account_id, name, concept, quantity_cents, isPositive, day_of_month, category_id,
          additional_notes, active, start_year, start_month, last_created_year, last_created_month)
       VALUES (:accountId, :name, :concept, :quantityCents, :isPositive, :dayOfMonth, :categoryId,
          :notes, 1, :startYear, :startMonth, NULL, NULL)`,
    );
    const insertPeriodicEnv = this.db.prepare(
      `INSERT OR IGNORE INTO ${tables.periodicMovementEnvelopes} (periodic_movement_id, envelope_id, amount_cents) VALUES (?, ?, ?)`,
    );
    const insertPeriodicTag = this.db.prepare(
      `INSERT OR IGNORE INTO ${tables.periodicMovementTags} (periodic_movement_id, tag_id) VALUES (?, ?)`,
    );
    // The flagship split template: salary divided across savings + monthly on each generated instance.
    const salaryTemplateId = Number(
      insertPeriodic.run({
        accountId: defaultAccountId,
        name: 'Monthly salary',
        concept: 'NOMINA',
        quantityCents: 220000,
        isPositive: 1,
        dayOfMonth: 28,
        categoryId: catId('Salary'),
        notes: null,
        startYear: 2026,
        startMonth: 5,
      }).lastInsertRowid,
    );
    insertPeriodicEnv.run(salaryTemplateId, savings, 170000);
    insertPeriodicEnv.run(salaryTemplateId, monthly, 50000);
    insertPeriodicTag.run(salaryTemplateId, recurring);
    const karateTemplateId = Number(
      insertPeriodic.run({
        accountId: defaultAccountId,
        name: 'Karate fee',
        concept: null,
        quantityCents: 4500,
        isPositive: 0,
        dayOfMonth: 5,
        categoryId: catId('Health'),
        notes: 'Dojo monthly fee',
        startYear: 2026,
        startMonth: 5,
      }).lastInsertRowid,
    );
    insertPeriodicEnv.run(karateTemplateId, monthly, 4500);
    insertPeriodicTag.run(karateTemplateId, recurring);
  }
}

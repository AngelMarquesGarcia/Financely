import { EnvelopeT } from '@shared/types';
import { DatabaseService } from './database.service';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { tables } from '../constants';
import { dateToISO, firstInstanceSql, isoToDate } from './date-utils';

export class EnvelopeRepository {
  private readonly db = DatabaseService.getInstance().db;

  private readonly selectCols = `id, name, account_id as accountId, is_default as isDefault, starting_balance as startingBalance, budget_cents as budgetCents, max_savings_cents as maxSavingsCents, overflows_to as overflowsTo, creation_date as creationDate`;

  insertEnvelope(envelope: Omit<EnvelopeT, 'id' | 'isDefault'>): number | bigint {
    return this.db
      .prepare(
        `INSERT INTO ${tables.envelopes} (name, account_id, starting_balance, budget_cents, max_savings_cents, overflows_to, creation_date)
         VALUES (:name, :accountId, :startingBalance, :budgetCents, :maxSavingsCents, :overflowsTo, :creationDate)`,
      )
      .run({
        name: envelope.name,
        accountId: envelope.accountId,
        startingBalance: envelope.startingBalance,
        budgetCents: envelope.budgetCents,
        maxSavingsCents: envelope.maxSavingsCents,
        overflowsTo: envelope.overflowsTo,
        creationDate: dateToISO(envelope.creationDate),
      }).lastInsertRowid;
  }

  getAllEnvelopes(): EnvelopeT[] {
    return (
      this.db.prepare(`SELECT ${this.selectCols} FROM ${tables.envelopes}`).all() as RawEnvelope[]
    ).map(toEnvelope);
  }

  getEnvelopeById(id: number): EnvelopeT | undefined {
    const row = this.db
      .prepare(`SELECT ${this.selectCols} FROM ${tables.envelopes} WHERE id = ?`)
      .get(id) as RawEnvelope | undefined;
    return row ? toEnvelope(row) : undefined;
  }

  updateEnvelope(envelope: EnvelopeT): boolean {
    // Bind a plain object: better-sqlite3 rejects class instances (e.g. Envelope) for named params.
    return (
      this.db
        .prepare(
          `UPDATE ${tables.envelopes}
           SET name = :name, account_id = :accountId, starting_balance = :startingBalance,
               budget_cents = :budgetCents, max_savings_cents = :maxSavingsCents,
               overflows_to = :overflowsTo, creation_date = :creationDate
           WHERE id = :id`,
        )
        .run({
          id: envelope.id,
          name: envelope.name,
          accountId: envelope.accountId,
          startingBalance: envelope.startingBalance,
          budgetCents: envelope.budgetCents,
          maxSavingsCents: envelope.maxSavingsCents,
          overflowsTo: envelope.overflowsTo,
          creationDate: dateToISO(envelope.creationDate),
        }).changes > 0
    );
  }

  deleteEnvelope(id: number): boolean {
    return this.db.prepare(`DELETE FROM ${tables.envelopes} WHERE id = ?`).run(id).changes === 1;
  }

  isDefault(id: number): boolean {
    const row = this.db
      .prepare(`SELECT is_default as isDefault FROM ${tables.envelopes} WHERE id = ?`)
      .get(id) as { isDefault: number } | undefined;
    return row?.isDefault === 1;
  }

  /** Returns the default envelope id for an account, or undefined if none is set. */
  getDefaultForAccount(accountId: number): number | undefined {
    const row = this.db
      .prepare(`SELECT id FROM ${tables.envelopes} WHERE account_id = ? AND is_default = 1 LIMIT 1`)
      .get(accountId) as { id: number } | undefined;
    return row?.id;
  }

  /**
   * Makes the envelope the only default of its account, which must exist. One transaction, in the
   * order the checks need (docs/functional/backend/rules-enforcement.md, _Writing order_): its savings cap
   * and overflow target are cleared (a default never overflows), the old default unset, then it set.
   */
  setDefault(id: number, accountId: number): void {
    this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE ${tables.envelopes} SET max_savings_cents = NULL, overflows_to = NULL WHERE id = ?`,
        )
        .run(id);
      this.db
        .prepare(
          `UPDATE ${tables.envelopes} SET is_default = 0 WHERE account_id = ? AND is_default = 1`,
        )
        .run(accountId);
      this.db.prepare(`UPDATE ${tables.envelopes} SET is_default = 1 WHERE id = ?`).run(id);
    })();
  }

  /** The envelope with this name in the account, if any (unique per account). */
  getIdByName(accountId: number, name: string): number | undefined {
    const row = this.db
      .prepare(`SELECT id FROM ${tables.envelopes} WHERE account_id = ? AND name = ?`)
      .get(accountId, name) as { id: number } | undefined;
    return row?.id;
  }

  /**
   * What links to the envelope (ENVELOPE_IN_USE: only an envelope nothing links to is deleted).
   */
  countUses(id: number): { movements: number; periodicMovements: number; transfers: number } {
    return this.db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM ${tables.movementEnvelopes} WHERE envelope_id = :id) AS movements,
           (SELECT COUNT(*) FROM ${tables.periodicMovementEnvelopes} WHERE envelope_id = :id) AS periodicMovements,
           (SELECT COUNT(*) FROM ${tables.transfers}
              WHERE from_envelope_id = :id OR to_envelope_id = :id) AS transfers`,
      )
      .get({ id }) as { movements: number; periodicMovements: number; transfers: number };
  }

  /**
   * Merges envelope `fromId` (A) into `intoId` (B) and deletes A, in one transaction
   * (docs/functional/backend/technical-reference.md, _Envelope merge_; the checks are the service's). The
   * `'merge'` write flag lets B's FINAL starting balance and the transfers' envelopes change, and
   * the allocations be repointed one row at a time; it's cleared before the transaction ends.
   */
  merge(fromId: number, intoId: number): void {
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO ${tables.writeFlags} (name) VALUES ('merge')`).run();
      const params = { fromId, intoId };
      // B takes A's starting balance, budget and cap (null + anything is null).
      this.db
        .prepare(
          `UPDATE ${tables.envelopes} SET
             starting_balance = starting_balance +
               (SELECT starting_balance FROM ${tables.envelopes} WHERE id = :fromId),
             budget_cents = budget_cents +
               (SELECT budget_cents FROM ${tables.envelopes} WHERE id = :fromId),
             max_savings_cents = max_savings_cents +
               (SELECT max_savings_cents FROM ${tables.envelopes} WHERE id = :fromId)
           WHERE id = :intoId`,
        )
        .run(params);
      this.reassignMovements(fromId, intoId);
      this.recheckMergedSums(intoId);
      // Transfers between A and B would be inside one envelope: they go. The rest point at B.
      this.db
        .prepare(
          `DELETE FROM ${tables.transfers}
           WHERE (from_envelope_id = :fromId AND to_envelope_id = :intoId)
              OR (from_envelope_id = :intoId AND to_envelope_id = :fromId)`,
        )
        .run(params);
      this.db
        .prepare(
          `UPDATE ${tables.transfers} SET from_envelope_id = :intoId WHERE from_envelope_id = :fromId`,
        )
        .run(params);
      this.db
        .prepare(
          `UPDATE ${tables.transfers} SET to_envelope_id = :intoId WHERE to_envelope_id = :fromId`,
        )
        .run(params);
      // Overflow targets: B's own pointing at A goes; the others pointing at A point at B.
      this.db
        .prepare(
          `UPDATE ${tables.envelopes} SET overflows_to = NULL WHERE id = :intoId AND overflows_to = :fromId`,
        )
        .run(params);
      this.db
        .prepare(
          `UPDATE ${tables.envelopes} SET overflows_to = :intoId WHERE overflows_to = :fromId`,
        )
        .run(params);
      this.deleteEnvelope(fromId);
      this.db.prepare(`DELETE FROM ${tables.writeFlags} WHERE name = 'merge'`).run();
    })();
  }

  /**
   * The set rule on what the merge wrote (docs/functional/backend/rules-enforcement.md, _The weak spot: set
   * rules_): every movement and periodic movement with a B allocation still adds up to its amount.
   */
  private recheckMergedSums(intoId: number): void {
    const owners: [string, string, string, string][] = [
      [tables.movementEnvelopes, 'movement_id', tables.movements, 'Movement'],
      [
        tables.periodicMovementEnvelopes,
        'periodic_movement_id',
        tables.periodicMovements,
        'PeriodicMovement',
      ],
    ];
    for (const [allocations, ownerCol, ownerTable, entity] of owners) {
      const wrong = this.db
        .prepare(
          `SELECT o.id, o.quantity_cents AS quantityCents, SUM(a.amount_cents) AS total
           FROM ${ownerTable} o JOIN ${allocations} a ON a.${ownerCol} = o.id
           WHERE o.id IN (SELECT ${ownerCol} FROM ${allocations} WHERE envelope_id = ?)
           GROUP BY o.id HAVING total <> o.quantity_cents LIMIT 1`,
        )
        .get(intoId) as { id: number; quantityCents: number; total: number } | undefined;
      if (wrong) {
        throw new AppError(AppErrorCode.SPLIT_SUM_MISMATCH, {
          details: [
            { entity, field: 'id', value: wrong.id },
            { entity, field: 'quantityCents', value: wrong.quantityCents },
          ],
          reason: String(wrong.total),
        });
      }
    }
  }

  /** Reassigns all movement and periodic-template allocations from one envelope to another. */
  reassignMovements(fromId: number, toId: number): void {
    this.reassignAllocations(tables.movementEnvelopes, 'movement_id', fromId, toId);
    this.reassignAllocations(
      tables.periodicMovementEnvelopes,
      'periodic_movement_id',
      fromId,
      toId,
    );
  }

  /**
   * Moves `fromId` allocation rows to `toId` in an allocation table. When an owner already has a
   * `toId` row (a split touching both envelopes), the amounts are merged so the total is preserved
   * and the `(owner, envelope)` primary key stays unique.
   */
  private reassignAllocations(table: string, ownerCol: string, fromId: number, toId: number): void {
    // Owners with both rows: fold the fromId amount into the existing toId row...
    this.db
      .prepare(
        `UPDATE ${table} SET amount_cents = amount_cents + (
           SELECT src.amount_cents FROM ${table} src
           WHERE src.${ownerCol} = ${table}.${ownerCol} AND src.envelope_id = :fromId
         )
         WHERE envelope_id = :toId
           AND ${ownerCol} IN (SELECT ${ownerCol} FROM ${table} WHERE envelope_id = :fromId)`,
      )
      .run({ fromId, toId });
    // ...then drop the now-merged fromId rows.
    this.db
      .prepare(
        `DELETE FROM ${table} WHERE envelope_id = :fromId
           AND ${ownerCol} IN (SELECT ${ownerCol} FROM ${table} WHERE envelope_id = :toId)`,
      )
      .run({ fromId, toId });
    // Remaining fromId rows belong to owners with no toId allocation → straight reassign.
    this.db
      .prepare(`UPDATE ${table} SET envelope_id = :toId WHERE envelope_id = :fromId`)
      .run({ fromId, toId });
  }

  /**
   * The earliest thing dated in the envelope (DATE_BEFORE_START: its creation date can't move past
   * it): a movement allocated to it, a transfer from or to it, a periodic movement's first instance.
   */
  earliestUse(id: number): { entity: string; field: string; date: string } | undefined {
    return this.db
      .prepare(
        `SELECT entity, field, date FROM (
           SELECT 'Movement' AS entity, 'date' AS field, MIN(m.date) AS date
             FROM ${tables.movementEnvelopes} a JOIN ${tables.movements} m ON m.id = a.movement_id
             WHERE a.envelope_id = :id
           UNION ALL
           SELECT 'Transfer', 'date', MIN(date) FROM ${tables.transfers}
             WHERE from_envelope_id = :id OR to_envelope_id = :id
           UNION ALL
           SELECT 'PeriodicMovement', 'startMonth', MIN(${firstInstanceSql('p')})
             FROM ${tables.periodicMovementEnvelopes} a
             JOIN ${tables.periodicMovements} p ON p.id = a.periodic_movement_id
             WHERE a.envelope_id = :id)
         WHERE date IS NOT NULL ORDER BY date LIMIT 1`,
      )
      .get({ id }) as { entity: string; field: string; date: string } | undefined;
  }

  /** Moves its creation date (the caller checks it can). */
  setCreationDate(id: number, creationDate: string): void {
    this.db
      .prepare(`UPDATE ${tables.envelopes} SET creation_date = ? WHERE id = ?`)
      .run(creationDate, id);
  }

  /** undefined if the envelope doesn't exist. */
  getAccountId(id: number): number | undefined {
    const row = this.db
      .prepare(`SELECT account_id as accountId FROM ${tables.envelopes} WHERE id = ?`)
      .get(id) as { accountId: number } | undefined;
    return row?.accountId;
  }
}

type RawEnvelope = {
  id: number;
  name: string;
  accountId: number | null;
  isDefault: number;
  startingBalance: number;
  budgetCents: number | null;
  maxSavingsCents: number | null;
  overflowsTo: number | null;
  creationDate: string;
};
function toEnvelope(r: RawEnvelope): EnvelopeT {
  return {
    id: r.id,
    name: r.name,
    accountId: r.accountId,
    isDefault: r.isDefault === 1,
    startingBalance: r.startingBalance,
    budgetCents: r.budgetCents,
    maxSavingsCents: r.maxSavingsCents,
    overflowsTo: r.overflowsTo,
    creationDate: isoToDate(r.creationDate),
  };
}

export const envelopeRepository = new EnvelopeRepository();

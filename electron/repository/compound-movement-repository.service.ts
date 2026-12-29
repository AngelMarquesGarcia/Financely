import { CompoundMovementT, OwnerMonth } from '@shared/types';
import { monthOfOwner } from '@shared/year-month';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { DatabaseService } from './database.service';
import { tables } from '../constants';

type RawCompound = {
  id: number;
  accountId: number;
  name: string;
  isCancelable: number;
  ownerYear: number | null;
  ownerMonth: number | null;
  isYearly: number;
  isAnomalous: number;
  notes: string | null;
};

function toOwner(r: RawCompound): OwnerMonth {
  if (r.isYearly === 1) return 'yearly';
  return r.ownerYear == null ? null : { year: r.ownerYear, month: r.ownerMonth! };
}

/** The three columns that hold the owner month. */
function ownerColumns(owner: OwnerMonth) {
  const month = monthOfOwner(owner);
  return {
    ownerYear: month?.year ?? null,
    ownerMonth: month?.month ?? null,
    isYearly: owner === 'yearly' ? 1 : 0,
  };
}

function toCompound(r: RawCompound): CompoundMovementT {
  return {
    id: r.id,
    accountId: r.accountId,
    name: r.name,
    isCancelable: r.isCancelable === 1,
    ownerMonth: toOwner(r),
    isAnomalous: r.isAnomalous === 1,
    notes: r.notes,
  };
}

/**
 * Persistence for the `compound_movements` table only. Membership lives on the movement side (a
 * child's `parent_id`); see `movementRepository.getByParent` / `setParent` / `countByParent`.
 */
export class CompoundMovementRepository {
  private readonly db = DatabaseService.getInstance().db;

  private readonly selectCols = `id, account_id as accountId, name,
    is_cancelable as isCancelable, owner_year as ownerYear, owner_month as ownerMonth,
    is_yearly as isYearly, is_anomalous as isAnomalous, notes`;

  insert(c: Omit<CompoundMovementT, 'id'>): number | bigint {
    return this.db
      .prepare(
        `INSERT INTO ${tables.compoundMovements}
           (account_id, name, is_cancelable, owner_year, owner_month, is_yearly, is_anomalous, notes)
         VALUES (:accountId, :name, :isCancelable, :ownerYear, :ownerMonth, :isYearly, :isAnomalous, :notes)`,
      )
      .run({
        accountId: c.accountId,
        name: c.name,
        isCancelable: c.isCancelable ? 1 : 0,
        ...ownerColumns(c.ownerMonth),
        isAnomalous: c.isAnomalous ? 1 : 0,
        notes: c.notes ?? null,
      }).lastInsertRowid;
  }

  getAll(): CompoundMovementT[] {
    return (
      this.db
        .prepare(`SELECT ${this.selectCols} FROM ${tables.compoundMovements} ORDER BY name`)
        .all() as RawCompound[]
    ).map(toCompound);
  }

  getById(id: number): CompoundMovementT | undefined {
    const row = this.db
      .prepare(`SELECT ${this.selectCols} FROM ${tables.compoundMovements} WHERE id = ?`)
      .get(id) as RawCompound | undefined;
    return row == undefined ? undefined : toCompound(row);
  }

  getByAccount(accountId: number): CompoundMovementT[] {
    return (
      this.db
        .prepare(`SELECT ${this.selectCols} FROM ${tables.compoundMovements} WHERE account_id = ?`)
        .all(accountId) as RawCompound[]
    ).map(toCompound);
  }

  /** Compounds that anchor their statistics to this exact (account, year, month) — the owner month. */
  getOwnedInPeriod(accountId: number, year: number, month: number): CompoundMovementT[] {
    return (
      this.db
        .prepare(
          `SELECT ${this.selectCols} FROM ${tables.compoundMovements}
           WHERE account_id = ? AND owner_year = ? AND owner_month = ?`,
        )
        .all(accountId, year, month) as RawCompound[]
    ).map(toCompound);
  }

  /**
   * A set rule on what was just written (docs/functional/backend/rules-enforcement.md, _The weak spot: set
   * rules_): a compound has at least two children. The service checked the input; this counts the
   * rows, in the same transaction.
   */
  recheckChildCount(id: number): void {
    const { count } = this.db
      .prepare(`SELECT COUNT(*) AS count FROM ${tables.movements} WHERE parent_id = ?`)
      .get(id) as { count: number };
    if (count >= 2) return;
    throw new AppError(AppErrorCode.COMPOUND_TOO_FEW_CHILDREN, {
      details: [{ entity: 'CompoundMovement', field: 'id', value: id }],
      reason: String(count),
    });
  }

  /** Updates the editable fields; `account_id` is FINAL (the service and a trigger refuse a change). */
  update(c: CompoundMovementT): boolean {
    return (
      this.db
        .prepare(
          `UPDATE ${tables.compoundMovements} SET
             name = :name, is_cancelable = :isCancelable,
             owner_year = :ownerYear, owner_month = :ownerMonth, is_yearly = :isYearly,
             is_anomalous = :isAnomalous, notes = :notes
           WHERE id = :id`,
        )
        .run({
          id: c.id,
          name: c.name,
          isCancelable: c.isCancelable ? 1 : 0,
          ...ownerColumns(c.ownerMonth),
          isAnomalous: c.isAnomalous ? 1 : 0,
          notes: c.notes ?? null,
        }).changes > 0
    );
  }

  /** Deletes the compound row. Any surviving children are un-parented by the `parent_id` FK
   *  (`ON DELETE SET NULL`); the service decides whether children are deleted first. */
  delete(id: number): boolean {
    return (
      this.db.prepare(`DELETE FROM ${tables.compoundMovements} WHERE id = ?`).run(id).changes > 0
    );
  }
}

export const compoundMovementRepository = new CompoundMovementRepository();

import { AccountT, AccountStats, NewEnvelopeT } from '@shared/types';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { DatabaseService } from './database.service';
import { tables } from '../constants';
import { dateToISO, isoToDate } from './date-utils';

export class AccountRepository {
  private readonly db = DatabaseService.getInstance().db;

  /** `isDefault` comes from the `defaults` row (docs/functional/backend/rules-enforcement.md, _Defaults_). */
  private readonly selectCols = `id, name, description,
    id = (SELECT account_id FROM ${tables.defaults}) as isDefault, starting_balance as startingBalance,
    creation_date as creationDate`;

  insertAccount(account: Omit<AccountT, 'id' | 'isDefault'>): number | bigint {
    return this.db
      .prepare(
        `INSERT INTO ${tables.accounts} (name, description, starting_balance, creation_date)
         VALUES (:name, :description, :startingBalance, :creationDate)`,
      )
      .run({
        name: account.name,
        description: account.description ?? null,
        startingBalance: account.startingBalance,
        creationDate: dateToISO(account.creationDate),
      }).lastInsertRowid;
  }

  /**
   * The account with its envelopes, the first one its default, all created the same day. One
   * transaction (the account's foreign key to its default envelope waits for the COMMIT); then the
   * written starting balances are re-checked against the account's (a set rule,
   * docs/functional/backend/rules-enforcement.md).
   */
  insertWithEnvelopes(
    account: Omit<AccountT, 'id' | 'isDefault'>,
    envelopes: NewEnvelopeT[],
  ): number {
    const insertEnvelope = this.db.prepare(
      `INSERT INTO ${tables.envelopes} (name, account_id, is_default, starting_balance, creation_date)
       VALUES (?, ?, ?, ?, ?)`,
    );
    return this.db.transaction(() => {
      const id = Number(this.insertAccount(account));
      envelopes.forEach((e, i) =>
        insertEnvelope.run(
          e.name,
          id,
          i === 0 ? 1 : 0,
          e.startingBalance,
          dateToISO(account.creationDate),
        ),
      );
      this.recheckStartingBalances(id);
      return id;
    })();
  }

  /** SPLIT_SUM_MISMATCH unless its envelopes' starting balances add up to its own. */
  private recheckStartingBalances(id: number): void {
    const row = this.db
      .prepare(
        `SELECT starting_balance AS total,
           (SELECT COALESCE(SUM(starting_balance), 0) FROM ${tables.envelopes} WHERE account_id = a.id) AS sum
         FROM ${tables.accounts} a WHERE id = ?`,
      )
      .get(id) as { total: number; sum: number };
    if (row.sum === row.total) return;
    throw new AppError(AppErrorCode.SPLIT_SUM_MISMATCH, {
      details: [
        { entity: 'Account', field: 'id', value: id },
        { entity: 'Account', field: 'startingBalance', value: row.total },
      ],
      reason: String(row.sum),
    });
  }

  getAllAccounts(): AccountT[] {
    return (
      this.db.prepare(`SELECT ${this.selectCols} FROM ${tables.accounts}`).all() as RawAccount[]
    ).map(toAccount);
  }

  getAccountById(id: number): AccountT | undefined {
    const row = this.db
      .prepare(`SELECT ${this.selectCols} FROM ${tables.accounts} WHERE id = ?`)
      .get(id) as RawAccount | undefined;
    return row ? toAccount(row) : undefined;
  }

  /** The account with this name, if any (names are unique). */
  getIdByName(name: string): number | undefined {
    const row = this.db.prepare(`SELECT id FROM ${tables.accounts} WHERE name = ?`).get(name) as
      | { id: number }
      | undefined;
    return row?.id;
  }

  getDefaultId(): number | undefined {
    const row = this.db.prepare(`SELECT account_id as id FROM ${tables.defaults}`).get() as
      | { id: number }
      | undefined;
    return row?.id;
  }

  updateAccount(account: AccountT): boolean {
    return (
      this.db
        .prepare(
          `UPDATE ${tables.accounts}
           SET name = :name, description = :description, starting_balance = :startingBalance,
               creation_date = :creationDate
           WHERE id = :id`,
        )
        .run({
          id: account.id,
          name: account.name,
          description: account.description ?? null,
          startingBalance: account.startingBalance,
          creationDate: dateToISO(account.creationDate),
        }).changes > 0
    );
  }

  /** The account's earliest-created envelope: its creation date can't move past it. */
  earliestEnvelope(id: number): { id: number; creationDate: string } | undefined {
    return this.db
      .prepare(
        `SELECT id, creation_date as creationDate FROM ${tables.envelopes}
         WHERE account_id = ? ORDER BY creation_date LIMIT 1`,
      )
      .get(id) as { id: number; creationDate: string } | undefined;
  }

  /** Moves its creation date (the service checks it can). */
  setCreationDate(id: number, creationDate: string): void {
    this.db
      .prepare(`UPDATE ${tables.accounts} SET creation_date = ? WHERE id = ?`)
      .run(creationDate, id);
  }

  deleteAccount(id: number): boolean {
    return this.db.prepare(`DELETE FROM ${tables.accounts} WHERE id = ?`).run(id).changes === 1;
  }

  isDefault(id: number): boolean {
    return this.getDefaultId() === id;
  }

  /** Makes the account the default: one write to the `defaults` row. */
  setDefault(id: number): void {
    this.db.prepare(`UPDATE ${tables.defaults} SET account_id = ?`).run(id);
  }

  getStats(): AccountStats {
    const m = this.db
      .prepare(
        `SELECT
            COALESCE(SUM(CASE WHEN isPositive = 1 THEN quantity_cents ELSE 0 END), 0) AS income,
            COALESCE(SUM(CASE WHEN isPositive = 0 THEN quantity_cents ELSE 0 END), 0) AS expense,
            COALESCE(SUM(CASE WHEN isPositive = 1 AND is_anomalous = 0 THEN quantity_cents ELSE 0 END), 0) AS incomeWo,
            COALESCE(SUM(CASE WHEN isPositive = 0 AND is_anomalous = 0 THEN quantity_cents ELSE 0 END), 0) AS expenseWo
         FROM ${tables.movements}`,
      )
      .get() as { income: number; expense: number; incomeWo: number; expenseWo: number };
    const e = this.db.prepare(`SELECT COUNT(*) AS n FROM ${tables.envelopes}`).get() as {
      n: number;
    };
    return {
      totalIncomeCents: m.income,
      totalExpenseCents: m.expense,
      totalIncomeWithoutAnomaliesCents: m.incomeWo,
      totalExpenseWithoutAnomaliesCents: m.expenseWo,
      balanceCents: m.income - m.expense,
      envelopeCount: e.n,
    };
  }
}

type RawAccount = {
  id: number;
  name: string;
  description: string | null;
  isDefault: number;
  startingBalance: number;
  creationDate: string;
};
function toAccount(r: RawAccount): AccountT {
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? undefined,
    isDefault: r.isDefault === 1,
    startingBalance: r.startingBalance,
    creationDate: isoToDate(r.creationDate),
  };
}

export const accountRepository = new AccountRepository();

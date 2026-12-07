import { AccountT, AccountStats } from '@shared/types';
import { DatabaseService } from './database.service';
import { tables } from '../constants';

export class AccountRepository {
  private readonly db = DatabaseService.getInstance().db;

  /** `isDefault` comes from the `defaults` row (docs/functional/rules-enforcement.md, _Defaults_). */
  private readonly selectCols = `id, name, description,
    id = (SELECT account_id FROM ${tables.defaults}) as isDefault, starting_balance as startingBalance`;

  insertAccount(account: Omit<AccountT, 'id' | 'isDefault'>): number | bigint {
    return this.db
      .prepare(
        `INSERT INTO ${tables.accounts} (name, description, starting_balance)
         VALUES (:name, :description, :startingBalance)`,
      )
      .run({ ...account, description: account.description ?? null }).lastInsertRowid;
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
           SET name = :name, description = :description, starting_balance = :startingBalance
           WHERE id = :id`,
        )
        .run({ ...account, description: account.description ?? null }).changes > 0
    );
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
};
function toAccount(r: RawAccount): AccountT {
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? undefined,
    isDefault: r.isDefault === 1,
    startingBalance: r.startingBalance,
  };
}

export const accountRepository = new AccountRepository();

import { DatabaseService } from '../repository/database.service';
import { accountRepository } from '../repository/account-repository.service';
import { envelopeRepository } from '../repository/envelope-repository.service';
import { AccountT, AccountStats } from '@shared/types';
import { Account } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { checkInteger, checkText, duplicate, existing } from './checks';

/** The rules of an account's own fields (docs/functional/rules.md, Account). */
function checkFields(name: unknown, startingBalance: unknown, id: number | null): void {
  checkText(name, 'Account', 'name');
  checkInteger(startingBalance, 'Account', 'startingBalance', { cents: true });
  const sameName = accountRepository.getIdByName(name as string);
  if (sameName !== undefined && sameName !== id) throw duplicate('Account', 'name', name as string);
}

export class AccountService {
  private readonly db = DatabaseService.getInstance().db;

  create(name: string, description?: string, startingBalance = 0): number | bigint {
    checkFields(name, startingBalance, null);

    const tx = this.db.transaction((n: string, d: string | undefined, sb: number) => {
      const accountId = Number(
        accountRepository.insertAccount({ name: n, description: d, startingBalance: sb }),
      );
      const envelopeId = Number(
        envelopeRepository.insertEnvelope({
          name: n,
          accountId,
          startingBalance: 0,
          budgetCents: null,
          maxSavingsCents: null,
          overflowsTo: null,
        }),
      );
      envelopeRepository.setDefault(envelopeId, accountId);
      return accountId;
    });
    return tx(name, description, startingBalance);
  }

  getAll(): AccountT[] {
    return accountRepository.getAllAccounts();
  }

  getById(id: number): AccountT | undefined {
    return accountRepository.getAccountById(id);
  }

  update(account: Account): boolean {
    existing(accountRepository.getAccountById(account.id), 'Account', account.id);
    checkFields(account.name, account.startingBalance, account.id);
    return accountRepository.updateAccount(account);
  }

  delete(id: number): boolean {
    existing(accountRepository.getAccountById(id), 'Account', id);
    if (accountRepository.isDefault(id)) {
      throw new AppError(AppErrorCode.DEFAULT_DELETE, {
        details: [{ entity: 'Account', field: 'id', value: id }],
      });
    }
    return accountRepository.deleteAccount(id);
  }

  setDefault(id: number): void {
    existing(accountRepository.getAccountById(id), 'Account', id);
    accountRepository.setDefault(id);
  }

  getStats(): AccountStats {
    return accountRepository.getStats();
  }
}

export const accountService = new AccountService();

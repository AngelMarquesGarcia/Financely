import { DatabaseService } from '../repository/database.service';
import { accountRepository } from '../repository/account-repository.service';
import { envelopeRepository } from '../repository/envelope-repository.service';
import { AccountT, AccountStats } from '@shared/types';
import { Account } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { dateToISO } from '../repository/date-utils';
import { checkDate, checkInteger, checkText, dateBeforeStart, duplicate, existing } from './checks';

/** The rules of an account's own fields (docs/functional/rules.md, Account). */
function checkFields(
  name: unknown,
  startingBalance: unknown,
  creationDate: unknown,
  id: number | null,
): void {
  checkText(name, 'Account', 'name');
  checkInteger(startingBalance, 'Account', 'startingBalance', { cents: true });
  checkDate(creationDate, 'Account', 'creationDate');
  const sameName = accountRepository.getIdByName(name as string);
  if (sameName !== undefined && sameName !== id) throw duplicate('Account', 'name', name as string);
}

export class AccountService {
  private readonly db = DatabaseService.getInstance().db;

  /** Creates the account with its default envelope (named after it, created the same day). */
  create(
    name: string,
    creationDate: Date,
    description?: string,
    startingBalance = 0,
  ): number | bigint {
    checkFields(name, startingBalance, creationDate, null);

    return this.db.transaction(() => {
      const accountId = Number(
        accountRepository.insertAccount({ name, description, startingBalance, creationDate }),
      );
      const envelopeId = Number(
        envelopeRepository.insertEnvelope({
          name,
          accountId,
          startingBalance: 0,
          budgetCents: null,
          maxSavingsCents: null,
          overflowsTo: null,
          creationDate,
        }),
      );
      envelopeRepository.setDefault(envelopeId, accountId);
      return accountId;
    })();
  }

  getAll(): AccountT[] {
    return accountRepository.getAllAccounts();
  }

  getById(id: number): AccountT | undefined {
    return accountRepository.getAccountById(id);
  }

  update(account: Account): boolean {
    existing(accountRepository.getAccountById(account.id), 'Account', account.id);
    checkFields(account.name, account.startingBalance, account.creationDate, account.id);
    // DATE_BEFORE_START: not past its envelopes' creation dates (which bound everything dated in
    // them). Earlier is always allowed.
    const start = dateToISO(account.creationDate);
    const earliest = accountRepository.earliestEnvelope(account.id);
    if (earliest !== undefined && earliest.creationDate < start) {
      throw dateBeforeStart('Envelope', 'creationDate', earliest.creationDate, 'Account', start);
    }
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

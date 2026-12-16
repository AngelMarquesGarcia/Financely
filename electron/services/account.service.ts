import { accountRepository } from '../repository/account-repository.service';
import { AccountT, AccountStats, NewEnvelopeT } from '@shared/types';
import { Account } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { dateToISO } from '../repository/date-utils';
import { DEFAULT_ENVELOPE_NAME } from '../constants';
import {
  checkDate,
  checkFinal,
  checkInteger,
  checkText,
  dateBeforeStart,
  duplicate,
  existing,
} from './checks';

/** The rules of an account's own fields (docs/functional/backend/rules.md, Account). */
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

/**
 * The envelopes an account is created with: none (null, undefined or an empty list) gives one default
 * envelope holding the whole starting balance; otherwise the first is the default, each a name and
 * whole cents, names unique, the starting balances adding up to the account's (SPLIT_SUM_MISMATCH).
 */
function envelopesToCreate(envelopes: unknown, startingBalance: number): NewEnvelopeT[] {
  if (envelopes == null || (Array.isArray(envelopes) && envelopes.length === 0)) {
    return [{ name: DEFAULT_ENVELOPE_NAME, startingBalance }];
  }
  if (!Array.isArray(envelopes)) {
    throw new AppError(AppErrorCode.FIELD_INVALID, {
      details: [{ entity: 'Account', field: 'envelopes' }],
      reason: 'a list of envelopes',
    });
  }
  const names = new Set<string>();
  let sum = 0;
  for (const e of envelopes as Partial<NewEnvelopeT>[]) {
    checkText(e?.name, 'Envelope', 'name');
    checkInteger(e.startingBalance, 'Envelope', 'startingBalance', { cents: true });
    if (names.has(e.name!)) throw duplicate('Envelope', 'name', e.name!);
    names.add(e.name!);
    sum += e.startingBalance!;
  }
  if (sum !== startingBalance) {
    throw new AppError(AppErrorCode.SPLIT_SUM_MISMATCH, {
      details: [
        { entity: 'Account' },
        { entity: 'Account', field: 'startingBalance', value: startingBalance },
      ],
      reason: String(sum),
    });
  }
  return envelopes as NewEnvelopeT[];
}

export class AccountService {
  /**
   * Creates the account with its envelopes, created the same day: the first is its default. Their
   * starting balances add up to the account's; both are FINAL. Without envelopes, it gets one default
   * envelope (`Unassigned`) holding the whole starting balance.
   */
  create(
    name: string,
    creationDate: Date,
    startingBalance: number,
    envelopes?: NewEnvelopeT[] | null,
    description?: string,
  ): number {
    checkFields(name, startingBalance, creationDate, null);
    const toCreate = envelopesToCreate(envelopes, startingBalance);
    return accountRepository.insertWithEnvelopes(
      { name, description, startingBalance, creationDate },
      toCreate.map((e) => ({ name: e.name, startingBalance: e.startingBalance })),
    );
  }

  getAll(): AccountT[] {
    return accountRepository.getAllAccounts();
  }

  getById(id: number): AccountT | undefined {
    return accountRepository.getAccountById(id);
  }

  update(account: Account): boolean {
    const stored = existing(accountRepository.getAccountById(account.id), 'Account', account.id);
    checkFinal(stored.startingBalance, account.startingBalance, 'Account', 'startingBalance');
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

import { Channels } from './channels';
import { found, handle, validId } from './ipc-utils';
import { AppErrorCode } from '@shared/error-codes';
import { accountService } from '../services/account.service';
import { AccountT } from '@shared/types';
import { Account } from '@shared/domain';

export function registerAccountHandlers(): void {
  handle(
    Channels.ACCOUNT_CREATE,
    (_event, arg: { name: string; description?: string; startingBalance?: number }) =>
      accountService.create(arg.name, arg.description, arg.startingBalance),
  );

  handle(Channels.ACCOUNT_GET_ALL, () => accountService.getAll());

  handle(Channels.ACCOUNT_GET_BY_ID, (_event, id: number) =>
    found(accountService.getById(validId(id, 'Account')), AppErrorCode.ACCOUNT_NOT_FOUND, id),
  );

  handle(Channels.ACCOUNT_UPDATE, (_event, account: AccountT) => {
    validId(account?.id, 'Account');
    return accountService.update(Account.from(account));
  });

  handle(Channels.ACCOUNT_DELETE, (_event, id: number) =>
    accountService.delete(validId(id, 'Account')),
  );

  handle(Channels.ACCOUNT_SET_DEFAULT, (_event, id: number) =>
    accountService.setDefault(validId(id, 'Account')),
  );

  handle(Channels.ACCOUNT_GET_STATS, () => accountService.getStats());
}

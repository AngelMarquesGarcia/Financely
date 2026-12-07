import { Channels } from './channels';
import { handle, validId } from './ipc-utils';
import { existing } from '../services/checks';
import { accountService } from '../services/account.service';
import { AccountT, NewEnvelopeT } from '@shared/types';
import { Account } from '@shared/domain';

export function registerAccountHandlers(): void {
  handle(
    Channels.ACCOUNT_CREATE,
    (
      _event,
      arg: {
        name: string;
        creationDate: Date;
        startingBalance: number;
        envelopes: NewEnvelopeT[];
        description?: string;
      },
    ) =>
      accountService.create(
        arg.name,
        arg.creationDate,
        arg.startingBalance,
        arg.envelopes,
        arg.description,
      ),
  );

  handle(Channels.ACCOUNT_GET_ALL, () => accountService.getAll());

  handle(Channels.ACCOUNT_GET_BY_ID, (_event, id: number) =>
    existing(accountService.getById(validId(id, 'Account')), 'Account', id),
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

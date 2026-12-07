import { accountRepository } from '../../repository/account-repository.service';

/** The default account's id (the seed's, or the bootstrap's on an empty database). */
export function defaultAccountId(): number {
  return accountRepository.getDefaultId()!;
}

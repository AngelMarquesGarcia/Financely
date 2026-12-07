import { accountService } from '../../services/account.service';
import { envelopeService } from '../../services/envelope.service';

/** The creation date the helpers give by default: before every date the tests use. */
export const EARLY = new Date(2000, 0, 1);

/**
 * accountService.create with one envelope, its default (named after it, holding the whole starting
 * balance), its creation date EARLY unless given.
 */
export function createAccount(
  name: string,
  description?: string,
  startingBalance = 0,
  creationDate: Date = EARLY,
): number {
  return accountService.create(
    name,
    creationDate,
    startingBalance,
    [{ name, startingBalance }],
    description,
  );
}

/** envelopeService.create, its creation date EARLY unless given. */
export function createEnvelope(
  name: string,
  accountId: number,
  startingBalance?: number,
  budgetCents?: number | null,
  maxSavingsCents?: number | null,
  overflowsTo?: number | null,
  creationDate: Date = EARLY,
): number | bigint {
  return envelopeService.create(
    name,
    accountId,
    creationDate,
    startingBalance,
    budgetCents,
    maxSavingsCents,
    overflowsTo,
  );
}

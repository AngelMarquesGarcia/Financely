import { TransferT } from '@shared/types';
import { Transfer, Period } from '@shared/domain';
import { transferRepository } from '../repository/transfer-repository.service';
import { envelopeRepository } from '../repository/envelope-repository.service';
import { envelopeService } from './envelope.service';
import { periodSummaryService } from './period-summary.service';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { dateToISO, isoToDate } from '../repository/date-utils';
import { checkDate, checkInteger, checkNotBeforeStart, existing, referenceInvalid } from './checks';

/**
 * A new transfer's rules (docs/functional/backend/rules.md, Transfer); there's no update, every field is
 * FINAL. Its account is the source envelope's, so both envelopes are in it once they match.
 */
function checkFields(
  fromEnvelopeId: unknown,
  toEnvelopeId: unknown,
  quantityCents: unknown,
  date: unknown,
): { accountId: number } {
  const envelope = (field: string, id: unknown) => {
    checkInteger(id, 'Transfer', field);
    const found = envelopeService.getById(id as number);
    if (found == undefined) throw referenceInvalid('Transfer', field, id as number, 'Envelope');
    return found;
  };
  const from = envelope('fromEnvelopeId', fromEnvelopeId);
  const to = envelope('toEnvelopeId', toEnvelopeId);
  if (from.id === to.id) {
    throw new AppError(AppErrorCode.TRANSFER_SAME_ENVELOPE, {
      details: [{ entity: 'Transfer', field: 'fromEnvelopeId', value: from.id }],
    });
  }
  if (to.accountId !== from.accountId) {
    throw new AppError(AppErrorCode.REFERENCE_CROSS_ACCOUNT, {
      details: [
        { entity: 'Transfer', field: 'accountId', value: from.accountId },
        { entity: 'Envelope', field: 'accountId', value: to.accountId },
      ],
    });
  }
  checkInteger(quantityCents, 'Transfer', 'quantityCents', { cents: true, min: 1 });
  checkDate(date, 'Transfer', 'date');
  checkNotBeforeStart(date as Date, 'Transfer', 'date', 'Envelope', from.creationDate);
  checkNotBeforeStart(date as Date, 'Transfer', 'date', 'Envelope', to.creationDate);
  return { accountId: from.accountId };
}

export class TransferService {
  create(
    fromEnvelopeId: number,
    toEnvelopeId: number,
    quantityCents: number,
    date: Date,
    isAuto = false,
    notes: string | null = null,
  ): number | bigint {
    const { accountId } = checkFields(fromEnvelopeId, toEnvelopeId, quantityCents, date);
    const id = transferRepository.insert({
      fromEnvelopeId,
      toEnvelopeId,
      accountId,
      quantityCents,
      date,
      isAuto,
      notes,
    });

    // Both envelopes' summaries are affected (one loses, one gains) — touch each period.
    const year = date.getFullYear();
    const month = date.getMonth();
    periodSummaryService.periodTouched(new Period(accountId, fromEnvelopeId, year, month));
    periodSummaryService.periodTouched(new Period(accountId, toEnvelopeId, year, month));
    return id;
  }

  delete(id: number): boolean {
    const stored = existing(transferRepository.getById(id), 'Transfer', id);
    const ok = transferRepository.delete(id);
    if (ok) {
      // Re-touch both periods so their netTransfers recompute without the deleted row. A period left
      // with no movements and no transfers self-deletes on its next lazy clean.
      const t = Transfer.from(stored);
      periodSummaryService.periodTouched(t.fromPeriod());
      periodSummaryService.periodTouched(t.toPeriod());
    }
    return ok;
  }

  getAll(): TransferT[] {
    return transferRepository.getAll();
  }

  getForEnvelope(envelopeId: number): TransferT[] {
    return transferRepository.getForEnvelope(envelopeId);
  }

  /**
   * After income lands in an envelope, redirect any balance above `maxSavings + budget` to the
   * envelope's overflow target (or the account default). Only income movements call this — transfers
   * never do, so there is no cascade. No-op when the period has no summary, no cap, or no excess.
   */
  redirectOverflowIfNeeded(period: Period): void {
    const envelopeId = period.envelopeId;
    if (envelopeId == null) return;

    const summary = periodSummaryService.getByPeriod(period);
    if (summary == null) return; // no summary yet → nothing to redirect
    if (summary.maxSavingsCents == null) return; // uncapped envelope

    const threshold = summary.maxSavingsCents + (summary.budgetCents ?? 0);
    const excess = summary.endingBalanceCents - threshold;
    if (excess <= 0) return;

    const envelope = envelopeService.getById(envelopeId);
    if (envelope == undefined) return;
    const target =
      envelope.overflowsTo ?? envelopeRepository.getDefaultForAccount(period.accountId);
    if (target == null || target === envelopeId) return; // nowhere to send / would self-loop

    // Dated the month's first day, or the later of the two envelopes' creation dates
    // (DATE_BEFORE_START). A target created after this month can't take it: nothing is redirected.
    const targetEnvelope = envelopeService.getById(target);
    if (targetEnvelope == undefined) return;
    const date = [
      dateToISO(new Date(period.year, period.month, 1)),
      dateToISO(envelope.creationDate),
      dateToISO(targetEnvelope.creationDate),
    ].sort()[2];
    if (date > dateToISO(new Date(period.year, period.month + 1, 0))) return;
    this.create(envelopeId, target, excess, isoToDate(date), true);
  }
}

export const transferService = new TransferService();

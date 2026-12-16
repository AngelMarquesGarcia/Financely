import { DatabaseService } from '../repository/database.service';
import { envelopeRepository } from '../repository/envelope-repository.service';
import { periodSummaryRepository } from '../repository/period-summary-repository.service';
import { periodSummaryService } from './period-summary.service';
import { EnvelopeT } from '@shared/types';
import { Envelope, Period } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { accountRepository } from '../repository/account-repository.service';
import { dateToISO } from '../repository/date-utils';
import {
  checkDate,
  checkFinal,
  checkInteger,
  checkNotBeforeStart,
  checkText,
  dateBeforeStart,
  existing,
  referenceInvalid,
} from './checks';

type EnvelopeFields = Pick<
  EnvelopeT,
  | 'name'
  | 'accountId'
  | 'startingBalance'
  | 'budgetCents'
  | 'maxSavingsCents'
  | 'overflowsTo'
  | 'creationDate'
>;

/**
 * The rules of an envelope's own fields (docs/functional/backend/rules.md, Envelope). `id` is null on
 * create; `isDefault` is the stored one (it only changes through setDefault).
 */
function checkFields(e: EnvelopeFields, id: number | null, isDefault: boolean): void {
  checkText(e.name, 'Envelope', 'name');
  if (e.accountId == null) {
    throw new AppError(AppErrorCode.FIELD_REQUIRED, {
      details: [{ entity: 'Envelope', field: 'accountId' }],
    });
  }
  const account = accountRepository.getAccountById(e.accountId);
  if (account === undefined) {
    throw referenceInvalid('Envelope', 'accountId', e.accountId, 'Account');
  }
  checkDate(e.creationDate, 'Envelope', 'creationDate');
  checkNotBeforeStart(e.creationDate, 'Envelope', 'creationDate', 'Account', account.creationDate);
  checkInteger(e.startingBalance, 'Envelope', 'startingBalance', { cents: true });
  checkInteger(e.budgetCents, 'Envelope', 'budgetCents', { cents: true, min: 0, optional: true });
  checkInteger(e.maxSavingsCents, 'Envelope', 'maxSavingsCents', {
    cents: true,
    min: 0,
    optional: true,
  });
  const sameName = envelopeRepository.getIdByName(e.accountId, e.name);
  if (sameName !== undefined && sameName !== id) {
    throw new AppError(AppErrorCode.DUPLICATE, {
      details: [
        { entity: 'Envelope', field: 'accountId', value: e.accountId },
        { entity: 'Envelope', field: 'name', value: e.name },
      ],
    });
  }
  if (e.overflowsTo != null) {
    if (e.overflowsTo === id) {
      throw new AppError(AppErrorCode.ENVELOPE_OVERFLOWS_TO_SELF, {
        details: [{ entity: 'Envelope', field: 'id', value: id }],
      });
    }
    const targetAccountId = envelopeRepository.getAccountId(e.overflowsTo);
    if (targetAccountId === undefined) {
      throw referenceInvalid('Envelope', 'overflowsTo', e.overflowsTo, 'Envelope');
    }
    if (targetAccountId !== e.accountId) {
      throw new AppError(AppErrorCode.REFERENCE_CROSS_ACCOUNT, {
        details: [
          { entity: 'Envelope', field: 'accountId', value: e.accountId },
          { entity: 'Envelope', field: 'accountId', value: targetAccountId },
        ],
      });
    }
  }
  if (isDefault) {
    const field =
      e.maxSavingsCents != null ? 'maxSavingsCents' : e.overflowsTo != null ? 'overflowsTo' : null;
    if (field) {
      throw new AppError(AppErrorCode.ENVELOPE_DEFAULT_CAN_OVERFLOW, {
        details: [
          { entity: 'Envelope', field: 'id', value: id },
          { entity: 'Envelope', field, value: e[field] },
        ],
      });
    }
  }
}

export class EnvelopeService {
  private readonly db = DatabaseService.getInstance().db;

  create(
    name: string,
    accountId: number,
    creationDate: Date,
    startingBalance = 0,
    budgetCents: number | null = null,
    maxSavingsCents: number | null = null,
    overflowsTo: number | null = null,
  ): number | bigint {
    const fields = {
      name,
      accountId,
      startingBalance,
      budgetCents,
      maxSavingsCents,
      overflowsTo,
      creationDate,
    };
    checkFields(fields, null, false);
    // Only the envelopes created with their account start with money (account create).
    if (startingBalance !== 0) {
      throw new AppError(AppErrorCode.ENVELOPE_STARTING_BALANCE_NOT_ZERO, {
        details: [{ entity: 'Envelope', field: 'startingBalance', value: startingBalance }],
      });
    }
    return envelopeRepository.insertEnvelope(fields);
  }

  getAll(): EnvelopeT[] {
    return envelopeRepository.getAllEnvelopes();
  }

  getById(id: number): EnvelopeT | undefined {
    return envelopeRepository.getEnvelopeById(id);
  }

  update(envelope: Envelope): boolean {
    const stored = existing(
      envelopeRepository.getEnvelopeById(envelope.id),
      'Envelope',
      envelope.id,
    );
    checkFinal(stored.accountId, envelope.accountId, 'Envelope', 'accountId');
    checkFinal(stored.startingBalance, envelope.startingBalance, 'Envelope', 'startingBalance');
    // Not FINAL, but it only changes through setDefault (which keeps exactly one per account).
    if (envelope.isDefault !== stored.isDefault) {
      throw new AppError(AppErrorCode.FIELD_FINAL, {
        details: [{ entity: 'Envelope', field: 'isDefault', value: envelope.isDefault }],
        message: 'isDefault changes through setDefault',
      });
    }
    checkFields(envelope, envelope.id, stored.isDefault);
    // DATE_BEFORE_START: not past anything dated in it. Earlier is allowed (not past its account's).
    const start = dateToISO(envelope.creationDate);
    const earliest = envelopeRepository.earliestUse(envelope.id);
    if (earliest !== undefined && earliest.date < start) {
      throw dateBeforeStart(earliest.entity, earliest.field, earliest.date, 'Envelope', start);
    }
    const updated = envelopeRepository.updateEnvelope(envelope);
    if (updated) {
      // Re-stamp the budget + savings-cap snapshots on the current + future summaries; past months stay frozen.
      const now = new Date();
      periodSummaryRepository.stampEnvelopeSnapshot(
        envelope.id,
        envelope.budgetCents,
        envelope.maxSavingsCents,
        now.getFullYear(),
        now.getMonth(),
      );
    }
    return updated;
  }

  /** Only one nothing links to (one created by mistake); one in use is merged instead. */
  delete(id: number): boolean {
    existing(envelopeRepository.getEnvelopeById(id), 'Envelope', id);
    if (envelopeRepository.isDefault(id)) {
      throw new AppError(AppErrorCode.DEFAULT_DELETE, {
        details: [{ entity: 'Envelope', field: 'id', value: id }],
      });
    }
    const uses = envelopeRepository.countUses(id);
    if (uses.movements + uses.periodicMovements + uses.transfers > 0) {
      throw new AppError(AppErrorCode.ENVELOPE_IN_USE, {
        details: [{ entity: 'Envelope', field: 'id', value: id }],
        reason: `${uses.movements} movements, ${uses.periodicMovements} periodic movements, ${uses.transfers} transfers`,
      });
    }
    return envelopeRepository.deleteEnvelope(id);
  }

  /**
   * Merges envelope `fromId` (A) into `intoId` (B) of the same account, then deletes A
   * (docs/functional/backend/technical-reference.md, _Envelope merge_). A's summaries go with it; B gets one
   * for each month A had one, and B's from A's creation month on are marked MODIFIED, so they're
   * recomputed on read. Its current one takes the new budget and cap.
   */
  merge(fromId: number, intoId: number): boolean {
    const from = existing(envelopeRepository.getEnvelopeById(fromId), 'Envelope', fromId);
    const into = existing(envelopeRepository.getEnvelopeById(intoId), 'Envelope', intoId);
    if (fromId === intoId) {
      throw new AppError(AppErrorCode.ENVELOPE_MERGE_INTO_SELF, {
        details: [{ entity: 'Envelope', field: 'id', value: fromId }],
      });
    }
    if (from.isDefault) {
      throw new AppError(AppErrorCode.DEFAULT_DELETE, {
        details: [{ entity: 'Envelope', field: 'id', value: fromId }],
      });
    }
    if (into.accountId !== from.accountId) {
      throw new AppError(AppErrorCode.REFERENCE_CROSS_ACCOUNT, {
        details: [
          { entity: 'Envelope', field: 'accountId', value: from.accountId },
          { entity: 'Envelope', field: 'accountId', value: into.accountId },
        ],
      });
    }
    // None of A's rows may predate B.
    checkNotBeforeStart(
      from.creationDate,
      'Envelope',
      'creationDate',
      'Envelope',
      into.creationDate,
    );
    this.db.transaction(() => {
      const months = periodSummaryRepository.getMonths(fromId);
      envelopeRepository.merge(fromId, intoId);
      for (const { year, month } of months) {
        periodSummaryService.periodTouched(new Period(into.accountId!, intoId, year, month), false);
      }
      const start = from.creationDate;
      periodSummaryRepository.markModifiedFrom(intoId, start.getFullYear(), start.getMonth());
      const merged = envelopeRepository.getEnvelopeById(intoId)!;
      const now = new Date();
      periodSummaryRepository.stampEnvelopeSnapshot(
        intoId,
        merged.budgetCents,
        merged.maxSavingsCents,
        now.getFullYear(),
        now.getMonth(),
      );
    })();
    return true;
  }

  /** Makes it its account's default, clearing its savings cap and overflow target first. */
  setDefault(id: number): void {
    const envelope = existing(envelopeRepository.getEnvelopeById(id), 'Envelope', id);
    envelopeRepository.setDefault(id, envelope.accountId!);
  }
}

export const envelopeService = new EnvelopeService();

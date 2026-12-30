import { CompoundMovementT, MovementT, PeriodSummaryT } from '@shared/types';
import { Movement, Period, PeriodSummary } from '@shared/domain';
import { monthOfOwner } from '@shared/year-month';
import { periodSummaryRepository } from '../repository/period-summary-repository.service';
import { transferRepository } from '../repository/transfer-repository.service';
import { movementRepository } from '../repository/movement-repository.service';
import { movementService } from './movement.service';
import { accountService } from './account.service';
import { envelopeService } from './envelope.service';
import { computeBasicSummary } from './basic-summary';
import { computeCompoundAdjusted } from './compound-summary';
import { notFound } from './checks';
import { AppError, AppErrorCode } from '@shared/error-codes';

export class PeriodSummaryService {
  create(period: Period): number | bigint {
    if (this.checkExists(period)) throw new AppError(AppErrorCode.PERIODSUMMARY_ALREADY_EXISTS);
    const summary = this.calculatePeriodSummary(period);
    return periodSummaryRepository.insert(summary);
  }

  /**
   * A period from a request: its account must exist, and its envelope (if any) must exist in that
   * account (docs/functional/shared/logging.md, Not found). Called by the handlers, at the request's entry;
   * after it, a missing account or envelope is the backend's own problem (INTEGRITY_CHECK_FAILED).
   * Not called on internal paths: periods built from movements aren't requests.
   */
  checkPeriod(period: Period): void {
    if (accountService.getById(period.accountId) == undefined) {
      throw notFound('Account', period.accountId);
    }
    if (period.envelopeId == null) return;
    const envelope = envelopeService.getById(period.envelopeId);
    if (envelope == undefined || envelope.accountId !== period.accountId) {
      throw new AppError(AppErrorCode.NOT_FOUND, {
        details: [{ entity: 'Envelope', field: 'id', value: period.envelopeId }],
        message: `in account ${period.accountId}`,
      });
    }
  }

  checkExists(period: Period): boolean {
    return periodSummaryRepository.getByPeriod(period) != undefined;
  }

  getAll(): PeriodSummaryT[] {
    const result: PeriodSummaryT[] = [];
    for (const summary of periodSummaryRepository.getAll()) {
      if (summary.dirtyState === 'CLEAN') {
        result.push(summary);
        continue;
      }
      // Clean the dirty summary in place. `undefined` means it was an orphan — its last movement was
      // deleted, leaving a MODIFIED summary with no backing data, so cleaning self-deletes it. That is a
      // normal self-heal, not an error: correctly omit it rather than aborting the whole fetch.
      const cleaned = this.cleanPeriodSummary(Period.fromPeriodSummary(summary));
      if (cleaned) result.push(cleaned);
    }
    return result;
  }

  /**
   * Builds any missing period summaries from every existing movement (idempotent). Called once at
   * startup after migrate() — the seed inserts movements with raw SQL, bypassing the periodTouched
   * hook, so without this pass the period_summaries table would be empty and the overview blank.
   */
  backfillPeriodSummaries(): void {
    const periods = new Map<string, Period>();
    for (const mov of movementService.getAll()) {
      for (const period of Movement.from(mov).getPeriods()) {
        periods.set(
          `${period.accountId}-${period.envelopeId}-${period.year}-${period.month}`,
          period,
        );
      }
    }
    for (const period of periods.values()) this.periodTouched(period);
  }

  /** The period's summary, cleaned; null if it has none (or cleaning deleted it: no activity left). */
  getByPeriod(period: Period): PeriodSummaryT | null {
    const periodSummary = periodSummaryRepository.getByPeriod(period);
    if (periodSummary == undefined) return null;
    if (periodSummary.dirtyState != 'CLEAN') {
      return this.cleanPeriodSummary(Period.fromPeriodSummary(periodSummary)) ?? null;
    }
    return periodSummary;
  }

  /**
   * The envelope's most recent summary, cleaned. Returns undefined when the envelope has no
   * summary yet (no movements/transfers), so callers can fall back to the starting balance.
   */
  getLatestPeriodSummary(envelopeId: number): PeriodSummaryT | undefined {
    const latest = periodSummaryRepository.getLatest(envelopeId);
    if (latest == undefined) return undefined;
    return this.getByPeriod(Period.fromPeriodSummary(latest)) ?? undefined;
  }

  recalculateFromMovement(updatedMovementId: number): void {
    const mov = movementService.getById(updatedMovementId);
    if (mov == undefined) throw notFound('Movement', updatedMovementId);
    // A split movement lands in several envelope periods — recalc each.
    for (const period of Movement.from(mov).getPeriods()) this.recalculateForPeriod(period);
  }

  recalculateForPeriod(period: Period): number | bigint {
    try {
      const summary = this.calculatePeriodSummary(period);
      try {
        const existing = periodSummaryRepository.getByPeriod(period);
        if (existing == undefined) throw new AppError(AppErrorCode.PERIODSUMMARY_NOT_FOUND);
        return periodSummaryRepository.update(summary) ? 1 : -1;
      } catch {
        return this.create(period);
      }
    } catch {
      return periodSummaryRepository.delete(period) ? 1 : -1;
    }
  }

  delete(period: Period): boolean {
    return periodSummaryRepository.delete(period);
  }

  /** Upserts based on (accountId, envelopeId, year, month). */
  upsert(summary: PeriodSummaryT): number | bigint {
    if (this.checkExists(Period.from(summary))) {
      periodSummaryRepository.update(summary);
      return 1;
    }
    return periodSummaryRepository.insert(summary);
  }

  update(summary: PeriodSummary): boolean {
    return periodSummaryRepository.update(summary);
  }

  editNotes(period: Period, notes: string): void {
    const periodSum = periodSummaryRepository.getByPeriod(period);
    if (periodSum == undefined) throw new AppError(AppErrorCode.PERIODSUMMARY_NOT_FOUND);
    periodSum.notes = notes;
    periodSummaryRepository.update(periodSum);
  }

  markDirty(period: Period, rechain = true): void {
    const periodSum = periodSummaryRepository.getByPeriod(period);
    // Every caller checks first: a missing summary here is our bug, not a request's.
    if (periodSum == undefined) {
      throw new AppError(AppErrorCode.INTEGRITY_CHECK_FAILED, {
        message: `markDirty: no summary for ${describePeriod(period)}`,
      });
    }
    periodSum.dirtyState = 'MODIFIED';
    periodSummaryRepository.update(periodSum);
    // Every later month's ending balance depends on this one — mark them all DIRTY (gap-safe). Skipped
    // when the edit left cash flow untouched (e.g. an anomalous-flag or notes-only change): the summary
    // still needs recomputing (MODIFIED, to refresh the mirror) but no later balance actually moves.
    if (rechain) periodSummaryRepository.markLaterDirty(period);
  }

  /** A movement or transfer landed in this period: create its summary if absent, else mark dirty. */
  periodTouched(period: Period, rechain = true) {
    const summary = periodSummaryRepository.getByPeriod(period);
    if (summary == undefined) {
      this.create(period);
      // A newly-created (possibly past) period shifts every later month's balance — re-chain them.
      if (rechain) periodSummaryRepository.markLaterDirty(period);
    } else {
      this.markDirty(period, rechain);
    }
  }

  /**
   * Recomputes only the `tentative` display flag for a period from its movements, leaving every
   * aggregate and `dirtyState` untouched. Used by confirm — which changes no amounts, so a full
   * recalc/markDirty would be wasteful. No-op when the period has no summary.
   */
  recomputeTentativeState(period: Period): void {
    const summary = periodSummaryRepository.getByPeriod(period);
    if (summary == undefined) return;
    const tentative = movementRepository.hasTentativeInPeriod(period);
    if (summary.tentative === tentative) return;
    summary.tentative = tentative;
    periodSummaryRepository.update(summary);
  }

  private cleanPeriodSummary(period: Period): PeriodSummaryT | undefined {
    const periodSummary = periodSummaryRepository.getByPeriod(period);
    if (periodSummary == undefined || periodSummary.dirtyState == 'CLEAN') return periodSummary;
    return this.cleanPeriodSummaryB(periodSummary, period);
  }

  private cleanPeriodSummaryB(
    periodSummary: PeriodSummaryT,
    period: Period,
  ): PeriodSummaryT | undefined {
    if (periodSummary.dirtyState == 'CLEAN') return periodSummary;

    if (periodSummary.dirtyState == 'MODIFIED') {
      // Aggregates changed: recompute everything from movements (anchor handled internally).
      try {
        const updatedSum = this.calculatePeriodSummary(period);
        periodSummaryRepository.update(updatedSum);
        return updatedSum;
      } catch {
        periodSummaryRepository.delete(period);
        return undefined;
      }
    }

    // DIRTY: aggregates are still valid; only re-anchor the ending balance on the most recent prior
    // summary (cleaning it first), skipping any gap months. No prior → the envelope/account start.
    const prevRaw = periodSummaryRepository.getLatestBefore(period);
    const prevSum = prevRaw
      ? this.cleanPeriodSummary(Period.fromPeriodSummary(prevRaw))
      : undefined;
    const anchor =
      prevSum != undefined ? prevSum.endingBalanceCents : this.startingBalanceFor(period);
    periodSummary.endingBalanceCents =
      anchor + periodSummary.cashFlowCents + periodSummary.netTransfersCents;
    periodSummary.dirtyState = 'CLEAN';
    periodSummaryRepository.update(periodSummary);
    return periodSummary;
  }

  private calculatePeriodSummary(period: Period): PeriodSummaryT {
    const movements = movementService.getByPeriod(period);

    // Internal transfers apply only to envelope-level summaries.
    const { inCents, outCents, inCount, outCount } =
      period.envelopeId == null
        ? { inCents: 0, outCents: 0, inCount: 0, outCount: 0 }
        : transferRepository.netForEnvelopePeriod(period.envelopeId, period.year, period.month);
    const transferCount = inCount + outCount;

    // A summary exists only if the period has at least one movement or transfer.
    // Thrown as a signal that cleaning catches to delete the summary (bug 1 in
    // docs/functional/backend/period-summaries.md; left for the rework).
    if (movements.length === 0 && transferCount === 0) {
      throw new AppError(AppErrorCode.PERIODSUMMARY_PERIOD_EMPTY);
    }

    const result = this.buildSummary(period, movements);
    Object.assign(result, {
      netTransfersCents: inCents - outCents,
      transfersInCents: inCents,
      transfersOutCents: outCents,
      avgTransferInCents: average(inCents, inCount),
      avgTransferOutCents: average(outCents, outCount),
      avgTransferAmountCents: average(inCents + outCents, transferCount),
      transferCount,
      transferInCount: inCount,
    } satisfies Partial<PeriodSummaryT>);

    // Budget + savings-cap snapshots: freeze an existing summary's snapshot on recalc; otherwise
    // stamp the envelope's current values at first creation. Account-level summaries have neither.
    if (period.envelopeId != null) {
      const existing = periodSummaryRepository.getByPeriod(period);
      if (existing) {
        result.budgetCents = existing.budgetCents;
        result.maxSavingsCents = existing.maxSavingsCents;
      } else {
        const envelope = envelopeService.getById(period.envelopeId);
        result.budgetCents = envelope?.budgetCents ?? undefined;
        result.maxSavingsCents = envelope?.maxSavingsCents ?? undefined;
      }
    }

    // Anchor on the most recent prior summary, skipping months with no activity (gaps), so an
    // isolated earlier month's balance still carries forward.
    const prevPeriodSummary = periodSummaryRepository.getLatestBefore(period);
    const anchor =
      prevPeriodSummary != undefined
        ? prevPeriodSummary.endingBalanceCents
        : this.startingBalanceFor(period);
    result.endingBalanceCents = anchor + result.cashFlowCents + result.netTransfersCents;
    return result;
  }

  /** Starting balance to anchor the first period of a chain: the envelope's (or account's). */
  private startingBalanceFor(period: Period): number {
    if (period.envelopeId != undefined) {
      const envelope = envelopeService.getById(period.envelopeId);
      if (envelope == undefined) throw missing('envelope', period.envelopeId, 'startingBalanceFor');
      return envelope.startingBalance;
    }
    const account = accountService.getById(period.accountId);
    if (account == undefined) throw missing('account', period.accountId, 'startingBalanceFor');
    return account.startingBalance;
  }

  /**
   * Builds a summary skeleton from the period identity and its movements. Movements may be empty
   * (a period can exist solely because of transfers); aggregates are then all zero. The caller
   * stamps the transfers' figures, the budget/savings snapshots, and the ending balance.
   */
  private buildSummary(period: Period, movements: MovementT[]): PeriodSummaryT {
    const account = accountService.getById(period.accountId);
    if (account == undefined) throw missing('account', period.accountId, 'buildSummary');

    let envelopeName: string | null = null;
    if (period.envelopeId != null) {
      const envelope = envelopeService.getById(period.envelopeId);
      if (envelope == undefined) throw missing('envelope', period.envelopeId, 'buildSummary');
      envelopeName = envelope.name;
    }

    // The movements come from a query filtered by the period's account: a mismatch is our bug.
    movements.forEach((m) => {
      if (m.accountId != period.accountId) {
        throw new AppError(AppErrorCode.INTEGRITY_CHECK_FAILED, {
          message: `movement ${m.id} is in account ${m.accountId}, the period is ${describePeriod(period)}`,
        });
      }
    });

    const envelopeIds = period.envelopeId == null ? null : [period.envelopeId];
    const sum = computeBasicSummary(movements, envelopeIds);
    // Recompute the same aggregates with anomalous movements excluded. null when the period has none:
    // the without-view then equals the all-inclusive fields, so nothing needs to be stored.
    const nonAnomalous = movements.filter((m) => !m.isAnomalous);
    const summaryWithoutAnomalies =
      nonAnomalous.length === movements.length
        ? null
        : computeBasicSummary(nonAnomalous, envelopeIds);
    // Compound re-attribution (owner-month collapse). null when no compound affects this period.
    const compound = computeCompoundAdjusted(period, movements);

    return {
      accountId: period.accountId,
      envelopeId: period.envelopeId,
      accountName: account.name,
      envelopeName,
      year: period.year,
      month: period.month,
      cashFlowCents: sum.cashFlowCents,
      totalIncomeCents: sum.totalIncomeCents,
      totalExpenseCents: sum.totalExpenseCents,
      avgExpenseCents: sum.avgExpenseCents,
      avgIncomeCents: sum.avgIncomeCents,
      avgMovementAmountCents: sum.avgMovementAmountCents,
      movementCount: sum.movementCount,
      incomeCount: sum.incomeCount,
      endingBalanceCents: 0, // set by calculatePeriodSummary
      // The transfers' figures, set by calculatePeriodSummary.
      netTransfersCents: 0,
      transfersInCents: 0,
      transfersOutCents: 0,
      avgTransferInCents: 0,
      avgTransferOutCents: 0,
      avgTransferAmountCents: 0,
      transferCount: 0,
      transferInCount: 0,
      budgetCents: undefined, // stamped by calculatePeriodSummary (freeze existing vs. envelope)
      maxSavingsCents: undefined, // stamped by calculatePeriodSummary (freeze existing vs. envelope)
      notes: undefined,
      dirtyState: 'CLEAN',
      tentative: movements.some((m) => m.isTentative),
      summaryWithoutAnomalies,
      summaryCompoundAdjusted: compound?.adjusted ?? null,
      summaryCompoundAdjustedWithoutAnomalies: compound?.adjustedWithoutAnomalies ?? null,
    };
  }

  /**
   * Recomputes the owner-month period(s) of a compound so its collapsed statistics stay current when a
   * child changes elsewhere (the injection is cross-period). Account level always; the shared envelope
   * too when cancelable. Stats-only (no balance re-chain, D1); no-op for a compound that counts in no
   * particular month: only its children's own periods change.
   */
  touchCompoundOwnerPeriods(compound: CompoundMovementT): void {
    const owner = monthOfOwner(compound.ownerMonth);
    if (owner == null) return;
    const { accountId } = compound;
    const { year: y, month: mo } = owner;
    this.markPeriodModifiedIfExists(new Period(accountId, null, y, mo));
    if (compound.isCancelable) {
      const children = movementRepository.getByParent(compound.id);
      if (children.length > 0) {
        const envelopeId = [...children[0].envelopeIdMap.keys()][0];
        this.markPeriodModifiedIfExists(new Period(accountId, envelopeId, y, mo));
      }
    }
  }

  /** MODIFIED (recompute aggregates) without re-chaining later balances — for stats-only refreshes. */
  private markPeriodModifiedIfExists(period: Period): void {
    if (this.checkExists(period)) this.markDirty(period, false);
  }
}

export const periodSummaryService = new PeriodSummaryService();

/** In whole cents; 0 for none. */
function average(totalCents: number, count: number): number {
  return count === 0 ? 0 : Math.round(totalCents / count);
}

/** A period for a log message: ids and the month only. */
function describePeriod(period: Period): string {
  return `account ${period.accountId}, envelope ${period.envelopeId ?? 'none'}, ${period.year}-${period.month + 1}`;
}

/** An account or envelope the summary code looked up itself (after the request was checked). */
function missing(what: 'account' | 'envelope', id: number, where: string): AppError {
  return new AppError(AppErrorCode.INTEGRITY_CHECK_FAILED, {
    message: `${what} ${id} not found in PeriodSummaryService.${where}`,
  });
}

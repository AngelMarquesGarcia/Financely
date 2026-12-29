import { movementRepository } from '../repository/movement-repository.service';
import { accountRepository } from '../repository/account-repository.service';
import { compoundMovementRepository } from '../repository/compound-movement-repository.service';
import { AccountT, MovementT, MovementFilter } from '@shared/types';
import { Movement, Period } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { categoryRepository } from '../repository/category-repository.service';
import { envelopeRepository } from '../repository/envelope-repository.service';
import { tagRepository } from '../repository/tag-repository.service';
import { dateToISO } from '../repository/date-utils';
import { periodSummaryService } from './period-summary.service';
import { transferService } from './transfer.service';
import {
  checkBoolean,
  checkDate,
  checkFinal,
  checkInteger,
  checkNotBeforeStart,
  checkText,
  detailValue,
  existing,
  referenceInvalid,
} from './checks';

type MovementFields = Pick<
  MovementT,
  | 'accountId'
  | 'name'
  | 'quantityCents'
  | 'isPositive'
  | 'date'
  | 'categoryId'
  | 'envelopeIdMap'
  | 'isTentative'
  | 'isAnomalous'
>;

/**
 * A movement's field rules (docs/functional/backend/rules.md, Movement), on create and update. `id` is null
 * on create. The compound children and periodic rules are checked by their own services.
 */
function checkFields(m: MovementFields, id: number | null): void {
  checkInteger(m.accountId, 'Movement', 'accountId');
  const account = accountRepository.getAccountById(m.accountId);
  if (account == undefined) {
    throw referenceInvalid('Movement', 'accountId', m.accountId, 'Account');
  }
  checkText(m.name, 'Movement', 'name');
  checkInteger(m.quantityCents, 'Movement', 'quantityCents', { cents: true, min: 1 });
  checkBoolean(m.isPositive, 'Movement', 'isPositive');
  checkDate(m.date, 'Movement', 'date');
  checkInteger(m.categoryId, 'Movement', 'categoryId');
  if (categoryRepository.getCategoryById(m.categoryId) == undefined) {
    throw referenceInvalid('Movement', 'categoryId', m.categoryId, 'Category');
  }
  checkBoolean(m.isTentative, 'Movement', 'isTentative');
  checkBoolean(m.isAnomalous, 'Movement', 'isAnomalous');
  checkAllocations(m.envelopeIdMap, m.accountId, m.quantityCents, id);
  checkNotBeforeStarts(m.date, 'Movement', 'date', account, m.envelopeIdMap.keys());
}

/** The tags to save with a movement: a list of ids, each one's tag existing. */
function checkTags(tagIds: unknown): void {
  if (!Array.isArray(tagIds)) {
    throw new AppError(AppErrorCode.FIELD_INVALID, {
      details: [{ entity: 'Movement', field: 'tags', value: detailValue(tagIds) }],
      reason: 'a list of tags',
    });
  }
  for (const id of tagIds as unknown[]) {
    checkInteger(id, 'Movement', 'tags');
    if (tagRepository.getTagById(id as number) == undefined) {
      throw referenceInvalid('Movement', 'tags', id as number, 'Tag');
    }
  }
}

/**
 * DATE_BEFORE_START: a movement's date, or a periodic movement's first instance, not before its
 * account's creation date nor any of its envelopes'.
 */
export function checkNotBeforeStarts(
  date: Date,
  entity: string,
  field: string,
  account: AccountT,
  envelopeIds: Iterable<number>,
): void {
  checkNotBeforeStart(date, entity, field, 'Account', account.creationDate);
  for (const envelopeId of envelopeIds) {
    const envelope = envelopeRepository.getEnvelopeById(envelopeId);
    if (envelope) checkNotBeforeStart(date, entity, field, 'Envelope', envelope.creationDate);
  }
}

/**
 * The allocations (`envelopeIdMap`) of a movement or a periodic movement (`entity`): at least one,
 * each envelope in its account, each amount whole cents above 0, adding up to its amount (a
 * non-split one has one).
 */
export function checkAllocations(
  map: unknown,
  accountId: number,
  quantityCents: number,
  id: number | null,
  entity = 'Movement',
): void {
  if (!(map instanceof Map) || map.size === 0) {
    throw new AppError(AppErrorCode.FIELD_REQUIRED, {
      details: [{ entity, field: 'envelopeIdMap' }],
    });
  }
  let sum = 0;
  for (const [envelopeId, amount] of map as Map<unknown, unknown>) {
    checkInteger(envelopeId, entity, 'envelopeIdMap');
    const envelopeAccount = envelopeRepository.getAccountId(envelopeId as number);
    if (envelopeAccount == undefined) {
      throw referenceInvalid(entity, 'envelopeIdMap', envelopeId as number, 'Envelope');
    }
    if (envelopeAccount !== accountId) {
      throw new AppError(AppErrorCode.REFERENCE_CROSS_ACCOUNT, {
        details: [
          { entity, field: 'accountId', value: accountId },
          { entity: 'Envelope', field: 'accountId', value: envelopeAccount },
        ],
        message: `envelope ${String(envelopeId)}`,
      });
    }
    checkInteger(amount, entity, 'envelopeIdMap', { cents: true, min: 1 });
    sum += amount as number;
  }
  if (sum !== quantityCents) {
    throw new AppError(AppErrorCode.SPLIT_SUM_MISMATCH, {
      details: [
        id == null ? { entity } : { entity, field: 'id', value: id },
        { entity, field: 'quantityCents', value: quantityCents },
      ],
      reason: String(sum),
    });
  }
}

export class MovementService {
  create(
    accountId: number,
    name: string,
    concept: string | null,
    quantityCents: number,
    isPositive: boolean,
    date: Date,
    categoryId: number,
    envelopeIdMap: Map<number, number>,
    additionalNotes: string | null,
    isAnomalous = false,
    templateId: number | null = null,
    isTentative = false,
    tagIds: number[] = [],
  ): number | bigint {
    checkFields(
      {
        accountId,
        name,
        quantityCents,
        isPositive,
        date,
        categoryId,
        envelopeIdMap,
        isTentative,
        isAnomalous,
      },
      null,
    );
    checkTags(tagIds);
    const movement = new Movement(
      -1,
      accountId,
      name,
      concept,
      quantityCents,
      isPositive,
      date,
      categoryId,
      envelopeIdMap,
      additionalNotes,
      templateId,
      isTentative,
      isAnomalous,
    );
    // A confirmed movement may not open a new month while the previous one still has tentatives.
    if (!isTentative) this.assertNoEarlierTentative(accountId, date, null);
    const returnValue = movementRepository.insertMovement(movement);
    tagRepository.setTagsForMovement(Number(returnValue), tagIds);
    // Every envelope the movement is split across gets its period created/dirtied.
    const periods = movement.getPeriods();
    for (const period of periods) periodSummaryService.periodTouched(period);
    // Income may push an envelope over its savings cap — redirect the surplus per destination.
    // Deferred for tentative income (it has not really arrived yet); confirm() fires it later.
    if (isPositive && !isTentative) {
      for (const period of periods) transferService.redirectOverflowIfNeeded(period);
    }
    return returnValue;
  }

  /**
   * Whether an edit changes anything that feeds the ending-balance chain: the amount, its sign, the
   * month it lands in, or the per-envelope split (keys or amounts). When none of these changed, every
   * affected period's cash flow is identical, so later months need not be re-chained (see update()).
   */
  private balanceInputsChanged(stored: MovementT, next: Movement): boolean {
    if (stored.quantityCents !== next.quantityCents) return true;
    if (stored.isPositive !== next.isPositive) return true;
    if (
      stored.date.getFullYear() !== next.date.getFullYear() ||
      stored.date.getMonth() !== next.date.getMonth()
    ) {
      return true;
    }
    if (stored.envelopeIdMap.size !== next.envelopeIdMap.size) return true;
    for (const [envelopeId, amount] of next.envelopeIdMap) {
      if (stored.envelopeIdMap.get(envelopeId) !== amount) return true;
    }
    return false;
  }

  /**
   * Tentatives form a suffix per account (`MOVEMENT_TENTATIVE_NOT_LAST`): a confirmed movement can't
   * be dated in a month after one that still has a tentative. `id` skips the movement itself.
   */
  private assertNoEarlierTentative(accountId: number, date: Date, id: number | null): void {
    const monthStart = dateToISO(new Date(date.getFullYear(), date.getMonth(), 1));
    const tentative = movementRepository.firstTentativeBefore(accountId, monthStart, id);
    if (tentative == undefined) return;
    throw new AppError(AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST, {
      details: [
        { entity: 'Movement', field: 'date', value: dateToISO(date) },
        { entity: 'Movement', field: 'id', value: tentative.id },
      ],
      message: `movement ${tentative.id} on ${tentative.date} is still tentative`,
    });
  }

  /** Clears the tentative flag on a generated instance after the user reviews it. */
  confirm(id: number): boolean {
    const stored = existing(movementRepository.getMovementById(id), 'Movement', id);
    if (!stored.isTentative) {
      throw new AppError(AppErrorCode.MOVEMENT_NOT_TENTATIVE, {
        details: [{ entity: 'Movement', field: 'id', value: id }],
      });
    }
    const movement = Movement.from(stored);
    this.assertNoEarlierTentative(movement.accountId, movement.date, id);
    const ok = movementRepository.confirm(id);
    // No aggregate changed — just refresh each envelope's tentative display flag (no markDirty).
    for (const period of movement.getPeriods()) {
      periodSummaryService.recomputeTentativeState(period);
      // Now that the income is confirmed, apply the previously-deferred over-cap redirect.
      if (movement.isPositive) transferService.redirectOverflowIfNeeded(period);
    }
    return ok;
  }

  getAll(filter?: MovementFilter): MovementT[] {
    return movementRepository.getAllMovements(filter);
  }

  getById(id: number): MovementT | undefined {
    return movementRepository.getMovementById(id);
  }

  getByPeriod(period: Period): MovementT[] {
    // Account-level periods (null envelope) aren't scoped to one envelope — fetch the whole month.
    if (period.envelopeId == null) {
      return movementRepository.getMovementsByAccountMonth(
        period.accountId,
        period.year,
        period.month,
      );
    }
    return movementRepository.getMovementsByPeriod(period);
  }

  /**
   * Saves an edit. Of a tentative movement, `isTentative: false` also confirms it, through `confirm`:
   * nothing else changes that. `tagIds` replaces its tags; without it they stay as they are.
   */
  update(movement: Movement, tagIds?: number[]): boolean {
    const stored = existing(
      movementRepository.getMovementById(movement.id),
      'Movement',
      movement.id,
    );
    // Nothing owned by an account moves to another (docs/functional/backend/rules.md); the database's trigger
    // is the fallback. The template is FINAL (the compound changes through its service: update never
    // writes parent_id), and isTentative only goes from true to false (MOVEMENT_NOT_TENTATIVE).
    checkFinal(stored.accountId, movement.accountId, 'Movement', 'accountId');
    checkFinal(stored.templateId, movement.templateId, 'Movement', 'templateId');
    if (!stored.isTentative && movement.isTentative) {
      throw new AppError(AppErrorCode.MOVEMENT_NOT_TENTATIVE, {
        details: [{ entity: 'Movement', field: 'id', value: movement.id }],
      });
    }
    checkFields(movement, movement.id);
    if (tagIds !== undefined) checkTags(tagIds);
    // confirm checks it again: refusing here is what leaves nothing written.
    if (!movement.isTentative)
      this.assertNoEarlierTentative(stored.accountId, movement.date, movement.id);

    // The split (and thus the affected envelopes) may change, so collect both the old and new
    // periods and refresh the union. Old envelopes recompute without the movement; new ones gain it.
    // A parented movement must remain a valid compound child through the edit (D2/D6/D12).
    if (stored.parentId != null) this.assertCompoundChildStillValid(stored, movement);
    // An edit that leaves cash flow untouched (only isAnomalous / name / concept / category / notes
    // changed) still needs each period recomputed to refresh its mirror, but must NOT re-chain later
    // months — no ending balance moves. Only balance-relevant changes warrant the propagation.
    const rechain = this.balanceInputsChanged(stored, movement);
    const affected = new Map<string, Period>();
    const collect = (periods: Period[]) => {
      for (const p of periods)
        affected.set(`${p.accountId}-${p.envelopeId}-${p.year}-${p.month}`, p);
    };
    collect(Movement.from(stored).getPeriods());
    collect(movement.getPeriods());

    const result = movementRepository.updateMovement(movement);
    if (tagIds !== undefined) tagRepository.setTagsForMovement(movement.id, tagIds);
    for (const period of affected.values()) periodSummaryService.periodTouched(period, rechain);
    // A compound child's edit shifts its compound's owner-month collapsed stats (cross-period).
    this.touchCompoundOwner(stored.parentId);

    // Editing income (e.g. raising it) may push an envelope over its cap — re-check the redirect.
    // Gate on the STORED tentative state: a tentative one waits until confirm, which applies it.
    if (movement.isPositive && !stored.isTentative) {
      for (const period of movement.getPeriods()) transferService.redirectOverflowIfNeeded(period);
    }
    if (stored.isTentative && !movement.isTentative) this.confirm(movement.id);
    return result;
  }

  delete(id: number): boolean {
    const stored = existing(movementRepository.getMovementById(id), 'Movement', id);
    const periods = Movement.from(stored).getPeriods();
    const ok = movementRepository.deleteMovement(id);
    for (const period of periods) {
      if (periodSummaryService.checkExists(period)) periodSummaryService.markDirty(period);
    }
    if (stored.parentId != null) {
      this.dissolveIfBelowMinimum(stored.parentId);
      this.touchCompoundOwner(stored.parentId);
    }
    return ok;
  }

  deleteMany(ids: number[]): number {
    const invalid = Array.isArray(ids)
      ? ids.find((id) => !Number.isInteger(id) || id <= 0)
      : String(ids);
    if (invalid !== undefined) {
      throw new AppError(AppErrorCode.ID_INVALID, {
        details: [{ entity: 'Movement', field: 'id', value: invalid }],
      });
    }
    const periods = new Map<string, Period>();
    const parentIds = new Set<number>();
    for (const id of ids) {
      const movement = movementRepository.getMovementById(id);
      if (movement != undefined) {
        if (movement.parentId != null) parentIds.add(movement.parentId);
        for (const period of Movement.from(movement).getPeriods()) {
          periods.set(
            `${period.accountId}-${period.envelopeId}-${period.year}-${period.month}`,
            period,
          );
        }
      }
    }
    const count = movementRepository.deleteManyMovements(ids);
    for (const period of periods.values()) {
      if (periodSummaryService.checkExists(period)) periodSummaryService.markDirty(period);
    }
    for (const parentId of parentIds) {
      this.dissolveIfBelowMinimum(parentId);
      this.touchCompoundOwner(parentId);
    }
    return count;
  }

  /**
   * A parented movement must remain a valid compound child through an edit: it cannot opt out of an
   * anomalous parent (D2), cannot become a split (D12), and — under a cancelable compound — cannot
   * change the single envelope the set shares (D6).
   */
  private assertCompoundChildStillValid(stored: MovementT, next: Movement): void {
    const parentId = stored.parentId;
    if (parentId == null) return;
    const parent = compoundMovementRepository.getById(parentId);
    if (parent == undefined) return; // parent vanished; nothing to enforce
    const child = { entity: 'Movement', field: 'id', value: next.id };
    const compound = { entity: 'CompoundMovement', field: 'id', value: parentId };
    if (parent.isAnomalous && !next.isAnomalous) {
      throw new AppError(AppErrorCode.COMPOUND_ANOMALY_CHILD_CONFLICT, {
        details: [compound, child],
      });
    }
    if (next.isSplitMovement()) {
      throw new AppError(AppErrorCode.COMPOUND_CHILD_SPLIT, { details: [child] });
    }
    if (parent.isCancelable) {
      const before = [...stored.envelopeIdMap.keys()][0];
      const after = [...next.envelopeIdMap.keys()][0];
      if (before !== after) {
        throw new AppError(AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE, {
          details: [
            compound,
            { entity: 'Envelope', field: 'id', value: before },
            { entity: 'Envelope', field: 'id', value: after },
          ],
        });
      }
    }
  }

  /**
   * After a child leaves (deleted or un-parented) a compound with fewer than two members is
   * meaningless, so dissolve it. The surviving child, if any, is un-parented by the `parent_id` FK
   * (`ON DELETE SET NULL`) and keeps its own `isAnomalous` value (D16d).
   */
  private dissolveIfBelowMinimum(parentId: number): void {
    if (movementRepository.countByParent(parentId) < 2) {
      compoundMovementRepository.delete(parentId);
    }
  }

  /** Refreshes a compound's owner-month collapsed statistics after one of its children changed. No-op
   *  when the movement has no parent or the compound has since dissolved. */
  private touchCompoundOwner(parentId: number | null): void {
    if (parentId == null) return;
    const compound = compoundMovementRepository.getById(parentId);
    if (compound != undefined) periodSummaryService.touchCompoundOwnerPeriods(compound);
  }

  suggestNames(text: string, accountId: number, limit?: number): string[] {
    return movementRepository.suggestNames(text, accountId, limit);
  }
}

export const movementService = new MovementService();

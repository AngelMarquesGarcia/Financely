import { CompoundMovementT, MovementT, NewCompoundChild, NewCompoundFields } from '@shared/types';
import { Movement } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import {
  checkBoolean,
  checkDate,
  checkFinal,
  checkInteger,
  checkText,
  existing,
  referenceInvalid,
} from './checks';
import { compoundMovementRepository } from '../repository/compound-movement-repository.service';
import { movementRepository } from '../repository/movement-repository.service';
import { envelopeRepository } from '../repository/envelope-repository.service';
import { DatabaseService } from '../repository/database.service';
import { movementService } from './movement.service';
import { periodSummaryService } from './period-summary.service';

type YM = { year: number; month: number };

type CompoundFields = Pick<CompoundMovementT, 'name' | 'isCancelable' | 'isAnomalous'>;

/** A compound's field rules (docs/functional/rules.md, Compound movement), on create and update. */
function checkFields(c: CompoundFields): void {
  checkText(c.name, 'CompoundMovement', 'name');
  checkBoolean(c.isCancelable, 'CompoundMovement', 'isCancelable');
  checkBoolean(c.isAnomalous, 'CompoundMovement', 'isAnomalous');
}

/** The owner month: both null or both set (FIELDS_INCOMPLETE), the year from 1970, the month 0–11. */
function checkOwner(year: unknown, month: unknown): void {
  checkInteger(year, 'CompoundMovement', 'ownerYear', { min: 1970, optional: true });
  checkInteger(month, 'CompoundMovement', 'ownerMonth', { min: 0, max: 11, optional: true });
  if ((year == null) === (month == null)) return;
  const [set, unset] = year == null ? ['ownerMonth', 'ownerYear'] : ['ownerYear', 'ownerMonth'];
  throw new AppError(AppErrorCode.FIELDS_INCOMPLETE, {
    details: [
      { entity: 'CompoundMovement', field: set },
      { entity: 'CompoundMovement', field: unset },
    ],
  });
}

/** The compound as an error detail: its id when it has one. */
function compoundDetail(id: number | null) {
  return id == null
    ? { entity: 'CompoundMovement' }
    : { entity: 'CompoundMovement', field: 'id', value: id };
}

function movementDetail(id: number) {
  return { entity: 'Movement', field: 'id', value: id };
}

/**
 * Compound movements (CU1 grouping / CU2 cancelable). This service owns the entity and all membership
 * rules; the per-period statistical re-attribution driven by `ownerMonth` lives in the period-summary
 * layer. A compound never moves money — see the decision record for the invariants enforced here
 * (D2 anomaly inheritance, D6 cancelable-single-envelope, D11 owner-month, D12/D16 membership).
 */
export class CompoundMovementService {
  private readonly db = DatabaseService.getInstance().db;

  /**
   * Creates a compound from ≥2 children — existing movements (by id) and/or new ones created on the
   * spot. All children are forced onto one account; a cancelable compound additionally requires one
   * shared envelope. Atomic.
   */
  create(
    fields: NewCompoundFields,
    existingChildIds: number[] = [],
    newChildren: NewCompoundChild[] = [],
  ): number | bigint {
    checkFields(fields);
    const count = existingChildIds.length + newChildren.length;
    if (count < 2) {
      throw new AppError(AppErrorCode.COMPOUND_TOO_FEW_CHILDREN, {
        details: [compoundDetail(null)],
        reason: String(count),
      });
    }

    const existingChildren = existingChildIds.map((id) =>
      existing(movementRepository.getMovementById(id), 'Movement', id),
    );
    for (const nc of newChildren) this.assertNewChildShape(nc);

    // The first existing child's account; with only new children, their envelope's (the movement
    // create checks every new child's envelope against it).
    const accountId =
      existingChildren.length > 0
        ? existingChildren[0].accountId
        : this.newChildAccount(newChildren[0]);
    for (const m of existingChildren) this.assertEligibleExisting(m, accountId, null);

    // Known before insert: the descriptors the cancelable-envelope check and the owner month need.
    const envelopes = [
      ...existingChildren.map((m) => this.onlyEnvelope(m.envelopeIdMap)),
      ...newChildren.map((nc) => this.onlyEnvelope(nc.envelopeIdMap)),
    ];
    const months: YM[] = [
      ...existingChildren.map((m) => this.ymOf(m.date)),
      ...newChildren.map((nc) => this.ymOf(nc.date)),
    ];
    if (fields.isCancelable) this.assertOneEnvelope(null, envelopes);
    const owner = this.resolveOwner(fields.ownerYear, fields.ownerMonth, months);

    return this.db.transaction(() => {
      // An anomalous compound's children are anomalous before they join it (writing order:
      // COMPOUND_ANOMALY_CHILD_CONFLICT is checked row by row); new ones are born so.
      if (fields.isAnomalous) {
        for (const m of existingChildren) if (!m.isAnomalous) this.forceChildAnomalous(m);
      }
      const compoundId = Number(
        compoundMovementRepository.insert({
          accountId,
          name: fields.name.trim(),
          isCancelable: fields.isCancelable,
          ownerYear: owner.year,
          ownerMonth: owner.month,
          isAnomalous: fields.isAnomalous,
          notes: fields.notes,
        }),
      );

      for (const nc of newChildren) {
        const newId = this.createChildMovement(nc, accountId, fields.isAnomalous);
        movementRepository.setParent(Number(newId), compoundId);
      }
      for (const id of existingChildIds) movementRepository.setParent(id, compoundId);
      // A set rule (docs/functional/rules-enforcement.md): count the children actually written.
      compoundMovementRepository.recheckChildCount(compoundId);

      const compound = compoundMovementRepository.getById(compoundId)!;
      this.refreshCompoundStats(compound, movementRepository.getByParent(compoundId));
      return compoundId;
    })();
  }

  getAll(): CompoundMovementT[] {
    return compoundMovementRepository.getAll();
  }

  getById(id: number): CompoundMovementT | undefined {
    return compoundMovementRepository.getById(id);
  }

  /** Every member movement of the compound. */
  getChildren(id: number): MovementT[] {
    return movementRepository.getByParent(id);
  }

  /** Links an existing movement into the compound (D12 eligibility + D6 envelope + D2 inheritance). */
  addMember(compoundId: number, movementId: number): void {
    const compound = this.getCompoundOrThrow(compoundId);
    const movement = existing(
      movementRepository.getMovementById(movementId),
      'Movement',
      movementId,
    );
    this.assertEligibleExisting(movement, compound.accountId, compoundId);
    if (compound.isCancelable)
      this.assertMatchesCompoundEnvelope(compoundId, movement.envelopeIdMap);

    this.db.transaction(() => {
      // Anomalous before it joins an anomalous compound (writing order).
      if (compound.isAnomalous && !movement.isAnomalous) this.forceChildAnomalous(movement);
      movementRepository.setParent(movementId, compoundId);
      this.refreshCompoundStats(compound, [movementRepository.getMovementById(movementId)!]);
    })();
  }

  /** Creates a new movement directly inside the compound. */
  createMember(compoundId: number, child: NewCompoundChild): number | bigint {
    const compound = this.getCompoundOrThrow(compoundId);
    this.assertNewChildShape(child);
    if (compound.isCancelable) this.assertMatchesCompoundEnvelope(compoundId, child.envelopeIdMap);

    return this.db.transaction(() => {
      const newId = this.createChildMovement(child, compound.accountId, compound.isAnomalous);
      movementRepository.setParent(Number(newId), compoundId);
      this.refreshCompoundStats(compound, [movementRepository.getMovementById(Number(newId))!]);
      return newId;
    })();
  }

  /** Un-parents a member. Drops below two ⇒ the compound dissolves (survivor un-parented, D16a). */
  removeMember(compoundId: number, movementId: number): void {
    const compound = this.getCompoundOrThrow(compoundId);
    const movement = existing(
      movementRepository.getMovementById(movementId),
      'Movement',
      movementId,
    );
    if (movement.parentId !== compoundId) {
      throw new AppError(AppErrorCode.COMPOUND_CHILD_NOT_MEMBER, {
        details: [movementDetail(movementId), compoundDetail(compoundId)],
      });
    }

    this.db.transaction(() => {
      movementRepository.setParent(movementId, null);
      if (movementRepository.countByParent(compoundId) < 2) {
        const survivors = movementRepository.getByParent(compoundId);
        for (const child of survivors) movementRepository.setParent(child.id, null);
        compoundMovementRepository.delete(compoundId);
        // The set is gone: the removed member and any survivor now count normally in their months.
        for (const m of [movement, ...survivors]) this.refreshOwnPeriods(m);
        return;
      }
      // The removed child may have been the owner month's only member — re-anchor if needed (D11).
      this.revalidateOwnerMonth(compound);
      this.refreshCompoundStats(compoundMovementRepository.getById(compoundId)!, [movement]);
    })();
  }

  /** Updates editable fields (name, notes, cancelable, anomalous, owner month). Account is FINAL. */
  update(compound: CompoundMovementT): boolean {
    const stored = this.getCompoundOrThrow(compound.id);
    checkFinal(stored.accountId, compound.accountId, 'CompoundMovement', 'accountId');
    checkFields(compound);
    checkOwner(compound.ownerYear, compound.ownerMonth);

    const children = movementRepository.getByParent(compound.id);
    if (compound.isCancelable) {
      this.assertOneEnvelope(
        compound.id,
        children.map((m) => this.onlyEnvelope(m.envelopeIdMap)),
      );
    }

    return this.db.transaction(() => {
      // Children first, then the compound (writing order: COMPOUND_ANOMALY_CHILD_CONFLICT).
      if (compound.isAnomalous) {
        for (const m of children) if (!m.isAnomalous) this.forceChildAnomalous(m);
      }
      const ok = compoundMovementRepository.update({
        ...compound,
        accountId: stored.accountId,
        name: compound.name.trim(),
      });
      // Owner month / cancelable may have changed: recompute the children's and both owners' periods.
      this.refreshCompoundStats(compoundMovementRepository.getById(compound.id)!, children);
      periodSummaryService.touchCompoundOwnerPeriods(stored);
      return ok;
    })();
  }

  /**
   * Deletes the compound. With `deleteChildren` the member movements are deleted too; otherwise they
   * survive, un-parented, keeping their own `isAnomalous` (D16d). The compound row is removed first so
   * its `parent_id` FK un-parents the children (`SET NULL`) — that stops per-child deletion from
   * re-triggering the auto-dissolve on an already-gone compound.
   */
  delete(id: number, deleteChildren: boolean): boolean {
    const compound = this.getCompoundOrThrow(id);
    return this.db.transaction(() => {
      const children = movementRepository.getByParent(id);
      const ok = compoundMovementRepository.delete(id);
      if (deleteChildren) for (const child of children) movementService.delete(child.id);
      // The compound is gone: recompute the former owner-month mirror, and — when the children
      // survive — their own periods too, since all of them now count without the re-attribution.
      periodSummaryService.touchCompoundOwnerPeriods(compound);
      if (!deleteChildren) for (const child of children) this.refreshOwnPeriods(child);
      return ok;
    })();
  }

  // ── internals ─────────────────────────────────────────────────────────────────────────────────

  private getCompoundOrThrow(id: number): CompoundMovementT {
    return existing(compoundMovementRepository.getById(id), 'CompoundMovement', id);
  }

  /**
   * A selectable existing movement must be on the compound's account and be a plain, unattached
   * movement (D12). `compoundId` is null while the compound is being created.
   */
  private assertEligibleExisting(m: MovementT, accountId: number, compoundId: number | null): void {
    if (m.accountId !== accountId) {
      throw new AppError(AppErrorCode.REFERENCE_CROSS_ACCOUNT, {
        details: [
          { entity: 'Movement', field: 'accountId', value: m.accountId },
          { entity: 'CompoundMovement', field: 'accountId', value: accountId },
        ],
        message: `movement ${m.id}`,
      });
    }
    const child = [movementDetail(m.id)];
    if (m.envelopeIdMap.size !== 1) {
      throw new AppError(AppErrorCode.COMPOUND_CHILD_SPLIT, { details: child });
    }
    if (m.templateId != null) {
      throw new AppError(AppErrorCode.COMPOUND_CHILD_PERIODIC, { details: child });
    }
    if (m.isTentative)
      throw new AppError(AppErrorCode.COMPOUND_CHILD_TENTATIVE, { details: child });
    if (m.parentId != null) {
      throw new AppError(AppErrorCode.COMPOUND_CHILD_ALREADY_PARENTED, {
        details: [
          movementDetail(m.id),
          { entity: 'Movement', field: 'parentId', value: m.parentId },
        ],
        message: compoundId == null ? undefined : `joining compound ${compoundId}`,
      });
    }
  }

  /** A new child has one allocation (its other fields are the movement create's to check). */
  private assertNewChildShape(child: NewCompoundChild): void {
    const map: unknown = child?.envelopeIdMap;
    if (!(map instanceof Map) || map.size === 0) {
      throw new AppError(AppErrorCode.FIELD_REQUIRED, {
        details: [{ entity: 'Movement', field: 'envelopeIdMap' }],
      });
    }
    if (map.size !== 1) {
      throw new AppError(AppErrorCode.COMPOUND_CHILD_SPLIT, {
        details: [{ entity: 'Movement' }],
        message: 'a new child',
      });
    }
    checkDate(child.date, 'Movement', 'date');
  }

  /** The account of a new child's envelope: the compound's when every child is new. */
  private newChildAccount(child: NewCompoundChild): number {
    const envelopeId = this.onlyEnvelope(child.envelopeIdMap);
    checkInteger(envelopeId, 'Movement', 'envelopeIdMap');
    const accountId = envelopeRepository.getAccountId(envelopeId);
    if (accountId == undefined) {
      throw referenceInvalid('Movement', 'envelopeIdMap', envelopeId, 'Envelope');
    }
    return accountId;
  }

  /** A cancelable compound's children share one envelope (COMPOUND_CANCELABLE_MULTI_ENVELOPE). */
  private assertOneEnvelope(compoundId: number | null, envelopes: number[]): void {
    const distinct = [...new Set(envelopes)];
    if (distinct.length <= 1) return;
    throw new AppError(AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE, {
      details: [
        compoundDetail(compoundId),
        ...distinct.map((id) => ({ entity: 'Envelope', field: 'id', value: id })),
      ],
    });
  }

  /** A cancelable compound's new member must use the envelope its children share. */
  private assertMatchesCompoundEnvelope(compoundId: number, map: Map<number, number>): void {
    const children = movementRepository.getByParent(compoundId);
    this.assertOneEnvelope(compoundId, [
      ...children.map((m) => this.onlyEnvelope(m.envelopeIdMap)),
      this.onlyEnvelope(map),
    ]);
  }

  private createChildMovement(
    child: NewCompoundChild,
    accountId: number,
    parentAnomalous: boolean,
  ): number | bigint {
    return movementService.create(
      accountId,
      child.name,
      child.concept,
      child.quantityCents,
      child.isPositive,
      child.date,
      child.categoryId,
      child.envelopeIdMap,
      child.additionalNotes,
      parentAnomalous || (child.isAnomalous ?? false),
      null,
      false,
    );
  }

  /** Forces a child anomalous through the normal update path (refreshes its periods' anomaly mirror). */
  private forceChildAnomalous(m: MovementT): void {
    movementService.update(Movement.from({ ...m, isAnomalous: true }));
  }

  /**
   * Re-marks the compound-adjusted statistics MODIFIED for every period affected by a membership
   * change: each listed child's own periods (their re-attribution changed) plus the compound's
   * owner-month periods (the injection changed). Stats-only — no balance re-chain.
   */
  private refreshCompoundStats(compound: CompoundMovementT, children: MovementT[]): void {
    for (const child of children) this.refreshOwnPeriods(child);
    periodSummaryService.touchCompoundOwnerPeriods(compound);
  }

  private refreshOwnPeriods(m: MovementT): void {
    for (const period of Movement.from(m).getPeriods())
      periodSummaryService.periodTouched(period, false);
  }

  private revalidateOwnerMonth(compound: CompoundMovementT): void {
    if (compound.ownerYear == null || compound.ownerMonth == null) return;
    const months = movementRepository.getByParent(compound.id).map((m) => this.ymOf(m.date));
    if (months.length === 0) return;
    const stillValid = months.some(
      (ym) => ym.year === compound.ownerYear && ym.month === compound.ownerMonth,
    );
    if (stillValid) return;
    const earliest = this.earliest(months);
    compoundMovementRepository.update({
      ...compound,
      ownerYear: earliest.year,
      ownerMonth: earliest.month,
    });
  }

  /**
   * The owner month at create: `undefined` (both) ⇒ the earliest child month; otherwise as given,
   * checked (any month: it needn't be one of the children's, rules.md).
   */
  private resolveOwner(
    y: number | null | undefined,
    mo: number | null | undefined,
    months: YM[],
  ): { year: number | null; month: number | null } {
    if (y === undefined && mo === undefined) return this.earliest(months);
    checkOwner(y ?? null, mo ?? null);
    return { year: y ?? null, month: mo ?? null };
  }

  private onlyEnvelope(map: Map<number, number>): number {
    return [...map.keys()][0];
  }

  private ymOf(date: Date): YM {
    return { year: date.getFullYear(), month: date.getMonth() };
  }

  private earliest(months: YM[]): YM {
    return months.reduce((a, b) =>
      b.year < a.year || (b.year === a.year && b.month < a.month) ? b : a,
    );
  }
}

export const compoundMovementService = new CompoundMovementService();

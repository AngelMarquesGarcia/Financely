import {
  CompoundMembersEdit,
  CompoundMovementT,
  MovementT,
  NewCompoundChild,
  NewCompoundFields,
  OwnerMonth,
  YearMonth,
} from '@shared/types';
import { compareYearMonth, monthOfOwner, sameYearMonth, yearMonthOf } from '@shared/year-month';
import { Movement } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import {
  checkBoolean,
  checkDate,
  checkFinal,
  checkInteger,
  checkText,
  checkYearMonth,
  existing,
  referenceInvalid,
} from './checks';
import { compoundMovementRepository } from '../repository/compound-movement-repository.service';
import { movementRepository } from '../repository/movement-repository.service';
import { envelopeRepository } from '../repository/envelope-repository.service';
import { DatabaseService } from '../repository/database.service';
import { movementService } from './movement.service';
import { periodSummaryService } from './period-summary.service';

type CompoundFields = Pick<CompoundMovementT, 'name' | 'isCancelable' | 'isAnomalous'>;

/** A compound's field rules (docs/functional/backend/rules.md, Compound movement), on create and update. */
function checkFields(c: CompoundFields): void {
  checkText(c.name, 'CompoundMovement', 'name');
  checkBoolean(c.isCancelable, 'CompoundMovement', 'isCancelable');
  checkBoolean(c.isAnomalous, 'CompoundMovement', 'isAnomalous');
}

/** The owner month: null (each in its own), 'yearly' or a `YearMonth` from 1970. */
function checkOwner(ownerMonth: unknown): void {
  if (ownerMonth === 'yearly') return;
  checkYearMonth(ownerMonth, 'CompoundMovement', 'ownerMonth', { optional: true });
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
    const months: YearMonth[] = [
      ...existingChildren.map((m) => yearMonthOf(m.date)),
      ...newChildren.map((nc) => yearMonthOf(nc.date)),
    ];
    if (fields.isCancelable) this.assertOneEnvelope(null, envelopes);
    const ownerMonth = this.resolveOwner(fields.ownerMonth, months);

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
          ownerMonth,
          isAnomalous: fields.isAnomalous,
          notes: fields.notes,
        }),
      );

      for (const nc of newChildren) {
        const newId = this.createChildMovement(nc, accountId, fields.isAnomalous);
        movementRepository.setParent(Number(newId), compoundId);
      }
      for (const id of existingChildIds) movementRepository.setParent(id, compoundId);
      // A set rule (docs/functional/backend/rules-enforcement.md): count the children actually written.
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
    this.addMembers(compoundId, [movementId]);
  }

  /** Creates a new movement directly inside the compound. */
  createMember(compoundId: number, child: NewCompoundChild): number | bigint {
    return this.createMembers(compoundId, [child])[0];
  }

  /** Un-parents a member. Drops below two ⇒ the compound dissolves (survivor un-parented, D16a). */
  removeMember(compoundId: number, movementId: number): void {
    this.removeMembers(compoundId, [movementId]);
  }

  /** `addMember` for several: all of them, or none. */
  addMembers(compoundId: number, movementIds: number[]): void {
    const compound = this.getCompoundOrThrow(compoundId);
    const movements = movementIds.map((id) =>
      existing(movementRepository.getMovementById(id), 'Movement', id),
    );
    for (const m of movements) this.assertEligibleExisting(m, compound.accountId, compoundId);
    if (compound.isCancelable) {
      this.assertMatchCompoundEnvelope(
        compoundId,
        movements.map((m) => m.envelopeIdMap),
      );
    }

    this.db.transaction(() => {
      for (const m of movements) {
        // Anomalous before it joins an anomalous compound (writing order).
        if (compound.isAnomalous && !m.isAnomalous) this.forceChildAnomalous(m);
        movementRepository.setParent(m.id, compoundId);
      }
      this.refreshCompoundStats(compound, movements);
    })();
  }

  /** `createMember` for several: all of them, or none. Their ids, in the same order. */
  createMembers(compoundId: number, children: NewCompoundChild[]): (number | bigint)[] {
    const compound = this.getCompoundOrThrow(compoundId);
    for (const child of children) this.assertNewChildShape(child);
    if (compound.isCancelable) {
      this.assertMatchCompoundEnvelope(
        compoundId,
        children.map((child) => child.envelopeIdMap),
      );
    }

    return this.db.transaction(() => {
      const ids = children.map((child) => {
        const id = this.createChildMovement(child, compound.accountId, compound.isAnomalous);
        movementRepository.setParent(Number(id), compoundId);
        return id;
      });
      this.refreshCompoundStats(
        compound,
        ids.map((id) => movementRepository.getMovementById(Number(id))!),
      );
      return ids;
    })();
  }

  /** `removeMember` for several: all of them, or none. Below two are left ⇒ the compound dissolves. */
  removeMembers(compoundId: number, movementIds: number[]): void {
    const compound = this.getCompoundOrThrow(compoundId);
    const removed = this.membersOrThrow(compoundId, movementIds);

    this.db.transaction(() => {
      // Before unlinking: which envelope's summary it counts in is read from its members.
      periodSummaryService.touchCompoundOwnerPeriods(compound);
      for (const m of removed) movementRepository.setParent(m.id, null);
      if (movementRepository.countByParent(compoundId) < 2) {
        const survivors = movementRepository.getByParent(compoundId);
        for (const child of survivors) movementRepository.setParent(child.id, null);
        compoundMovementRepository.delete(compoundId);
        // The set is gone: the removed members and any survivor now count normally in their months.
        for (const m of [...removed, ...survivors]) this.refreshOwnPeriods(m);
        return;
      }
      // A removed child may have been the owner month's only member — re-anchor if needed (D11).
      this.revalidateOwnerMonth(compound);
      this.refreshCompoundStats(compoundMovementRepository.getById(compoundId)!, removed);
    })();
  }

  /**
   * The whole of an edit at once: `update`, and the members that leave, join or are created. All of it
   * or nothing. What's checked is the result, not the steps: every member can be replaced without
   * dissolving the compound. The owner month is the one given, even if no member is in it.
   *
   * The order matters: the ones that leave go first, so they neither stop it from becoming cancelable
   * nor are marked anomalous with it; the ones that join go last, so they follow the new attributes.
   */
  saveEdit(compound: CompoundMovementT, members: CompoundMembersEdit): void {
    const { addIds, newChildren, removeIds } = members;
    const stored = this.getCompoundOrThrow(compound.id);
    const removed = this.membersOrThrow(compound.id, removeIds);

    this.db.transaction(() => {
      // Before unlinking, as in removeMembers.
      periodSummaryService.touchCompoundOwnerPeriods(stored);
      for (const m of removed) movementRepository.setParent(m.id, null);
      this.update(compound);
      this.addMembers(compound.id, addIds);
      this.createMembers(compound.id, newChildren);
      // A set rule (docs/functional/backend/rules-enforcement.md): count the children actually written.
      compoundMovementRepository.recheckChildCount(compound.id);
      for (const m of removed) this.refreshOwnPeriods(m);
    })();
  }

  /** Updates editable fields (name, notes, cancelable, anomalous, owner month). Account is FINAL. */
  update(compound: CompoundMovementT): boolean {
    const stored = this.getCompoundOrThrow(compound.id);
    checkFinal(stored.accountId, compound.accountId, 'CompoundMovement', 'accountId');
    checkFields(compound);
    checkOwner(compound.ownerMonth);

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

  /** A cancelable compound's new members must use the envelope its children share. */
  private assertMatchCompoundEnvelope(compoundId: number, maps: Map<number, number>[]): void {
    const children = movementRepository.getByParent(compoundId).map((m) => m.envelopeIdMap);
    this.assertOneEnvelope(
      compoundId,
      [...children, ...maps].map((map) => this.onlyEnvelope(map)),
    );
  }

  /** The movements, which must exist and be in the compound (COMPOUND_CHILD_NOT_MEMBER). */
  private membersOrThrow(compoundId: number, movementIds: number[]): MovementT[] {
    return movementIds.map((id) => {
      const movement = existing(movementRepository.getMovementById(id), 'Movement', id);
      if (movement.parentId === compoundId) return movement;
      throw new AppError(AppErrorCode.COMPOUND_CHILD_NOT_MEMBER, {
        details: [movementDetail(id), compoundDetail(compoundId)],
      });
    });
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
      child.tagIds,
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
    const owner = monthOfOwner(compound.ownerMonth);
    if (owner == null) return;
    const months = movementRepository.getByParent(compound.id).map((m) => yearMonthOf(m.date));
    if (months.length === 0) return;
    if (months.some((ym) => sameYearMonth(ym, owner))) return;
    compoundMovementRepository.update({ ...compound, ownerMonth: this.earliest(months) });
  }

  /**
   * The owner month at create: `undefined` ⇒ the earliest child month; otherwise as given, checked
   * (any month: it needn't be one of the children's, rules.md).
   */
  private resolveOwner(ownerMonth: OwnerMonth | undefined, months: YearMonth[]): OwnerMonth {
    if (ownerMonth === undefined) return this.earliest(months);
    checkOwner(ownerMonth);
    return ownerMonth;
  }

  private onlyEnvelope(map: Map<number, number>): number {
    return [...map.keys()][0];
  }

  private earliest(months: YearMonth[]): YearMonth {
    return months.reduce((a, b) => (compareYearMonth(b, a) < 0 ? b : a));
  }
}

export const compoundMovementService = new CompoundMovementService();

import { Injectable } from '@angular/core';
import { from, type Observable } from 'rxjs';
import {
  Account,
  Category,
  CompoundMovement,
  Envelope,
  Movement,
  PeriodicMovement,
  PeriodSummary,
  Tag,
} from '@shared/domain';
import { AppError } from '@shared/error-codes';
import type { IpcResult } from '@shared/ipc-result';
import type { DevFailure } from '@shared/interfaces';
import type {
  CompoundMembersEdit,
  CompoundMovementT,
  MovementFilter,
  MovementT,
  NewCompoundChild,
  NewCompoundFields,
  PeriodicMovementT,
  PeriodicStartT,
} from '@shared/types';

/**
 * RxJS wrapper over the contextBridge API (see docs/functional/backend/API_CONTRACT.md). Grows as screens need
 * it. Entities arrive as plain `*T` objects (the wire format); every method that returns entities
 * rebuilds their domain classes (`X.from`), so the renderer always gets `Movement`, `Account`… with
 * their methods.
 */
@Injectable({ providedIn: 'root' })
export class ElectronService {
  /** False when the renderer runs outside Electron (plain `ng serve` in a browser). */
  readonly available = typeof window !== 'undefined' && 'movements' in window;

  /**
   * Turns a backend call into an Observable of its data. The backend answers every call with an
   * envelope (IpcResult). Unwrapping happens on the Promise itself, so it runs once whether or not
   * anyone subscribes: on success the Observable emits the data; on failure it errors with an
   * AppError rebuilt from the code, severity, details and reason the backend sent. A subscriber's `error:` callback
   * gets it; with no subscriber, the global ErrorHandler does (docs/functional/shared/error-handling.md).
   * Calls start right away, not on subscribe.
   */
  private call<T>(request: Promise<IpcResult<T>>): Observable<T>;
  private call<T, R>(request: Promise<IpcResult<T>>, convert: (data: T) => R): Observable<R>;
  private call<T, R>(request: Promise<IpcResult<T>>, convert?: (data: T) => R) {
    const data = request.then(unwrap);
    return from(convert ? data.then(convert) : data);
  }

  getAccounts() {
    return this.call(window.accounts.getAll(), (list) => list.map(Account.from));
  }

  getEnvelopes() {
    return this.call(window.envelopes.getAll(), (list) => list.map(Envelope.from));
  }

  getCategories() {
    return this.call(window.categories.getAll(), (list) => list.map(Category.from));
  }

  getPeriodSummaries() {
    return this.call(window.periodSummaries.getAll(), (list) => list.map(PeriodSummary.from));
  }

  getMovements(filter?: MovementFilter) {
    return this.call(window.movements.getAll(filter), (list) => list.map(Movement.from));
  }

  getTagsForMovements(ids: number[]) {
    return this.call(window.tags.getForMovements(ids), (byMovement) =>
      mapValues(byMovement, (tags) => tags.map(Tag.from)),
    );
  }

  /** Saves a new movement and its tags. Gives its id. */
  createMovement(
    m: Omit<MovementT, 'id' | 'templateId' | 'isTentative' | 'parentId'>,
    tagIds: number[],
  ) {
    return this.call(
      window.movements.create(
        m.accountId,
        m.name,
        m.concept,
        m.quantityCents,
        m.isPositive,
        m.date,
        m.categoryId,
        m.envelopeIdMap,
        m.additionalNotes,
        m.isAnomalous,
        tagIds,
      ),
      Number,
    );
  }

  /**
   * Saves a movement and its tags (without `tagIds` they stay). With `isTentative: false` on a
   * tentative one, it confirms it too. It doesn't give the movement back: ask for it again.
   */
  updateMovement(movement: MovementT, tagIds?: number[]) {
    return this.call(window.movements.update(movement, tagIds), () => undefined);
  }

  /** Names already used in the account that contain the text, the most used first. */
  suggestMovementNames(text: string, accountId: number) {
    return this.call(window.movements.suggestNames(text, accountId));
  }

  confirmMovement(id: number) {
    return this.call(window.movements.confirm(id));
  }

  deleteMovement(id: number) {
    return this.call(window.movements.delete(id));
  }

  getPeriodicMovements() {
    return this.call(window.periodicMovements.getAll(), (list) => list.map(PeriodicMovement.from));
  }

  /**
   * Saves a new periodic movement and its tags. Gives its id. With a `start` in the past, its movements
   * up to today are created confirmed; if an earlier tentative one forbids it, it's refused with
   * `MOVEMENT_TENTATIVE_NOT_LAST`, and nothing is created: `start.asTentative` creates tentative the ones from its month on.
   */
  createPeriodicMovement(
    p: Omit<PeriodicMovementT, 'id' | 'active' | 'lastCreatedMonth' | 'startMonth'>,
    tagIds: number[],
    start?: PeriodicStartT,
  ) {
    return this.call(window.periodicMovements.create(p, tagIds, start), Number);
  }

  runDuePeriodicMovements() {
    return this.call(window.periodicMovements.runDue());
  }

  getCompoundMovements() {
    return this.call(window.compoundMovements.getAll(), (list) => list.map(CompoundMovement.from));
  }

  /** Creates a group with these movements: existing ones, and new ones created with it. Gives its id. */
  createCompoundMovement(
    fields: NewCompoundFields,
    movementIds: number[],
    newMovements: NewCompoundChild[],
  ) {
    return this.call(window.compoundMovements.create(fields, movementIds, newMovements), Number);
  }

  /** Saves a group's edit, its own data and its movements, all or nothing. */
  saveCompoundEdit(compound: CompoundMovementT, members: CompoundMembersEdit) {
    return this.call(window.compoundMovements.saveEdit(compound, members));
  }

  /** Adds existing movements to a group: all of them, or none. */
  addToCompound(compoundId: number, movementIds: number[]) {
    return this.call(window.compoundMovements.addMembers(compoundId, movementIds));
  }

  /**
   * Creates this month's instance now, born confirmed ("received"). Without overrides: dated today, with
   * the template's amount and envelopes.
   */
  receivePeriodicEarly(
    id: number,
    date?: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ) {
    return this.call(
      window.periodicMovements.instantiateCurrentMonthEarly(id, date, amountCents, envelopeIdMap),
    );
  }

  skipPeriodicThisMonth(id: number) {
    return this.call(window.periodicMovements.skipCurrentMonth(id));
  }

  /** DEV ONLY: a backend call that fails on purpose (the /test/logging-and-errors page). */
  devFail(kind: DevFailure) {
    return this.call(window.dev.fail(kind));
  }
}

function mapValues<V, W>(record: Record<number, V>, fn: (v: V) => W): Record<number, W> {
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, fn(v)]));
}

/** Envelope → its data, or throws the AppError the backend described. */
export function unwrap<T>(result: IpcResult<T>): T {
  if (result.ok) return result.data;
  throw new AppError(result.code, {
    severity: result.severity,
    details: result.details,
    reason: result.reason,
  });
}

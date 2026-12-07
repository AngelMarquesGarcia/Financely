import { Injectable } from '@angular/core';
import { from, type Observable } from 'rxjs';
import { AppError } from '@shared/error-codes';
import type { IpcResult } from '@shared/ipc-result';
import type { DevFailure } from '@shared/interfaces';
import type { MovementFilter } from '@shared/types';

/** RxJS wrapper over the contextBridge API (see docs/functional/API_CONTRACT.md). Grows as screens need it. */
@Injectable({ providedIn: 'root' })
export class ElectronService {
  /** False when the renderer runs outside Electron (plain `ng serve` in a browser). */
  readonly available = typeof window !== 'undefined' && 'movements' in window;

  /**
   * Turns a backend call into an Observable of its data. The backend answers every call with an
   * envelope (IpcResult). Unwrapping happens on the Promise itself, so it runs once whether or not
   * anyone subscribes: on success the Observable emits the data; on failure it errors with an
   * AppError rebuilt from the code, severity, details and reason the backend sent. A subscriber's `error:` callback
   * gets it; with no subscriber, the global ErrorHandler does (docs/functional/error-handling.md).
   * Calls start right away, not on subscribe.
   */
  private call<T>(request: Promise<IpcResult<T>>): Observable<T> {
    return from(request.then(unwrap));
  }

  getAccounts() {
    return this.call(window.accounts.getAll());
  }

  getEnvelopes() {
    return this.call(window.envelopes.getAll());
  }

  getCategories() {
    return this.call(window.categories.getAll());
  }

  getPeriodSummaries() {
    return this.call(window.periodSummaries.getAll());
  }

  getMovements(filter?: MovementFilter) {
    return this.call(window.movements.getAll(filter));
  }

  getTagsForMovements(ids: number[]) {
    return this.call(window.tags.getForMovements(ids));
  }

  confirmMovement(id: number) {
    return this.call(window.movements.confirm(id));
  }

  deleteMovement(id: number) {
    return this.call(window.movements.delete(id));
  }

  getPeriodicMovements() {
    return this.call(window.periodicMovements.getAll());
  }

  runDuePeriodicMovements() {
    return this.call(window.periodicMovements.runDue());
  }

  /** Creates this month's instance now, born confirmed ("received"). */
  receivePeriodicEarly(id: number) {
    return this.call(window.periodicMovements.instantiateCurrentMonthEarly(id));
  }

  skipPeriodicThisMonth(id: number) {
    return this.call(window.periodicMovements.skipCurrentMonth(id));
  }

  /** DEV ONLY: a backend call that fails on purpose (the /test/logging-and-errors page). */
  devFail(kind: DevFailure) {
    return this.call(window.dev.fail(kind));
  }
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

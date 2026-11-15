import { Injectable } from '@angular/core';
import { from } from 'rxjs';
import type { MovementFilter } from '@shared/types';

/** RxJS wrapper over the contextBridge API (see docs/functional/API_CONTRACT.md). Grows as screens need it. */
@Injectable({ providedIn: 'root' })
export class ElectronService {
  /** False when the renderer runs outside Electron (plain `ng serve` in a browser). */
  readonly available = typeof window !== 'undefined' && 'movements' in window;

  getAccounts() {
    return from(window.accounts.getAll());
  }

  getEnvelopes() {
    return from(window.envelopes.getAll());
  }

  getCategories() {
    return from(window.categories.getAll());
  }

  getPeriodSummaries() {
    return from(window.periodSummaries.getAll());
  }

  getMovements(filter?: MovementFilter) {
    return from(window.movements.getAll(filter));
  }

  getTagsForMovements(ids: number[]) {
    return from(window.tags.getForMovements(ids));
  }

  confirmMovement(id: number) {
    return from(window.movements.confirm(id));
  }

  deleteMovement(id: number) {
    return from(window.movements.delete(id));
  }

  getPeriodicMovements() {
    return from(window.periodicMovements.getAll());
  }

  runDuePeriodicMovements() {
    return from(window.periodicMovements.runDue());
  }

  /** Creates this month's instance now, born confirmed ("received"). */
  receivePeriodicEarly(id: number) {
    return from(window.periodicMovements.instantiateCurrentMonthEarly(id));
  }

  skipPeriodicThisMonth(id: number) {
    return from(window.periodicMovements.skipCurrentMonth(id));
  }
}

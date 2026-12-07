import { PeriodicMovementT, TagT } from '@shared/types';
import { PeriodicMovement } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import {
  checkBoolean,
  checkDate,
  checkFinal,
  checkInteger,
  checkText,
  checkTogether,
  duplicate,
  existing,
  referenceInvalid,
} from './checks';
import { periodicMovementRepository } from '../repository/periodic-movement-repository.service';
import { movementRepository } from '../repository/movement-repository.service';
import { tagRepository } from '../repository/tag-repository.service';
import { accountRepository } from '../repository/account-repository.service';
import { categoryRepository } from '../repository/category-repository.service';
import { dateToISO } from '../repository/date-utils';
import { checkAllocations, checkNotBeforeStarts, movementService } from './movement.service';

/** Fields the caller supplies on create; the rest (id, active, start anchor, cursor) are managed. */
type NewPeriodicTemplate = Omit<
  PeriodicMovementT,
  'id' | 'active' | 'lastCreatedYear' | 'lastCreatedMonth' | 'startYear' | 'startMonth'
>;

const ENTITY = 'PeriodicMovement';

function nextPeriod(year: number, month: number): { year: number; month: number } {
  return month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 };
}

/** (y1,m1) <= (y2,m2) */
function periodLE(y1: number, m1: number, y2: number, m2: number): boolean {
  return y1 < y2 || (y1 === y2 && m1 <= m2);
}

/**
 * A template's field rules (docs/functional/rules.md, Periodic movement), on create and update: the
 * references exist, the envelopes are in its account, the shares add up. `id` is null on create.
 */
function checkFields(t: NewPeriodicTemplate, id: number | null): void {
  checkInteger(t.accountId, ENTITY, 'accountId');
  if (accountRepository.getAccountById(t.accountId) == undefined) {
    throw referenceInvalid(ENTITY, 'accountId', t.accountId, 'Account');
  }
  checkText(t.name, ENTITY, 'name');
  checkInteger(t.quantityCents, ENTITY, 'quantityCents', { cents: true, min: 1 });
  checkBoolean(t.isPositive, ENTITY, 'isPositive');
  checkInteger(t.dayOfMonth, ENTITY, 'dayOfMonth', { min: 1, max: 31 });
  checkInteger(t.categoryId, ENTITY, 'categoryId');
  if (categoryRepository.getCategoryById(t.categoryId) == undefined) {
    throw referenceInvalid(ENTITY, 'categoryId', t.categoryId, 'Category');
  }
  checkAllocations(t.envelopeIdMap, t.accountId, t.quantityCents, id, ENTITY);
}

/** The managed fields an update carries: active, the start month and the cursor. */
function checkSchedule(t: PeriodicMovementT): void {
  checkBoolean(t.active, ENTITY, 'active');
  checkInteger(t.startYear, ENTITY, 'startYear', { min: 1970 });
  checkInteger(t.startMonth, ENTITY, 'startMonth', { min: 0, max: 11 });
  checkInteger(t.lastCreatedYear, ENTITY, 'lastCreatedYear', { min: 1970, optional: true });
  checkInteger(t.lastCreatedMonth, ENTITY, 'lastCreatedMonth', {
    min: 0,
    max: 11,
    optional: true,
  });
  checkTogether(
    t.lastCreatedYear,
    t.lastCreatedMonth,
    ENTITY,
    'lastCreatedYear',
    'lastCreatedMonth',
  );
}

/**
 * DATE_BEFORE_START: its first instance (the start month, on its day of month, clamped) not before
 * its account's or its envelopes' creation dates, so generating it is never refused.
 */
function checkFirstInstance(t: NewPeriodicTemplate, startYear: number, startMonth: number): void {
  const lastDay = new Date(startYear, startMonth + 1, 0).getDate();
  const first = new Date(startYear, startMonth, Math.min(t.dayOfMonth, lastDay));
  const account = accountRepository.getAccountById(t.accountId)!;
  checkNotBeforeStarts(first, ENTITY, 'startMonth', account, t.envelopeIdMap.keys());
}

/** UNIQUE name: another template (not `id`) with it is a DUPLICATE. */
function checkNameFree(name: string, id: number | null): void {
  const byName = periodicMovementRepository.getByName(name);
  if (byName != undefined && byName.id !== id) throw duplicate(ENTITY, 'name', name);
}

export class PeriodicMovementService {
  create(fields: NewPeriodicTemplate, tagIds: number[] = []): number | bigint {
    checkFields(fields, null);
    const name = fields.name.trim();
    checkNameFree(name, null);
    const now = new Date();
    checkFirstInstance(fields, now.getFullYear(), now.getMonth());
    const id = periodicMovementRepository.insert({
      ...fields,
      name,
      active: true,
      startYear: now.getFullYear(),
      startMonth: now.getMonth(),
      lastCreatedYear: null,
      lastCreatedMonth: null,
    });
    periodicMovementRepository.setTags(Number(id), tagIds);
    return id;
  }

  getAll(): PeriodicMovementT[] {
    return periodicMovementRepository.getAll();
  }

  getById(id: number): PeriodicMovementT | undefined {
    return periodicMovementRepository.getById(id);
  }

  getTagsForPeriodicMovement(id: number): TagT[] {
    return periodicMovementRepository
      .getTagIds(id)
      .map((tagId) => tagRepository.getTagById(tagId))
      .filter((t): t is TagT => t != undefined);
  }

  update(template: PeriodicMovementT, tagIds: number[] = []): boolean {
    const stored = this.getOrThrow(template.id);
    // Nothing owned by an account moves to another (docs/functional/rules.md); the trigger is the
    // fallback.
    checkFinal(stored.accountId, template.accountId, ENTITY, 'accountId');
    checkFields(template, template.id);
    checkSchedule(template);
    checkFirstInstance(template, template.startYear, template.startMonth);
    const name = template.name.trim();
    checkNameFree(name, template.id);
    const ok = periodicMovementRepository.update({ ...template, name });
    periodicMovementRepository.setTags(template.id, tagIds);
    return ok;
  }

  delete(id: number): boolean {
    this.getOrThrow(id);
    const instances = movementRepository.countByTemplate(id);
    if (instances > 0) {
      throw new AppError(AppErrorCode.PERIODIC_DELETE_HAS_INSTANCES, {
        details: [{ entity: ENTITY, field: 'id', value: id }],
        reason: String(instances),
      });
    }
    return periodicMovementRepository.delete(id);
  }

  setActive(id: number, active: boolean): boolean {
    this.getOrThrow(id);
    checkBoolean(active, ENTITY, 'active');
    // Reactivating: snap the cursor to the current month so the dormant gap is never back-filled.
    if (active) {
      const now = new Date();
      periodicMovementRepository.setCursor(id, now.getFullYear(), now.getMonth());
    }
    return periodicMovementRepository.setActive(id, active);
  }

  /** Frontend-triggered catch-up across all active templates. Returns the number of instances created. */
  generateDueForAll(): number {
    let count = 0;
    for (const t of periodicMovementRepository.getActive()) count += this.generateDue(t);
    return count;
  }

  /**
   * Generates every overdue instance for one template, walking the cursor forward. Past months are
   * always generated; the current month only once `today >= expectedDate`. Future months never.
   * Each instance is tentative and advances the cursor. Returns the number created.
   */
  private generateDue(t: PeriodicMovementT): number {
    const template = PeriodicMovement.from(t);
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    let { year, month } =
      t.lastCreatedYear != null && t.lastCreatedMonth != null
        ? nextPeriod(t.lastCreatedYear, t.lastCreatedMonth)
        : { year: t.startYear, month: t.startMonth };

    let count = 0;
    while (periodLE(year, month, curYear, curMonth)) {
      if (year === curYear && month === curMonth && now < template.expectedDate(year, month)) {
        break; // current month not due yet
      }
      this.instantiate(template, template.expectedDate(year, month), true);
      periodicMovementRepository.setCursor(t.id, year, month);
      count++;
      ({ year, month } = nextPeriod(year, month));
    }
    return count;
  }

  /** Creates this month's instance early (born confirmed). Any day up to the end of this month. */
  instantiateCurrentMonthEarly(
    id: number,
    date?: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ): number | bigint {
    const t = this.getOrThrow(id);
    const now = new Date();
    const target = date ?? now;
    checkDate(target, 'Movement', 'date');
    this.assertNotAfterCurrentMonth(id, target);

    // For this to be reachable the app is open, so startup's generateDueForAll has already caught the
    // cursor up — there is no backlog to fill here. If the cursor already covers the current month,
    // the instance exists (auto-generated) and there is nothing to create early.
    // (If a "pause/postpone generation" feature is added later, revisit whether to catch up here.)
    this.assertNotInstantiated(t);

    const newId = this.instantiate(
      PeriodicMovement.from(t),
      target,
      false,
      amountCents,
      envelopeIdMap,
    );
    periodicMovementRepository.setCursor(id, now.getFullYear(), now.getMonth());
    return newId;
  }

  /**
   * Marks this month's instance as not happening: advances the cursor to the current month without
   * creating a movement, so generation resumes next month. Same no-backlog assumption as
   * instantiateCurrentMonthEarly (startup's generateDueForAll has already caught the cursor up).
   */
  skipCurrentMonth(id: number): void {
    const t = this.getOrThrow(id);
    this.assertNotInstantiated(t);
    const now = new Date();
    periodicMovementRepository.setCursor(id, now.getFullYear(), now.getMonth());
  }

  /**
   * Creates an extra confirmed instance without advancing the cursor. Any day up to the end of this
   * month.
   */
  createAdditionalInstance(
    id: number,
    date: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ): number | bigint {
    const t = this.getOrThrow(id);
    checkDate(date, 'Movement', 'date');
    this.assertNotAfterCurrentMonth(id, date);
    return this.instantiate(PeriodicMovement.from(t), date, false, amountCents, envelopeIdMap);
  }

  private getOrThrow(id: number): PeriodicMovementT {
    return existing(periodicMovementRepository.getById(id), ENTITY, id);
  }

  /**
   * `PERIODIC_DATE_FUTURE` (decision 5): an instance created by hand can be dated any day of the
   * current month, not in a later one (that would move the cursor ahead). The trigger
   * `periodic_date_future` checks the same on insert.
   */
  private assertNotAfterCurrentMonth(id: number, date: Date): void {
    const now = new Date();
    if (periodLE(date.getFullYear(), date.getMonth(), now.getFullYear(), now.getMonth())) return;
    throw new AppError(AppErrorCode.PERIODIC_DATE_FUTURE, {
      details: [
        { entity: ENTITY, field: 'id', value: id },
        { entity: 'Movement', field: 'date', value: dateToISO(date) },
      ],
    });
  }

  /** The cursor already covers the current month: its instance exists, or it was skipped. */
  private assertNotInstantiated(t: PeriodicMovementT): void {
    const now = new Date();
    if (
      t.lastCreatedYear == null ||
      t.lastCreatedMonth == null ||
      !periodLE(now.getFullYear(), now.getMonth(), t.lastCreatedYear, t.lastCreatedMonth)
    ) {
      return;
    }
    const instance = movementRepository
      .getByTemplate(t.id)
      .find(
        (m) => m.date.getFullYear() === now.getFullYear() && m.date.getMonth() === now.getMonth(),
      );
    throw new AppError(AppErrorCode.PERIODIC_ALREADY_INSTANTIATED, {
      details: [
        { entity: ENTITY, field: 'id', value: t.id },
        ...(instance ? [{ entity: 'Movement', field: 'id', value: instance.id }] : []),
      ],
    });
  }

  /** Persists one instance through the movement service (so the guard/summary/overflow logic runs)
   *  and copies the template's tags onto it. */
  private instantiate(
    template: PeriodicMovement,
    date: Date,
    isTentative: boolean,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ): number | bigint {
    const map = this.resolveInstanceMap(template, amountCents, envelopeIdMap);
    const mov = template.generateInstance(date, isTentative, amountCents, map);
    const newId = movementService.create(
      mov.accountId,
      mov.name,
      mov.concept,
      mov.quantityCents,
      mov.isPositive,
      mov.date,
      mov.categoryId,
      mov.envelopeIdMap,
      mov.additionalNotes,
      mov.isAnomalous,
      mov.templateId,
      mov.isTentative,
    );
    for (const tagId of periodicMovementRepository.getTagIds(template.id)) {
      tagRepository.addTagToMovement(tagId, Number(newId));
    }
    return newId;
  }

  /**
   * Resolves the envelope split for a generated instance. Default amount → copy the template's split
   * (returns undefined; the domain copies it). A caller-supplied split (custom amount adjusted in the
   * frontend) is used as-is. A custom amount with no explicit split can only be auto-applied to a
   * single-envelope template; a multi-envelope template needs the frontend to supply the new shares.
   */
  private resolveInstanceMap(
    template: PeriodicMovement,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ): Map<number, number> | undefined {
    if (envelopeIdMap != undefined) return envelopeIdMap;
    if (amountCents == undefined || amountCents === template.quantityCents) return undefined;
    if (template.envelopeIdMap.size === 1) {
      const [envelopeId] = template.envelopeIdMap.keys();
      return new Map([[envelopeId, amountCents]]);
    }
    // The template's split adds up to its own amount, not the custom one.
    throw new AppError(AppErrorCode.SPLIT_SUM_MISMATCH, {
      details: [
        { entity: 'Movement' },
        { entity: 'Movement', field: 'quantityCents', value: amountCents },
      ],
      reason: String(template.quantityCents),
    });
  }
}

export const periodicMovementService = new PeriodicMovementService();

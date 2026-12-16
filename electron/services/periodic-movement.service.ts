import { PeriodicMovementT, TagT, YearMonth } from '@shared/types';
import {
  compareYearMonth,
  nextYearMonth,
  previousYearMonth,
  yearMonthOf,
} from '@shared/year-month';
import { PeriodicMovement } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import {
  checkBoolean,
  checkDate,
  checkFinal,
  checkInteger,
  checkText,
  checkYearMonth,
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
  'id' | 'active' | 'lastCreatedMonth' | 'startMonth'
>;

const ENTITY = 'PeriodicMovement';

/**
 * A template's field rules (docs/functional/backend/rules.md, Periodic movement), on create and update: the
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
  checkYearMonth(t.startMonth, ENTITY, 'startMonth');
  checkYearMonth(t.lastCreatedMonth, ENTITY, 'lastCreatedMonth', { optional: true });
}

/**
 * DATE_BEFORE_START: its first instance (the start month, on its day of month, clamped) not before
 * its account's or its envelopes' creation dates, so generating it is never refused.
 */
function checkFirstInstance(t: NewPeriodicTemplate, { year, month }: YearMonth): void {
  const lastDay = new Date(year, month + 1, 0).getDate();
  const first = new Date(year, month, Math.min(t.dayOfMonth, lastDay));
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
    const startMonth = yearMonthOf(new Date());
    checkFirstInstance(fields, startMonth);
    const id = periodicMovementRepository.insert({
      ...fields,
      name,
      active: true,
      startMonth,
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
    // Nothing owned by an account moves to another (docs/functional/backend/rules.md); the trigger is the
    // fallback.
    checkFinal(stored.accountId, template.accountId, ENTITY, 'accountId');
    checkFields(template, template.id);
    checkSchedule(template);
    checkFirstInstance(template, template.startMonth);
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

  /**
   * Reactivating moves the cursor up to last month (never back), so the dormant gap isn't
   * back-filled but this month is still generated, as on any other run: right away if it's due,
   * by a later catch-up otherwise (decided 2026-12-08). A template whose start month hasn't passed
   * keeps its cursor: its generation starts at the start month anyway.
   */
  setActive(id: number, active: boolean): boolean {
    const stored = this.getOrThrow(id);
    checkBoolean(active, ENTITY, 'active');
    if (!active) return periodicMovementRepository.setActive(id, false);

    const lastMonth = previousYearMonth(yearMonthOf(new Date()));
    const cursor = stored.lastCreatedMonth;
    if (
      compareYearMonth(stored.startMonth, lastMonth) <= 0 &&
      (cursor == null || compareYearMonth(cursor, lastMonth) < 0)
    ) {
      periodicMovementRepository.setCursor(id, lastMonth);
    }
    const ok = periodicMovementRepository.setActive(id, true);
    this.generateDue(this.getOrThrow(id));
    return ok;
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
    const current = yearMonthOf(now);

    let ym = t.lastCreatedMonth != null ? nextYearMonth(t.lastCreatedMonth) : t.startMonth;
    let count = 0;
    while (compareYearMonth(ym, current) <= 0) {
      const date = template.expectedDate(ym.year, ym.month);
      if (compareYearMonth(ym, current) === 0 && now < date) break; // current month not due yet
      this.instantiate(template, date, true);
      periodicMovementRepository.setCursor(t.id, ym);
      count++;
      ym = nextYearMonth(ym);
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
    periodicMovementRepository.setCursor(id, yearMonthOf(now));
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
    periodicMovementRepository.setCursor(id, yearMonthOf(new Date()));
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
   * `PERIODIC_DATE_FUTURE` (decided 2026-12-06): an instance created by hand can be dated any day of the
   * current month, not in a later one (that would move the cursor ahead). The trigger
   * `periodic_date_future` checks the same on insert.
   */
  private assertNotAfterCurrentMonth(id: number, date: Date): void {
    if (compareYearMonth(yearMonthOf(date), yearMonthOf(new Date())) <= 0) return;
    throw new AppError(AppErrorCode.PERIODIC_DATE_FUTURE, {
      details: [
        { entity: ENTITY, field: 'id', value: id },
        { entity: 'Movement', field: 'date', value: dateToISO(date) },
      ],
    });
  }

  /** The cursor already covers the current month: its instance exists, or it was skipped. */
  private assertNotInstantiated(t: PeriodicMovementT): void {
    const current = yearMonthOf(new Date());
    if (t.lastCreatedMonth == null || compareYearMonth(current, t.lastCreatedMonth) > 0) return;
    const instance = movementRepository
      .getByTemplate(t.id)
      .find((m) => compareYearMonth(yearMonthOf(m.date), current) === 0);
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

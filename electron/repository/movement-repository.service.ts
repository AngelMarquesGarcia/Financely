import { MovementT, MovementFilter, PeriodT } from '@shared/types';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { foldText } from '@shared/text';
import { DatabaseService } from './database.service';
import { tables } from '../constants';
import { dateToISO, isoToDate } from './date-utils';

type RawMovement = {
  id: number;
  accountId: number;
  name: string;
  concept: string | null;
  quantityCents: number;
  isPositive: number;
  date: string;
  categoryId: number;
  additionalNotes: string | null;
  templateId: number | null;
  isTentative: number;
  isAnomalous: number;
  parentId: number | null;
};

/** Builds a wire movement with an empty allocation map; `hydrateEnvelopeMaps` fills it in. */
function toMovement(r: RawMovement): MovementT {
  return {
    id: r.id,
    accountId: r.accountId,
    name: r.name,
    concept: r.concept,
    quantityCents: r.quantityCents,
    isPositive: r.isPositive === 1,
    date: isoToDate(r.date),
    categoryId: r.categoryId,
    envelopeIdMap: new Map(),
    additionalNotes: r.additionalNotes,
    templateId: r.templateId,
    isTentative: r.isTentative === 1,
    isAnomalous: r.isAnomalous === 1,
    parentId: r.parentId,
  };
}

export class MovementRepository {
  private readonly db = DatabaseService.getInstance().db;

  private readonly selectCols = `id, account_id as accountId, name, concept, quantity_cents as quantityCents,
    isPositive, date, category_id as categoryId,
    additional_notes as additionalNotes, template_id as templateId, is_tentative as isTentative,
    is_anomalous as isAnomalous, parent_id as parentId`;

  /**
   * Populates each movement's `envelopeIdMap` from `movement_envelopes` in a single batched query
   * (no N+1). Called by every read method so services always receive fully-attributed movements.
   */
  private hydrateEnvelopeMaps(movements: MovementT[]): MovementT[] {
    if (movements.length === 0) return movements;
    const ids = movements.map((m) => m.id);
    const placeholders = ids.map(() => '?').join(',');
    const rows = this.db
      .prepare(
        `SELECT movement_id as movementId, envelope_id as envelopeId, amount_cents as amountCents
         FROM ${tables.movementEnvelopes} WHERE movement_id IN (${placeholders})`,
      )
      .all(...ids) as { movementId: number; envelopeId: number; amountCents: number }[];

    const byMovement = new Map<number, Map<number, number>>();
    for (const r of rows) {
      let map = byMovement.get(r.movementId);
      if (map == undefined) {
        map = new Map<number, number>();
        byMovement.set(r.movementId, map);
      }
      map.set(r.envelopeId, r.amountCents);
    }
    for (const m of movements) m.envelopeIdMap = byMovement.get(m.id) ?? new Map();
    return movements;
  }

  insertMovement(mov: Omit<MovementT, 'id'>): number | bigint {
    const insertMov = this.db.prepare(
      `INSERT INTO ${tables.movements}
         (account_id, name, concept, quantity_cents, isPositive, date, category_id,
          additional_notes, template_id, is_tentative, is_anomalous, parent_id)
       VALUES (:accountId, :name, :concept, :quantityCents, :isPositive, :date, :categoryId,
          :additionalNotes, :templateId, :isTentative, :isAnomalous, :parentId)`,
    );
    const insertAlloc = this.db.prepare(
      `INSERT INTO ${tables.movementEnvelopes} (movement_id, envelope_id, amount_cents) VALUES (?, ?, ?)`,
    );
    return this.db.transaction((m: Omit<MovementT, 'id'>) => {
      const id = insertMov.run({
        accountId: m.accountId,
        name: m.name,
        concept: m.concept ?? null,
        quantityCents: m.quantityCents,
        isPositive: m.isPositive ? 1 : 0,
        date: dateToISO(m.date),
        categoryId: m.categoryId,
        additionalNotes: m.additionalNotes ?? null,
        templateId: m.templateId ?? null,
        isTentative: m.isTentative ? 1 : 0,
        isAnomalous: m.isAnomalous ? 1 : 0,
        parentId: m.parentId ?? null,
      }).lastInsertRowid;
      for (const [envelopeId, amount] of m.envelopeIdMap)
        insertAlloc.run(Number(id), envelopeId, amount);
      this.recheckAllocations(Number(id), m.quantityCents);
      return id;
    })(mov);
  }

  getAllMovements(filter?: MovementFilter): MovementT[] {
    const conditions: string[] = [];
    const params: Record<string, unknown> = {};

    if (filter?.date?.from) {
      conditions.push('date >= :dateFrom');
      params['dateFrom'] = filter.date.from;
    }
    if (filter?.date?.to) {
      conditions.push('date <= :dateTo');
      params['dateTo'] = filter.date.to;
    }
    if (filter?.amount?.from != null) {
      conditions.push('quantity_cents >= :amountFrom');
      params['amountFrom'] = filter.amount.from;
    }
    if (filter?.amount?.to != null) {
      conditions.push('quantity_cents <= :amountTo');
      params['amountTo'] = filter.amount.to;
    }
    if (filter?.accountId != null) {
      conditions.push('account_id = :accountId');
      params['accountId'] = filter.accountId;
    }
    // Lists travel as one JSON parameter, since SQLite can't bind an array.
    if (filter?.categoryIds) {
      conditions.push('category_id IN (SELECT value FROM json_each(:categoryIds))');
      params['categoryIds'] = JSON.stringify(filter.categoryIds);
    }
    if (filter?.envelopeIds) {
      conditions.push(
        `EXISTS (SELECT 1 FROM ${tables.movementEnvelopes} me
                 WHERE me.movement_id = ${tables.movements}.id
                   AND me.envelope_id IN (SELECT value FROM json_each(:envelopeIds)))`,
      );
      params['envelopeIds'] = JSON.stringify(filter.envelopeIds);
    }
    if (filter?.templateIds) {
      conditions.push('template_id IN (SELECT value FROM json_each(:templateIds))');
      params['templateIds'] = JSON.stringify(filter.templateIds);
    }
    if (filter?.parentIds) {
      conditions.push('parent_id IN (SELECT value FROM json_each(:parentIds))');
      params['parentIds'] = JSON.stringify(filter.parentIds);
    }
    if (filter?.text) {
      const { condition, field } = filter.text;
      const query = foldText(filter.text.query);
      const escaped = query.replace(/[%_\\]/g, '\\$&');
      const pattern =
        condition === 'exact'
          ? query
          : condition === 'contains'
            ? `%${escaped}%`
            : condition === 'startsWith'
              ? `${escaped}%`
              : `%${escaped}`;
      params['textQuery'] = pattern;

      const cols: Record<Exclude<typeof field, 'all'>, string> = {
        name: 'fold_text(name)',
        concept: 'fold_text(concept)',
        notes: 'fold_text(additional_notes)',
      };
      const op = condition === 'exact' ? `= :textQuery` : `LIKE :textQuery ESCAPE '\\'`;
      if (field === 'all') {
        conditions.push(
          `(${Object.values(cols)
            .map((col) => `${col} ${op}`)
            .join(' OR ')})`,
        );
      } else {
        conditions.push(`${cols[field]} ${op}`);
      }
    }
    if (filter?.isPositive != null) {
      conditions.push('isPositive = :isPositive');
      params['isPositive'] = filter.isPositive ? 1 : 0;
    }
    if (filter?.tags) {
      const matchingIds = this.getMovementIdsByTags(filter.tags.ids, filter.tags.matchAll);
      if (matchingIds.length === 0) return [];
      conditions.push(`id IN (${matchingIds.join(',')})`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    return this.hydrateEnvelopeMaps(
      (
        this.db
          .prepare(`SELECT ${this.selectCols} FROM ${tables.movements} ${where} ORDER BY id`)
          .all(params) as RawMovement[]
      ).map(toMovement),
    );
  }

  getMovementsByPeriod(period: PeriodT): MovementT[] {
    return this.hydrateEnvelopeMaps(
      (
        this.db
          .prepare(
            `SELECT ${this.selectCols} FROM ${tables.movements} m
             WHERE account_id = ?
               AND CAST(strftime('%Y', date) AS INTEGER) = ?
               AND CAST(strftime('%m', date) AS INTEGER) - 1 = ?
               AND EXISTS (SELECT 1 FROM ${tables.movementEnvelopes} me
                           WHERE me.movement_id = m.id AND me.envelope_id = ?)`,
          )
          .all(period.accountId, period.year, period.month, period.envelopeId) as RawMovement[]
      ).map(toMovement),
    );
  }

  /**
   * Every movement in an account+month, regardless of envelope — the account-level counterpart of
   * getMovementsByPeriod (which scopes to one envelope). Each movement appears once at its full amount,
   * so account summaries count a split as a single entry rather than per-envelope.
   */
  getMovementsByAccountMonth(accountId: number, year: number, month: number): MovementT[] {
    return this.hydrateEnvelopeMaps(
      (
        this.db
          .prepare(
            `SELECT ${this.selectCols} FROM ${tables.movements}
             WHERE account_id = ?
               AND CAST(strftime('%Y', date) AS INTEGER) = ?
               AND CAST(strftime('%m', date) AS INTEGER) - 1 = ?`,
          )
          .all(accountId, year, month) as RawMovement[]
      ).map(toMovement),
    );
  }

  /** Clears the tentative flag (review approved). The only transition we support. */
  confirm(id: number): boolean {
    return (
      this.db.prepare(`UPDATE ${tables.movements} SET is_tentative = 0 WHERE id = ?`).run(id)
        .changes > 0
    );
  }

  /** Guard source: does the account hold any tentative movement at all (any month)? Used by the CSV
   *  import guard — importing into an account with unreviewed movements is refused. */
  hasAnyTentativeInAccount(accountId: number): boolean {
    const row = this.db
      .prepare(
        `SELECT 1 FROM ${tables.movements} WHERE account_id = ? AND is_tentative = 1 LIMIT 1`,
      )
      .get(accountId);
    return row != undefined;
  }

  /** Guard source: does any tentative movement exist in this account for the given month? */
  /**
   * The set rules on what was just written (docs/functional/backend/rules-enforcement.md, _The weak spot: set
   * rules_): at least one allocation, adding up to the movement's amount. The service checked the
   * input; this checks the rows, in the same transaction.
   */
  private recheckAllocations(movementId: number, quantityCents: number): void {
    const { count, total } = this.db
      .prepare(
        `SELECT COUNT(*) AS count, COALESCE(SUM(amount_cents), 0) AS total
         FROM ${tables.movementEnvelopes} WHERE movement_id = ?`,
      )
      .get(movementId) as { count: number; total: number };
    if (count === 0) {
      throw new AppError(AppErrorCode.FIELD_REQUIRED, {
        details: [{ entity: 'Movement', field: 'envelopeIdMap' }],
      });
    }
    if (total !== quantityCents) {
      throw new AppError(AppErrorCode.SPLIT_SUM_MISMATCH, {
        details: [
          { entity: 'Movement', field: 'id', value: movementId },
          { entity: 'Movement', field: 'quantityCents', value: quantityCents },
        ],
        reason: String(total),
      });
    }
  }

  /** The account's earliest tentative movement dated before `before` (an ISO date), except `id`. */
  firstTentativeBefore(
    accountId: number,
    before: string,
    id: number | null,
  ): { id: number; date: string } | undefined {
    return this.db
      .prepare(
        `SELECT id, date FROM ${tables.movements}
         WHERE account_id = ? AND date < ? AND is_tentative = 1 AND id IS NOT ?
         ORDER BY date LIMIT 1`,
      )
      .get(accountId, before, id) as { id: number; date: string } | undefined;
  }

  hasTentativeInAccountMonth(accountId: number, year: number, month: number): boolean {
    const row = this.db
      .prepare(
        `SELECT 1 FROM ${tables.movements}
         WHERE account_id = ? AND is_tentative = 1
           AND CAST(strftime('%Y', date) AS INTEGER) = ?
           AND CAST(strftime('%m', date) AS INTEGER) - 1 = ?
         LIMIT 1`,
      )
      .get(accountId, year, month);
    return row != undefined;
  }

  /** Drives the period summary's `tentative` flag: any tentative movement in this exact period? */
  hasTentativeInPeriod(period: PeriodT): boolean {
    // An account-level period (null envelope) spans every envelope — reuse the account-month check.
    if (period.envelopeId == null) {
      return this.hasTentativeInAccountMonth(period.accountId, period.year, period.month);
    }
    const row = this.db
      .prepare(
        `SELECT 1 FROM ${tables.movements} m
         WHERE account_id = ? AND is_tentative = 1
           AND CAST(strftime('%Y', date) AS INTEGER) = ?
           AND CAST(strftime('%m', date) AS INTEGER) - 1 = ?
           AND EXISTS (SELECT 1 FROM ${tables.movementEnvelopes} me
                       WHERE me.movement_id = m.id AND me.envelope_id = ?)
         LIMIT 1`,
      )
      .get(period.accountId, period.year, period.month, period.envelopeId);
    return row != undefined;
  }

  getByTemplate(templateId: number): MovementT[] {
    return this.hydrateEnvelopeMaps(
      (
        this.db
          .prepare(`SELECT ${this.selectCols} FROM ${tables.movements} WHERE template_id = ?`)
          .all(templateId) as RawMovement[]
      ).map(toMovement),
    );
  }

  countByTemplate(templateId: number): number {
    return (
      this.db
        .prepare(`SELECT COUNT(*) AS n FROM ${tables.movements} WHERE template_id = ?`)
        .get(templateId) as { n: number }
    ).n;
  }

  /** Every movement belonging to a compound (its children). */
  getByParent(parentId: number): MovementT[] {
    return this.hydrateEnvelopeMaps(
      (
        this.db
          .prepare(`SELECT ${this.selectCols} FROM ${tables.movements} WHERE parent_id = ?`)
          .all(parentId) as RawMovement[]
      ).map(toMovement),
    );
  }

  countByParent(parentId: number): number {
    return (
      this.db
        .prepare(`SELECT COUNT(*) AS n FROM ${tables.movements} WHERE parent_id = ?`)
        .get(parentId) as { n: number }
    ).n;
  }

  /** Links (or, with null, unlinks) a movement to a compound. The sole way `parent_id` changes —
   *  `updateMovement` deliberately preserves it (like `is_tentative`). */
  setParent(movementId: number, parentId: number | null): boolean {
    return (
      this.db
        .prepare(`UPDATE ${tables.movements} SET parent_id = ? WHERE id = ?`)
        .run(parentId, movementId).changes > 0
    );
  }

  private getMovementIdsByTags(tagIds: number[], matchAll: boolean): number[] {
    const inClause = tagIds.join(',');
    const sql = matchAll
      ? `SELECT movement_id FROM ${tables.movementTags} WHERE tag_id IN (${inClause})
         GROUP BY movement_id HAVING COUNT(DISTINCT tag_id) = ${tagIds.length}`
      : `SELECT DISTINCT movement_id FROM ${tables.movementTags} WHERE tag_id IN (${inClause})`;
    return (this.db.prepare(sql).all() as { movement_id: number }[]).map((r) => r.movement_id);
  }

  getMovementById(id: number): MovementT | undefined {
    const row = this.db
      .prepare(`SELECT ${this.selectCols} FROM ${tables.movements} WHERE id = ?`)
      .get(id) as RawMovement | undefined;
    if (row == undefined) return undefined;
    return this.hydrateEnvelopeMaps([toMovement(row)])[0];
  }

  updateMovement(mov: MovementT): boolean {
    const updateMov = this.db.prepare(`
      UPDATE ${tables.movements}
      SET account_id = :accountId, name = :name, concept = :concept, quantity_cents = :quantityCents,
          isPositive = :isPositive, date = :date, category_id = :categoryId,
          additional_notes = :additionalNotes, is_anomalous = :isAnomalous
      WHERE id = :id
    `);
    const delAlloc = this.db.prepare(
      `DELETE FROM ${tables.movementEnvelopes} WHERE movement_id = ?`,
    );
    const insertAlloc = this.db.prepare(
      `INSERT INTO ${tables.movementEnvelopes} (movement_id, envelope_id, amount_cents) VALUES (?, ?, ?)`,
    );
    return this.db.transaction((m: MovementT) => {
      // The allocations go first and come back after the row: a trigger checking the row against
      // its envelopes (DATE_BEFORE_START) sees the new ones, never the old.
      delAlloc.run(m.id);
      const changed =
        updateMov.run({
          id: m.id,
          accountId: m.accountId,
          name: m.name,
          concept: m.concept ?? null,
          quantityCents: m.quantityCents,
          isPositive: m.isPositive ? 1 : 0,
          date: dateToISO(m.date),
          categoryId: m.categoryId,
          additionalNotes: m.additionalNotes ?? null,
          isAnomalous: m.isAnomalous ? 1 : 0,
        }).changes > 0;
      // Re-write the allocation regardless (the split may change while the movement row does not).
      for (const [envelopeId, amount] of m.envelopeIdMap) insertAlloc.run(m.id, envelopeId, amount);
      if (changed) this.recheckAllocations(m.id, m.quantityCents);
      return changed;
    })(mov);
  }

  deleteMovement(id: number): boolean {
    const delAlloc = this.db.prepare(
      `DELETE FROM ${tables.movementEnvelopes} WHERE movement_id = ?`,
    );
    const delMov = this.db.prepare(`DELETE FROM ${tables.movements} WHERE id = ?`);
    return this.db.transaction((rowId: number) => {
      delAlloc.run(rowId);
      return delMov.run(rowId).changes === 1;
    })(id);
  }

  deleteManyMovements(ids: number[]): number {
    if (ids.length === 0) return 0;
    const placeholders = ids.map(() => '?').join(',');
    const delAlloc = this.db.prepare(
      `DELETE FROM ${tables.movementEnvelopes} WHERE movement_id IN (${placeholders})`,
    );
    const delMov = this.db.prepare(`DELETE FROM ${tables.movements} WHERE id IN (${placeholders})`);
    return this.db.transaction((rowIds: number[]) => {
      delAlloc.run(...rowIds);
      return delMov.run(...rowIds).changes;
    })(ids);
  }

  /**
   * The names of the account's movements that contain `text`, ignoring case and accents: the most used
   * first, then the most recent. Counted from the movements each time, so there's nothing to keep.
   */
  suggestNames(text: string, accountId: number, limit = 20): string[] {
    const query = foldText(text.trim());
    if (!query) return [];
    const rows = this.db
      .prepare(
        `SELECT name FROM ${tables.movements}
         WHERE account_id = ? AND instr(fold_text(name), ?) > 0
         GROUP BY name
         ORDER BY COUNT(*) DESC, MAX(date) DESC, name
         LIMIT ?`,
      )
      .all(accountId, query, limit) as { name: string }[];
    return rows.map((r) => r.name);
  }
}

export const movementRepository = new MovementRepository();

import { CategoryT } from '@shared/types';
import { DatabaseService } from './database.service';
import { tables } from '../constants';

export class CategoryRepository {
  private readonly db = DatabaseService.getInstance().db;

  /** `isDefault` comes from the `defaults` row (docs/functional/rules-enforcement.md, _Defaults_). */
  private readonly selectCols = `id, name, color, emoji, envelope_id as envelopeId,
    id = (SELECT category_id FROM ${tables.defaults}) as isDefault`;
  private readonly selectColsWithCount = `c.id, c.name, c.color, c.emoji, c.envelope_id as envelopeId,
    c.id = (SELECT category_id FROM ${tables.defaults}) as isDefault, COUNT(m.id) as movementCount`;

  insertCategory(cat: Omit<CategoryT, 'id' | 'isDefault'>): number | bigint {
    const stmt = this.db.prepare(
      `INSERT INTO ${tables.categories} (name, color, emoji, envelope_id)
       VALUES (:name, :color, :emoji, :envelopeId)`,
    );
    return stmt.run({ emoji: null, ...cat }).lastInsertRowid;
  }

  getAllCategories(): CategoryT[] {
    return (
      this.db
        .prepare(
          `SELECT ${this.selectColsWithCount} FROM ${tables.categories} c
           LEFT JOIN ${tables.movements} m ON m.category_id = c.id
           GROUP BY c.id`,
        )
        .all() as RawCategory[]
    ).map(toCategory);
  }

  getCategoryById(id: number): CategoryT | undefined {
    const row = this.db
      .prepare(`SELECT ${this.selectCols} FROM ${tables.categories} WHERE id = ?`)
      .get(id) as RawCategory | undefined;
    return row ? toCategory(row) : undefined;
  }

  updateCategory(cat: CategoryT): boolean {
    return (
      this.db
        .prepare(
          `UPDATE ${tables.categories}
           SET name = :name, color = :color, emoji = :emoji, envelope_id = :envelopeId
           WHERE id = :id`,
        )
        .run({ emoji: null, ...cat }).changes > 0
    );
  }

  deleteCategory(id: number): boolean {
    return this.db.prepare(`DELETE FROM ${tables.categories} WHERE id = ?`).run(id).changes === 1;
  }

  /** The category with this name, if any (names are unique). */
  getIdByName(name: string): number | undefined {
    const row = this.db.prepare(`SELECT id FROM ${tables.categories} WHERE name = ?`).get(name) as
      | { id: number }
      | undefined;
    return row?.id;
  }

  isDefault(id: number): boolean {
    return this.getDefault() === id;
  }

  /** Returns the id of the default category, or undefined if there's no `defaults` row. */
  getDefault(): number | undefined {
    const row = this.db.prepare(`SELECT category_id as id FROM ${tables.defaults}`).get() as
      | { id: number }
      | undefined;
    return row?.id;
  }

  /** Makes the category the default: one write to the `defaults` row. */
  setDefault(id: number): void {
    this.db.prepare(`UPDATE ${tables.defaults} SET category_id = ?`).run(id);
  }

  /** Reassigns all movements from one category to another. */
  reassignMovements(fromId: number, toId: number): void {
    this.db
      .prepare(`UPDATE ${tables.movements} SET category_id = ? WHERE category_id = ?`)
      .run(toId, fromId);
  }
}

type RawCategory = {
  id: number;
  name: string;
  color: string | null;
  emoji: string | null;
  envelopeId: number | null;
  isDefault: number;
  movementCount?: number;
};
function toCategory(r: RawCategory): CategoryT {
  return {
    id: r.id,
    name: r.name,
    color: r.color ?? undefined,
    emoji: r.emoji ?? undefined,
    envelopeId: r.envelopeId,
    isDefault: r.isDefault === 1,
    movementCount: r.movementCount ?? 0,
  };
}

export const categoryRepository = new CategoryRepository();

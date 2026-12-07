import { describe, it, expect, beforeAll, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-category');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { categoryService } from '../../services/category.service';
import { movementService } from '../../services/movement.service';
import { AppErrorCode } from '@shared/error-codes';
import { Category } from '@shared/domain';
import { refusal, run } from '../helpers/refusal';

describe('CategoryService — delete & setDefault behavior', () => {
  beforeAll(() => {
    resetTestDb();
  });

  beforeEach(() => {
    resetTestDb();
  });

  it('delete refuses when the target is the current default', () => {
    const defaultCat = categoryService.getAll().find((c) => c.isDefault);
    expect(defaultCat).toBeDefined();
    expect(() => categoryService.delete(defaultCat!.id)).toThrow(AppErrorCode.DEFAULT_DELETE);
  });

  it('setDefault throws NOT_FOUND for a category that does not exist', () => {
    expect(() => categoryService.setDefault(9999)).toThrow('NOT_FOUND Category.id=9999');
  });

  it('delete reassigns movements to the default and removes the target', () => {
    const cats = categoryService.getAll();
    const target = cats.find((c) => c.name === 'Food')!;
    const defaultCat = cats.find((c) => c.isDefault)!;

    const db = DatabaseService.getInstance().db;
    const movRow = db
      .prepare('SELECT id FROM movements WHERE category_id = ? LIMIT 1')
      .get(target.id) as { id: number } | undefined;
    expect(movRow).toBeDefined();
    const movId = movRow!.id;

    expect(categoryService.delete(target.id)).toBe(true);

    const after = movementService.getById(movId)!;
    expect(after.categoryId).toBe(defaultCat.id);
    expect(categoryService.getAll().find((c) => c.id === target.id)).toBeUndefined();
  });

  it('create and update check the name: FIELD_REQUIRED when empty, DUPLICATE when in use', () => {
    expect(() => categoryService.create(' ')).toThrow('FIELD_REQUIRED Category.name');
    expect(() => categoryService.create('Food')).toThrow('DUPLICATE Category.name="Food"');
    const food = Category.from(categoryService.getAll().find((c) => c.name === 'Food')!);
    expect(categoryService.update(food)).toBe(true);
    expect(() => categoryService.update(Category.from({ ...food, name: 'Health' }))).toThrow(
      'DUPLICATE Category.name="Health"',
    );
  });

  it('create throws REFERENCE_INVALID for an envelope that does not exist', () => {
    expect(() => categoryService.create('New', undefined, undefined, 9999)).toThrow(
      'REFERENCE_INVALID Category.envelopeId=9999, Envelope',
    );
  });

  it('update and delete throw NOT_FOUND for a category that does not exist', () => {
    const ghost = Category.from({ ...categoryService.getAll()[0], id: 9999 });
    expect(() => categoryService.update(ghost)).toThrow('NOT_FOUND Category.id=9999');
    expect(() => categoryService.delete(9999)).toThrow('NOT_FOUND Category.id=9999');
  });

  it('the database refuses an empty name and a duplicate one', () => {
    const id = categoryService.getAll().find((c) => c.name === 'Food')!.id;
    expect(refusal(() => run(`UPDATE categories SET name = '' WHERE id = ?`, id))).toEqual({
      code: AppErrorCode.FIELD_REQUIRED,
      details: [{ entity: 'Category', field: 'name' }],
    });
    expect(refusal(() => run(`UPDATE categories SET name = 'Health' WHERE id = ?`, id))).toEqual({
      code: AppErrorCode.DUPLICATE,
      details: [{ entity: 'Category', field: 'name' }],
    });
  });

  it('setDefault clears the previous default and enforces uniqueness', () => {
    const before = categoryService.getAll();
    const oldDefault = before.find((c) => c.isDefault)!;
    const newDefault = before.find((c) => c.name === 'Food')!;
    expect(oldDefault.id).not.toBe(newDefault.id);

    categoryService.setDefault(newDefault.id);

    const after = categoryService.getAll();
    const defaults = after.filter((c) => c.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].id).toBe(newDefault.id);
    expect(after.find((c) => c.id === oldDefault.id)!.isDefault).toBe(false);
  });
});

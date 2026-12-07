import { describe, it, expect, beforeAll, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-tag');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { tagService } from '../../services/tag.service';
import { AppErrorCode } from '@shared/error-codes';
import { refusal, run } from '../helpers/refusal';

describe('TagService', () => {
  beforeAll(() => {
    resetTestDb();
  });

  beforeEach(() => {
    resetTestDb();
  });

  it('create throws FIELD_REQUIRED for an empty type, name or colour', () => {
    expect(() => tagService.create('', 'label', '#fff')).toThrow('FIELD_REQUIRED Tag.type');
    expect(() => tagService.create('expense', ' ', '#fff')).toThrow('FIELD_REQUIRED Tag.name');
    expect(() => tagService.create('expense', 'label', '')).toThrow('FIELD_REQUIRED Tag.color');
  });

  it('create throws DUPLICATE for a type and name in use, with both values', () => {
    expect(() => tagService.create('frequency', 'Recurring', '#fff')).toThrow(
      'DUPLICATE Tag.type="frequency", Tag.name="Recurring"',
    );
    expect(tagService.create('priority', 'Recurring', '#fff')).toBeGreaterThan(0);
  });

  it('update, delete and the movement links throw NOT_FOUND for what does not exist', () => {
    expect(() => tagService.update({ id: 9999, type: 't', name: 'n', color: '#fff' })).toThrow(
      'NOT_FOUND Tag.id=9999',
    );
    expect(() => tagService.delete(9999)).toThrow('NOT_FOUND Tag.id=9999');
    const tagId = tagService.getAll()[0].id;
    expect(() => tagService.addToMovement(tagId, 9999)).toThrow('NOT_FOUND Movement.id=9999');
    expect(() => tagService.removeFromMovement(9999, 1)).toThrow('NOT_FOUND Tag.id=9999');
  });

  it('the database refuses an empty type, name or colour, and a duplicate pair', () => {
    const id = tagService.getAll().find((t) => t.name === 'One-time')!.id;
    for (const field of ['type', 'name', 'color']) {
      expect(refusal(() => run(`UPDATE tags SET ${field} = ' ' WHERE id = ?`, id))).toEqual({
        code: AppErrorCode.FIELD_REQUIRED,
        details: [{ entity: 'Tag', field }],
      });
    }
    expect(refusal(() => run(`UPDATE tags SET name = 'Recurring' WHERE id = ?`, id))).toEqual({
      code: AppErrorCode.DUPLICATE,
      details: [
        { entity: 'Tag', field: 'type' },
        { entity: 'Tag', field: 'name' },
      ],
    });
  });

  it('create returns a positive id on success', () => {
    const id = tagService.create('expense', 'Food', '#ff0000');
    expect(Number(id)).toBeGreaterThan(0);
  });

  it('update throws FIELD_REQUIRED for a blank type or name', () => {
    const id = Number(tagService.create('income', 'Salary', '#00ff00'));
    expect(() => tagService.update({ id, type: '  ', name: 'Salary', color: '#00ff00' })).toThrow(
      'FIELD_REQUIRED Tag.type',
    );
    expect(() => tagService.update({ id, type: 'income', name: '', color: '#00ff00' })).toThrow(
      'FIELD_REQUIRED Tag.name',
    );
  });

  it('delete returns true for existing tag', () => {
    const id = Number(tagService.create('expense', 'Rent', '#0000ff'));
    expect(tagService.delete(id)).toBe(true);
    expect(tagService.getAll().find((t) => t.id === id)).toBeUndefined();
  });

  it('addToMovement is idempotent (INSERT OR IGNORE)', () => {
    const db = DatabaseService.getInstance().db;
    const movId = (
      db.prepare('SELECT id FROM movements LIMIT 1').get() as { id: number } | undefined
    )?.id;
    if (!movId) return;

    const tagId = Number(tagService.create('label', 'Idempotent', '#111111'));
    tagService.addToMovement(tagId, movId);
    tagService.addToMovement(tagId, movId);

    const tags = tagService.getForMovement(movId);
    expect(tags.filter((t) => t.id === tagId)).toHaveLength(1);
  });

  it('removeFromMovement removes the junction row', () => {
    const db = DatabaseService.getInstance().db;
    const movId = (
      db.prepare('SELECT id FROM movements LIMIT 1').get() as { id: number } | undefined
    )?.id;
    if (!movId) return;

    const tagId = Number(tagService.create('label', 'ToRemove', '#222222'));
    tagService.addToMovement(tagId, movId);
    tagService.removeFromMovement(tagId, movId);

    const tags = tagService.getForMovement(movId);
    expect(tags.find((t) => t.id === tagId)).toBeUndefined();
  });

  it('getForMovement returns only tags for the given movement', () => {
    const db = DatabaseService.getInstance().db;
    const movId = (
      db.prepare('SELECT id FROM movements LIMIT 1').get() as { id: number } | undefined
    )?.id;
    if (!movId) return;

    const tagId = Number(tagService.create('label', 'Tagged', '#333333'));
    tagService.addToMovement(tagId, movId);

    const tags = tagService.getForMovement(movId);
    expect(tags.some((t) => t.id === tagId)).toBe(true);
  });

  it('getForMovements groups tags by movement id', () => {
    const db = DatabaseService.getInstance().db;
    const movs = db.prepare('SELECT id FROM movements ORDER BY id DESC LIMIT 2').all() as {
      id: number;
    }[];
    if (movs.length < 2) return;

    const tagA = Number(tagService.create('label', 'BulkA', '#444444'));
    const tagB = Number(tagService.create('label', 'BulkB', '#555555'));
    tagService.addToMovement(tagA, movs[0].id);
    tagService.addToMovement(tagB, movs[0].id);
    tagService.addToMovement(tagA, movs[1].id);

    const map = tagService.getForMovements([movs[0].id, movs[1].id]);
    const ids0 = (map[movs[0].id] ?? []).map((t) => t.id);
    const ids1 = (map[movs[1].id] ?? []).map((t) => t.id);
    expect(ids0).toContain(tagA);
    expect(ids0).toContain(tagB);
    expect(ids1).toContain(tagA);
    expect(ids1).not.toContain(tagB);
  });

  it('getForMovements returns {} for empty input', () => {
    expect(tagService.getForMovements([])).toEqual({});
  });
});

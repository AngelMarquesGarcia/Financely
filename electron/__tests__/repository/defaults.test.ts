import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/**
 * The defaults, as the database guarantees them: every row of the two _Guarantee_ tables in
 * docs/functional/rules-enforcement.md (_Defaults_), each tried with a raw write that bypasses the
 * services. The errors are read through fromSqliteError, as the IPC wrapper would.
 */

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-defaults');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { AppErrorCode } from '@shared/error-codes';
import { DatabaseService } from '../../repository/database.service';
import { fromSqliteError } from '../../repository/sqlite-errors';
import { accountService } from '../../services/account.service';
import { categoryService } from '../../services/category.service';
import { envelopeService } from '../../services/envelope.service';
import { resetTestDb } from '../helpers/reset-db';
import { tables } from '../../constants';

const service = () => DatabaseService.getInstance();
const db = () => service().db;
const run = (sql: string, ...params: unknown[]) =>
  db()
    .prepare(sql)
    .run(...params);
const get = <T>(sql: string, ...params: unknown[]) =>
  db()
    .prepare(sql)
    .get(...params) as T;

/** Runs `fn` in one transaction and gives the code and details its SQLite error maps to. */
function refusal(fn: () => unknown): { code: string; details: unknown[] } {
  try {
    service().transaction(fn);
  } catch (e) {
    const mapped = fromSqliteError(e);
    if (!mapped) throw e;
    return { code: mapped.code, details: mapped.details };
  }
  throw new Error('the write was not refused');
}

const defaults = () =>
  get<{ accountId: number; categoryId: number }>(
    `SELECT account_id AS accountId, category_id AS categoryId FROM ${tables.defaults}`,
  );

/** An account with its default envelope, written raw in one transaction. */
function insertAccount(name: string): { accountId: number; envelopeId: number } {
  return service().transaction(() => {
    const accountId = Number(
      run(`INSERT INTO ${tables.accounts} (name) VALUES (?)`, name).lastInsertRowid,
    );
    const envelopeId = Number(
      run(
        `INSERT INTO ${tables.envelopes} (name, account_id, is_default) VALUES (?, ?, 1)`,
        `${name} default`,
        accountId,
      ).lastInsertRowid,
    );
    return { accountId, envelopeId };
  });
}

describe('the default envelope (default_for and the deferred foreign key)', () => {
  beforeEach(() => resetTestDb());

  it("default_for is the account's id on the default and null on the rest, and can't be written", () => {
    const { accountId, envelopeId } = insertAccount('A');
    const other = Number(
      run(`INSERT INTO ${tables.envelopes} (name, account_id) VALUES ('A other', ?)`, accountId)
        .lastInsertRowid,
    );
    const defaultFor = (id: number) =>
      get<{ d: number | null }>(`SELECT default_for AS d FROM ${tables.envelopes} WHERE id = ?`, id)
        .d;
    expect(defaultFor(envelopeId)).toBe(accountId);
    expect(defaultFor(other)).toBeNull();
    expect(() => run(`UPDATE ${tables.envelopes} SET default_for = 1 WHERE id = ?`, other)).toThrow(
      /generated column/,
    );
  });

  it('at most one default per account: a second one is a DUPLICATE', () => {
    const { accountId } = insertAccount('A');
    expect(
      refusal(() =>
        run(
          `INSERT INTO ${tables.envelopes} (name, account_id, is_default) VALUES ('A second', ?, 1)`,
          accountId,
        ),
      ),
    ).toEqual({
      code: AppErrorCode.DUPLICATE,
      details: [{ entity: 'Envelope', field: 'isDefault' }],
    });
  });

  it('at least one: an account without a default envelope is refused at the COMMIT', () => {
    expect(refusal(() => run(`INSERT INTO ${tables.accounts} (name) VALUES ('Alone')`))).toEqual({
      code: AppErrorCode.REFERENCE_INVALID,
      details: [],
    });
  });

  it('creating an account: the account and its default envelope in one transaction', () => {
    const { accountId } = insertAccount('A');
    expect(accountService.getById(accountId)).toBeDefined();
    expect(accountService.create('Through the service')).toBeGreaterThan(0);
  });

  it("the default can't be deleted (DEFAULT_DELETE) or unset (refused at the COMMIT)", () => {
    const { envelopeId } = insertAccount('A');
    expect(refusal(() => run(`DELETE FROM ${tables.envelopes} WHERE id = ?`, envelopeId))).toEqual({
      code: AppErrorCode.DEFAULT_DELETE,
      details: [{ entity: 'Envelope' }],
    });
    expect(
      refusal(() => run(`UPDATE ${tables.envelopes} SET is_default = 0 WHERE id = ?`, envelopeId)),
    ).toEqual({ code: AppErrorCode.REFERENCE_INVALID, details: [] });
  });

  it('setDefault: unsetting the old and setting the new in one transaction works', () => {
    const { accountId, envelopeId } = insertAccount('A');
    const other = Number(envelopeService.create('A other', accountId));
    service().transaction(() => envelopeService.setDefault(other));
    expect(envelopeService.getById(other)!.isDefault).toBe(true);
    expect(envelopeService.getById(envelopeId)!.isDefault).toBe(false);
  });

  it('deleting the account is allowed, and its envelopes go with it', () => {
    const { accountId, envelopeId } = insertAccount('A');
    service().transaction(() => run(`DELETE FROM ${tables.accounts} WHERE id = ?`, accountId));
    expect(envelopeService.getById(envelopeId)).toBeUndefined();
  });
});

describe('the defaults table (default account and category)', () => {
  beforeEach(() => resetTestDb());

  it('holds only one row: id 1 again is a DUPLICATE, any other id breaks its CHECK', () => {
    const { accountId, categoryId } = defaults();
    expect(
      refusal(() => run(`INSERT INTO ${tables.defaults} VALUES (1, ?, ?)`, accountId, categoryId))
        .code,
    ).toBe(AppErrorCode.DUPLICATE);
    expect(
      refusal(() => run(`INSERT INTO ${tables.defaults} VALUES (2, ?, ?)`, accountId, categoryId))
        .code,
    ).toBe(AppErrorCode.CONSTRAINT_VIOLATION);
  });

  it("the row can't be deleted (DEFAULT_MISSING)", () => {
    expect(refusal(() => run(`DELETE FROM ${tables.defaults}`))).toEqual({
      code: AppErrorCode.DEFAULT_MISSING,
      details: [],
    });
  });

  it('exactly one default account and category: neither can be null', () => {
    expect(refusal(() => run(`UPDATE ${tables.defaults} SET account_id = NULL`))).toEqual({
      code: AppErrorCode.FIELD_REQUIRED,
      details: [{ entity: 'Defaults', field: 'accountId' }],
    });
    expect(refusal(() => run(`UPDATE ${tables.defaults} SET category_id = NULL`)).code).toBe(
      AppErrorCode.FIELD_REQUIRED,
    );
  });

  it('the default exists: an unknown id is a REFERENCE_INVALID', () => {
    expect(refusal(() => run(`UPDATE ${tables.defaults} SET account_id = 9999`)).code).toBe(
      AppErrorCode.REFERENCE_INVALID,
    );
    expect(refusal(() => run(`UPDATE ${tables.defaults} SET category_id = 9999`)).code).toBe(
      AppErrorCode.REFERENCE_INVALID,
    );
  });

  it("the default account and category can't be deleted (DEFAULT_DELETE)", () => {
    const { accountId, categoryId } = defaults();
    expect(refusal(() => run(`DELETE FROM ${tables.accounts} WHERE id = ?`, accountId))).toEqual({
      code: AppErrorCode.DEFAULT_DELETE,
      details: [{ entity: 'Account' }],
    });
    expect(refusal(() => run(`DELETE FROM ${tables.categories} WHERE id = ?`, categoryId))).toEqual(
      { code: AppErrorCode.DEFAULT_DELETE, details: [{ entity: 'Category' }] },
    );
  });

  it('setDefault is one write to the row, and isDefault reads it', () => {
    const { accountId } = insertAccount('A');
    accountService.setDefault(accountId);
    expect(defaults().accountId).toBe(accountId);
    expect(
      accountService
        .getAll()
        .filter((a) => a.isDefault)
        .map((a) => a.id),
    ).toEqual([accountId]);

    const categoryId = Number(categoryService.create('New default'));
    categoryService.setDefault(categoryId);
    expect(
      categoryService
        .getAll()
        .filter((c) => c.isDefault)
        .map((c) => c.id),
    ).toEqual([categoryId]);
  });

  it('the old default can be deleted once another is the default', () => {
    const old = defaults().accountId;
    const { accountId } = insertAccount('A');
    accountService.setDefault(accountId);
    // The old default still has the seed's movements, which block an account delete (known issue).
    run(`DELETE FROM ${tables.movements} WHERE account_id = ?`, old);
    expect(service().transaction(() => accountService.delete(old))).toBe(true);
  });
});

describe('the bootstrap rows and the schema check', () => {
  beforeEach(() => {
    service().dropAllTables();
    service().migrate();
  });

  it('an empty database gets the default account, its envelope, the category and the row', () => {
    const { accountId, categoryId } = defaults();
    expect(accountService.getById(accountId)!.name).toBe('Default');
    expect(categoryService.getById(categoryId)!.name).toBe('Uncategorized');
    expect(
      envelopeService.getAll().filter((e) => e.accountId === accountId && e.isDefault),
    ).toHaveLength(1);
  });

  it('refuses to start on a table from an older schema', () => {
    service().transaction(() => {
      run(`DROP TABLE ${tables.tags}`);
      run(`CREATE TABLE ${tables.tags} (id INTEGER PRIMARY KEY, name TEXT)`);
    });
    expect(() => service().migrate()).toThrow(/tags table is from an older schema/);
  });
});

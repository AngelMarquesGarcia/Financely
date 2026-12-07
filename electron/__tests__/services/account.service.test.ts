import { describe, it, expect, beforeAll, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-account');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { accountService } from '../../services/account.service';
import { movementService } from '../../services/movement.service';
import { envelopeService } from '../../services/envelope.service';
import { AppErrorCode } from '@shared/error-codes';
import { Account } from '@shared/domain';
import { refusal, run } from '../helpers/refusal';

describe('AccountService', () => {
  beforeAll(() => {
    resetTestDb();
  });

  beforeEach(() => {
    resetTestDb();
  });

  it('create throws FIELD_REQUIRED for an empty name', () => {
    expect(() => accountService.create('  ')).toThrow('FIELD_REQUIRED Account.name');
  });

  it('create throws DUPLICATE for a name in use, update allows keeping its own', () => {
    const id = Number(accountService.create('Twice'));
    expect(() => accountService.create('Twice')).toThrow('DUPLICATE Account.name="Twice"');
    const account = Account.from(accountService.getById(id)!);
    expect(accountService.update(account)).toBe(true);
    const other = Account.from({ ...account, id: Number(accountService.create('Other')) });
    expect(() => accountService.update(other)).toThrow('DUPLICATE Account.name="Twice"');
  });

  it('create throws FIELD_INVALID for a starting balance that is not whole cents', () => {
    expect(() => accountService.create('Bad', undefined, 1.5)).toThrow(
      'FIELD_INVALID Account.startingBalance=1.5 (a whole number of cents)',
    );
  });

  it('update and delete throw NOT_FOUND for an account that does not exist', () => {
    const ghost = Account.from({ ...accountService.getAll()[0], id: 9999 });
    expect(() => accountService.update(ghost)).toThrow('NOT_FOUND Account.id=9999');
    expect(() => accountService.delete(9999)).toThrow('NOT_FOUND Account.id=9999');
  });

  it('the database refuses an empty name, a duplicate one and a starting balance in fractions', () => {
    const id = Number(accountService.create('Raw'));
    expect(refusal(() => run(`UPDATE accounts SET name = ' ' WHERE id = ?`, id))).toEqual({
      code: AppErrorCode.FIELD_REQUIRED,
      details: [{ entity: 'Account', field: 'name' }],
    });
    expect(refusal(() => run(`UPDATE accounts SET name = 'Default' WHERE id = ?`, id))).toEqual({
      code: AppErrorCode.DUPLICATE,
      details: [{ entity: 'Account', field: 'name' }],
    });
    expect(
      refusal(() => run(`UPDATE accounts SET starting_balance = 2.5 WHERE id = ?`, id)),
    ).toEqual({
      code: AppErrorCode.FIELD_INVALID,
      details: [{ entity: 'Account', field: 'startingBalance' }],
    });
  });

  it('create auto-creates a default envelope named after the account', () => {
    const name = 'Savings Account';
    const accountId = Number(accountService.create(name));

    const envelopes = envelopeService.getAll();
    const created = envelopes.find((e) => e.accountId === accountId);
    expect(created).toBeDefined();
    expect(created!.name).toBe(name);
    expect(created!.isDefault).toBe(true);
  });

  it('delete throws DEFAULT_DELETE for the default account', () => {
    const accounts = accountService.getAll();
    const defaultAcc = accounts.find((a) => a.isDefault);
    expect(defaultAcc).toBeDefined();
    expect(() => accountService.delete(defaultAcc!.id)).toThrow(AppErrorCode.DEFAULT_DELETE);
  });

  it('setDefault throws NOT_FOUND for an account that does not exist', () => {
    expect(() => accountService.setDefault(9999)).toThrow('NOT_FOUND Account.id=9999');
  });

  it('delete succeeds for a non-default account', () => {
    const newId = Number(accountService.create('Temp Account'));
    expect(accountService.delete(newId)).toBe(true);
    expect(accountService.getAll().find((a) => a.id === newId)).toBeUndefined();
  });

  it('setDefault changes the default', () => {
    const newId = Number(accountService.create('New Main'));
    accountService.setDefault(newId);
    const after = accountService.getAll();
    const defaults = after.filter((a) => a.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].id).toBe(newId);
  });

  it('getStats aggregates income/expense and envelope count', () => {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
    );
    const before = accountService.getStats();
    const accountId = Number(accountService.create('Stats Account'));
    const envelopeId = Number(
      (db.prepare('SELECT id FROM envelopes WHERE account_id = ?').get(accountId) as { id: number })
        .id,
    );
    movementService.create(
      accountId,
      'Income1',
      null,
      10000,
      true,
      new Date('2024-04-01'),
      catId,
      new Map([[envelopeId, 10000]]),
      null,
    );
    movementService.create(
      accountId,
      'Expense1',
      null,
      2500,
      false,
      new Date('2024-04-02'),
      catId,
      new Map([[envelopeId, 2500]]),
      null,
    );
    const after = accountService.getStats();
    expect(after.totalIncomeCents - before.totalIncomeCents).toBe(10000);
    expect(after.totalExpenseCents - before.totalExpenseCents).toBe(2500);
    expect(after.balanceCents - before.balanceCents).toBe(7500);
    expect(after.envelopeCount).toBe(before.envelopeCount + 1);
  });

  it('getStats excludes anomalous movements from the without-anomalies totals but keeps them in balance', () => {
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
    );
    const accountId = Number(accountService.create('Anom Stats Account'));
    const envelopeId = Number(
      (db.prepare('SELECT id FROM envelopes WHERE account_id = ?').get(accountId) as { id: number })
        .id,
    );
    const before = accountService.getStats();
    // A normal expense and an anomalous one (a car purchase drawn from savings).
    movementService.create(
      accountId,
      'Groceries',
      null,
      3000,
      false,
      new Date('2024-04-01'),
      catId,
      new Map([[envelopeId, 3000]]),
      null,
    );
    movementService.create(
      accountId,
      'New car',
      null,
      200000,
      false,
      new Date('2024-04-02'),
      catId,
      new Map([[envelopeId, 200000]]),
      null,
      true,
    );
    const after = accountService.getStats();

    // All-inclusive expense counts both; the without-anomalies figure omits the car.
    expect(after.totalExpenseCents - before.totalExpenseCents).toBe(203000);
    expect(after.totalExpenseWithoutAnomaliesCents - before.totalExpenseWithoutAnomaliesCents).toBe(
      3000,
    );
    // Balance always reflects real money — the anomalous expense still drained it.
    expect(after.balanceCents - before.balanceCents).toBe(-203000);
  });
});

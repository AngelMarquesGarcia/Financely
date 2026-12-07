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
import { Account, Envelope } from '@shared/domain';
import type { NewEnvelopeT } from '@shared/types';
import { accountRepository } from '../../repository/account-repository.service';
import { refusal, run } from '../helpers/refusal';
import { createAccount, createEnvelope } from '../helpers/create';

describe('AccountService', () => {
  beforeAll(() => {
    resetTestDb();
  });

  beforeEach(() => {
    resetTestDb();
  });

  it('create throws FIELD_REQUIRED for an empty name', () => {
    expect(() => createAccount('  ')).toThrow('FIELD_REQUIRED Account.name');
  });

  it('create throws DUPLICATE for a name in use, update allows keeping its own', () => {
    const id = Number(createAccount('Twice'));
    expect(() => createAccount('Twice')).toThrow('DUPLICATE Account.name="Twice"');
    const account = Account.from(accountService.getById(id)!);
    expect(accountService.update(account)).toBe(true);
    const other = Account.from({ ...account, id: Number(createAccount('Other')) });
    expect(() => accountService.update(other)).toThrow('DUPLICATE Account.name="Twice"');
  });

  it('create throws FIELD_INVALID for a starting balance that is not whole cents', () => {
    expect(() => createAccount('Bad', undefined, 1.5)).toThrow(
      'FIELD_INVALID Account.startingBalance=1.5 (a whole number of cents)',
    );
  });

  it('update and delete throw NOT_FOUND for an account that does not exist', () => {
    const ghost = Account.from({ ...accountService.getAll()[0], id: 9999 });
    expect(() => accountService.update(ghost)).toThrow('NOT_FOUND Account.id=9999');
    expect(() => accountService.delete(9999)).toThrow('NOT_FOUND Account.id=9999');
  });

  it('the database refuses an empty name, a duplicate one and a starting balance in fractions', () => {
    const id = Number(createAccount('Raw'));
    expect(refusal(() => run(`UPDATE accounts SET name = ' ' WHERE id = ?`, id))).toEqual({
      code: AppErrorCode.FIELD_REQUIRED,
      details: [{ entity: 'Account', field: 'name' }],
    });
    expect(refusal(() => run(`UPDATE accounts SET name = 'Default' WHERE id = ?`, id))).toEqual({
      code: AppErrorCode.DUPLICATE,
      details: [{ entity: 'Account', field: 'name' }],
    });
    expect(
      refusal(() =>
        run(
          `INSERT INTO accounts (name, starting_balance, creation_date) VALUES ('Frac', 2.5, '2000-01-01')`,
        ),
      ),
    ).toEqual({
      code: AppErrorCode.FIELD_INVALID,
      details: [{ entity: 'Account', field: 'startingBalance' }],
    });
  });

  it('create auto-creates a default envelope named after the account', () => {
    const name = 'Savings Account';
    const accountId = Number(createAccount(name));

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
    const newId = Number(createAccount('Temp Account'));
    expect(accountService.delete(newId)).toBe(true);
    expect(accountService.getAll().find((a) => a.id === newId)).toBeUndefined();
  });

  it('setDefault changes the default', () => {
    const newId = Number(createAccount('New Main'));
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
    const accountId = Number(createAccount('Stats Account'));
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
    const accountId = Number(createAccount('Anom Stats Account'));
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

describe('AccountService — starting balances on the envelopes', () => {
  beforeEach(() => resetTestDb());

  const day = new Date(2026, 0, 1);

  it('creates the account with its envelopes; the first is the default', () => {
    const id = accountService.create('Bank', day, 1500, [
      { name: 'Main', startingBalance: 1000 },
      { name: 'Spare', startingBalance: 500 },
    ]);
    const envelopes = envelopeService.getAll().filter((e) => e.accountId === id);
    expect(envelopes.map((e) => [e.name, e.isDefault, e.startingBalance])).toEqual([
      ['Main', true, 1000],
      ['Spare', false, 500],
    ]);
  });

  it('without envelopes, creates one default envelope holding the whole starting balance', () => {
    const cases: [string, NewEnvelopeT[] | null | undefined][] = [
      ['Bank', []],
      ['Bank 2', undefined],
      ['Bank 3', null],
    ];
    for (const [name, envelopes] of cases) {
      const id = accountService.create(name, day, 1500, envelopes);
      const created = envelopeService.getAll().filter((e) => e.accountId === id);
      expect(created.map((e) => [e.name, e.isDefault, e.startingBalance])).toEqual([
        ['Unassigned', true, 1500],
      ]);
    }
  });

  it('refuses a list that is not one, a bad envelope, a repeated name and balances that do not add up', () => {
    expect(() =>
      accountService.create('Bank', day, 0, 'Main' as unknown as NewEnvelopeT[]),
    ).toThrow('FIELD_INVALID Account.envelopes (a list of envelopes)');
    expect(() =>
      accountService.create('Bank', day, 0, [{ name: ' ', startingBalance: 0 }]),
    ).toThrow('FIELD_REQUIRED Envelope.name');
    expect(() =>
      accountService.create('Bank', day, 0, [{ name: 'Main', startingBalance: 0.5 }]),
    ).toThrow('FIELD_INVALID Envelope.startingBalance=0.5 (a whole number of cents)');
    expect(() =>
      accountService.create('Bank', day, 0, [
        { name: 'Main', startingBalance: 0 },
        { name: 'Main', startingBalance: 0 },
      ]),
    ).toThrow('DUPLICATE Envelope.name="Main"');
    expect(() =>
      accountService.create('Bank', day, 1000, [
        { name: 'Main', startingBalance: 600 },
        { name: 'Spare', startingBalance: 300 },
      ]),
    ).toThrow('SPLIT_SUM_MISMATCH Account, Account.startingBalance=1000 (900)');
  });

  it('the repository re-checks the written starting balances', () => {
    expect(() =>
      accountRepository.insertWithEnvelopes(
        { name: 'Bank', description: undefined, startingBalance: 1000, creationDate: day },
        [{ name: 'Main', startingBalance: 999 }],
      ),
    ).toThrow(/^SPLIT_SUM_MISMATCH Account\.id=\d+, Account\.startingBalance=1000 \(999\)$/);
  });

  it('starting balances are FINAL: an envelope created later starts at 0', () => {
    const id = accountService.create('Bank', day, 1000, [{ name: 'Main', startingBalance: 1000 }]);
    expect(() => createEnvelope('Later', id, 100, null, null, null, day)).toThrow(
      'ENVELOPE_STARTING_BALANCE_NOT_ZERO Envelope.startingBalance=100',
    );
    const account = Account.from(accountService.getById(id)!);
    expect(() => accountService.update(Account.from({ ...account, startingBalance: 5 }))).toThrow(
      'FIELD_FINAL Account.startingBalance=5',
    );
    const main = envelopeService.getAll().find((e) => e.accountId === id)!;
    expect(() => envelopeService.update(Envelope.from({ ...main, startingBalance: 5 }))).toThrow(
      'FIELD_FINAL Envelope.startingBalance=5',
    );
    expect(refusal(() => run(`UPDATE accounts SET starting_balance = 5 WHERE id = ?`, id))).toEqual(
      {
        code: AppErrorCode.FIELD_FINAL,
        details: [{ entity: 'Account', field: 'startingBalance' }],
      },
    );
    expect(
      refusal(() => run(`UPDATE envelopes SET starting_balance = 5 WHERE id = ?`, main.id)),
    ).toEqual({
      code: AppErrorCode.FIELD_FINAL,
      details: [{ entity: 'Envelope', field: 'startingBalance' }],
    });
  });
});

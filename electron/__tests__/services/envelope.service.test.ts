import { describe, it, expect, beforeAll, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-envelope');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { defaultAccountId } from '../helpers/default-account';
import { envelopeService } from '../../services/envelope.service';
import { accountService } from '../../services/account.service';
import { movementService } from '../../services/movement.service';
import { Envelope } from '@shared/domain';
import { AppErrorCode } from '@shared/error-codes';
import { refusal, run } from '../helpers/refusal';

describe('EnvelopeService — delete, setDefault, and account-create side effect', () => {
  beforeAll(() => {
    resetTestDb();
  });

  beforeEach(() => {
    resetTestDb();
  });

  it('delete refuses when the target is the default envelope', () => {
    const defaultEnv = envelopeService.getAll().find((e) => e.isDefault);
    expect(defaultEnv).toBeDefined();
    expect(() => envelopeService.delete(defaultEnv!.id)).toThrow(AppErrorCode.DEFAULT_DELETE);
  });

  it('delete reassigns movements to the account default and removes the envelope', () => {
    const envs = envelopeService.getAll();
    const monthly = envs.find((e) => e.name === 'Monthly Expenses')!;
    const unassigned = envs.find((e) => e.name === 'Unassigned' && e.isDefault)!;
    expect(monthly.accountId).toBe(unassigned.accountId);

    const db = DatabaseService.getInstance().db;
    const movRow = db
      .prepare('SELECT movement_id AS id FROM movement_envelopes WHERE envelope_id = ? LIMIT 1')
      .get(monthly.id) as { id: number } | undefined;
    expect(movRow).toBeDefined();
    const movId = movRow!.id;

    expect(envelopeService.delete(monthly.id)).toBe(true);

    const after = movementService.getById(movId)!;
    expect(after.envelopeIdMap.has(unassigned.id)).toBe(true);
    expect(after.envelopeIdMap.has(monthly.id)).toBe(false);
    expect(envelopeService.getAll().find((e) => e.id === monthly.id)).toBeUndefined();
  });

  it('delete merges a split allocation when the movement already targets the account default', () => {
    const envs = envelopeService.getAll();
    const monthly = envs.find((e) => e.name === 'Monthly Expenses')!;
    const unassigned = envs.find((e) => e.name === 'Unassigned' && e.isDefault)!;
    const db = DatabaseService.getInstance().db;
    const catId = Number(
      (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
    );

    // A movement split across the doomed envelope and the account default.
    const movId = Number(
      movementService.create(
        defaultAccountId(),
        'Split',
        null,
        3000,
        false,
        new Date(2026, 3, 9),
        catId,
        new Map([
          [monthly.id, 2000],
          [unassigned.id, 1000],
        ]),
        null,
      ),
    );

    expect(envelopeService.delete(monthly.id)).toBe(true);

    const after = movementService.getById(movId)!;
    // The two allocations collapse into one on the default, preserving the total.
    expect(after.envelopeIdMap.size).toBe(1);
    expect(after.envelopeIdMap.get(unassigned.id)).toBe(3000);
  });

  it('setDefault clears the previous default in the same account', () => {
    const envs = envelopeService.getAll();
    const oldDefault = envs.find((e) => e.isDefault)!;
    const sibling = envs.find((e) => !e.isDefault && e.accountId === oldDefault.accountId)!;

    envelopeService.setDefault(sibling.id);

    const after = envelopeService.getAll();
    const defaultsInAccount = after.filter(
      (e) => e.isDefault && e.accountId === oldDefault.accountId,
    );
    expect(defaultsInAccount).toHaveLength(1);
    expect(defaultsInAccount[0].id).toBe(sibling.id);
    expect(after.find((e) => e.id === oldDefault.id)!.isDefault).toBe(false);
  });

  // ── budget ───────────────────────────────────────────────────────────────
  it('create persists the budget', () => {
    const accId = envelopeService.getAll().find((e) => e.isDefault)!.accountId!;
    const id = Number(envelopeService.create('Budgeted', accId, 0, 30000));
    expect(envelopeService.getById(id)!.budgetCents).toBe(30000);
  });

  it('create defaults the budget to null when omitted', () => {
    const accId = envelopeService.getAll().find((e) => e.isDefault)!.accountId!;
    const id = Number(envelopeService.create('No budget', accId));
    expect(envelopeService.getById(id)!.budgetCents).toBeNull();
  });

  it('create rejects a negative budget', () => {
    const accId = envelopeService.getAll().find((e) => e.isDefault)!.accountId!;
    expect(() => envelopeService.create('Bad', accId, 0, -1)).toThrow(
      'FIELD_INVALID Envelope.budgetCents=-1 (a whole number of cents, at least 0)',
    );
  });

  it('update rejects a negative budget', () => {
    const env = envelopeService.getAll().find((e) => e.name === 'Monthly Expenses')!;
    expect(() => envelopeService.update(Envelope.from({ ...env, budgetCents: -5 }))).toThrow(
      'FIELD_INVALID Envelope.budgetCents=-5',
    );
  });

  it('create persists the savings cap and rejects a negative one', () => {
    const accId = envelopeService.getAll().find((e) => e.isDefault)!.accountId!;
    const id = Number(envelopeService.create('Capped', accId, 0, 30000, 60000));
    expect(envelopeService.getById(id)!.maxSavingsCents).toBe(60000);
    expect(() => envelopeService.create('Bad cap', accId, 0, 30000, -1)).toThrow(
      'FIELD_INVALID Envelope.maxSavingsCents=-1',
    );
  });

  it('update rejects a negative savings cap', () => {
    const env = envelopeService.getAll().find((e) => e.name === 'Monthly Expenses')!;
    expect(() => envelopeService.update(Envelope.from({ ...env, maxSavingsCents: -5 }))).toThrow(
      'FIELD_INVALID Envelope.maxSavingsCents=-5',
    );
  });

  it('update lets the default envelope change its name and budget, but not set a savings cap', () => {
    const def = envelopeService.getAll().find((e) => e.isDefault)!;
    expect(
      envelopeService.update(Envelope.from({ ...def, name: 'Renamed', budgetCents: 25000 })),
    ).toBe(true);
    const saved = envelopeService.getById(def.id)!;
    expect(saved.name).toBe('Renamed');
    expect(saved.budgetCents).toBe(25000);
    expect(() =>
      envelopeService.update(Envelope.from({ ...saved, maxSavingsCents: 90000 })),
    ).toThrow(
      `ENVELOPE_DEFAULT_CAN_OVERFLOW Envelope.id=${def.id}, Envelope.maxSavingsCents=90000`,
    );
    const other = envelopeService.getAll().find((e) => !e.isDefault)!;
    expect(() =>
      envelopeService.update(Envelope.from({ ...saved, overflowsTo: other.id })),
    ).toThrow(AppErrorCode.ENVELOPE_DEFAULT_CAN_OVERFLOW);
  });

  it('update refuses changing the account (FIELD_FINAL) or flipping isDefault', () => {
    const def = envelopeService.getAll().find((e) => e.isDefault)!;
    const other = envelopeService.getAll().find((e) => !e.isDefault)!;
    const otherAccount = Number(accountService.create('Elsewhere'));
    expect(() =>
      envelopeService.update(Envelope.from({ ...other, accountId: otherAccount })),
    ).toThrow(`FIELD_FINAL Envelope.accountId=${otherAccount}`);
    expect(() => envelopeService.update(Envelope.from({ ...other, isDefault: true }))).toThrow(
      'FIELD_FINAL Envelope.isDefault=true',
    );
    expect(() => envelopeService.update(Envelope.from({ ...def, isDefault: false }))).toThrow(
      'FIELD_FINAL Envelope.isDefault=false',
    );
  });

  it('create and update check the name: FIELD_REQUIRED, and DUPLICATE only within the account', () => {
    const accId = envelopeService.getAll().find((e) => e.isDefault)!.accountId!;
    expect(() => envelopeService.create(' ', accId)).toThrow('FIELD_REQUIRED Envelope.name');
    expect(() => envelopeService.create('Savings', accId)).toThrow(
      `DUPLICATE Envelope.accountId=${accId}, Envelope.name="Savings"`,
    );
    const otherAccount = Number(accountService.create('Elsewhere'));
    expect(envelopeService.create('Savings', otherAccount)).toBeGreaterThan(0);
  });

  it('create checks the account: FIELD_REQUIRED when missing, REFERENCE_INVALID when unknown', () => {
    expect(() => envelopeService.create('X', null as unknown as number)).toThrow(
      'FIELD_REQUIRED Envelope.accountId',
    );
    expect(() => envelopeService.create('X', 9999)).toThrow(
      'REFERENCE_INVALID Envelope.accountId=9999, Account',
    );
  });

  it('the overflow target: not itself, existing, and in the same account', () => {
    const monthly = envelopeService.getAll().find((e) => e.name === 'Monthly Expenses')!;
    expect(() =>
      envelopeService.update(Envelope.from({ ...monthly, overflowsTo: monthly.id })),
    ).toThrow(`ENVELOPE_OVERFLOWS_TO_SELF Envelope.id=${monthly.id}`);
    expect(() => envelopeService.update(Envelope.from({ ...monthly, overflowsTo: 9999 }))).toThrow(
      AppErrorCode.REFERENCE_INVALID,
    );
    const otherAccount = Number(accountService.create('Elsewhere'));
    const foreign = envelopeService.getAll().find((e) => e.accountId === otherAccount)!;
    expect(() =>
      envelopeService.update(Envelope.from({ ...monthly, overflowsTo: foreign.id })),
    ).toThrow(
      `REFERENCE_CROSS_ACCOUNT Envelope.accountId=${monthly.accountId}, Envelope.accountId=${otherAccount}`,
    );
  });

  it('setDefault clears the new default’s savings cap and overflow target', () => {
    const def = envelopeService.getAll().find((e) => e.isDefault)!;
    const accId = def.accountId!;
    const capped = Number(envelopeService.create('Capped', accId, 0, 100, 500, def.id));
    envelopeService.setDefault(capped);
    const saved = envelopeService.getById(capped)!;
    expect(saved.isDefault).toBe(true);
    expect(saved.maxSavingsCents).toBeNull();
    expect(saved.overflowsTo).toBeNull();
  });

  it('update, delete and setDefault throw NOT_FOUND for an envelope that does not exist', () => {
    const ghost = Envelope.from({ ...envelopeService.getAll()[0], id: 9999 });
    expect(() => envelopeService.update(ghost)).toThrow('NOT_FOUND Envelope.id=9999');
    expect(() => envelopeService.delete(9999)).toThrow('NOT_FOUND Envelope.id=9999');
    expect(() => envelopeService.setDefault(9999)).toThrow('NOT_FOUND Envelope.id=9999');
  });

  it('the database refuses what the service checks', () => {
    const envs = envelopeService.getAll();
    const def = envs.find((e) => e.isDefault)!;
    const monthly = envs.find((e) => e.name === 'Monthly Expenses')!;
    const otherAccount = Number(accountService.create('Elsewhere'));
    const foreign = envelopeService.getAll().find((e) => e.accountId === otherAccount)!;
    const cases: [string, unknown[], string, string][] = [
      [`name = ' '`, [], 'FIELD_REQUIRED', 'name'],
      [`name = 'Savings'`, [], 'DUPLICATE', 'name'],
      [`budget_cents = -1`, [], 'FIELD_INVALID', 'budgetCents'],
      [`max_savings_cents = 1.5`, [], 'FIELD_INVALID', 'maxSavingsCents'],
      [`starting_balance = 0.5`, [], 'FIELD_INVALID', 'startingBalance'],
      [`is_default = 2`, [], 'FIELD_INVALID', 'isDefault'],
      [`overflows_to = id`, [], 'ENVELOPE_OVERFLOWS_TO_SELF', 'overflowsTo'],
      [`overflows_to = ?`, [foreign.id], 'REFERENCE_CROSS_ACCOUNT', 'overflowsTo'],
      [`account_id = ?`, [otherAccount], 'FIELD_FINAL', 'accountId'],
    ];
    for (const [set, params, code, field] of cases) {
      const refused = refusal(() =>
        run(`UPDATE envelopes SET ${set} WHERE id = ?`, ...params, monthly.id),
      );
      expect(refused.code).toBe(code);
      expect(refused.details).toContainEqual({ entity: 'Envelope', field });
    }
    expect(
      refusal(() => run(`UPDATE envelopes SET max_savings_cents = 5 WHERE id = ?`, def.id)),
    ).toEqual({
      code: AppErrorCode.ENVELOPE_DEFAULT_CAN_OVERFLOW,
      details: [{ entity: 'Envelope' }],
    });
    expect(
      refusal(() =>
        run(
          `INSERT INTO envelopes (name, account_id, overflows_to) VALUES ('New', ?, ?)`,
          monthly.accountId,
          foreign.id,
        ),
      ).code,
    ).toBe(AppErrorCode.REFERENCE_CROSS_ACCOUNT);
  });

  it('accountService.create auto-creates a default envelope named after the account', () => {
    const accountName = 'Test Bank';
    const newAccountId = Number(accountService.create(accountName));

    const env = envelopeService.getAll().find((e) => e.accountId === newAccountId);
    expect(env).toBeDefined();
    expect(env!.name).toBe(accountName);
    expect(env!.isDefault).toBe(true);
  });
});

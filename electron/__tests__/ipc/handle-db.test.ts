import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { IpcResult } from '@shared/ipc-result';

/**
 * The IPC wrapper against a real database: each request is one transaction, and a rule the database
 * enforces (a trigger) reaches the renderer as the same code and details a service would throw.
 * docs/functional/backend/rules-enforcement.md (_Transactions_, _Mapping its errors to codes_).
 */

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-handle-db');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

type Listener = (event: unknown, ...args: unknown[]) => Promise<IpcResult<unknown>>;
const listeners = new Map<string, Listener>();

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
  ipcMain: { handle: (channel: string, fn: Listener) => listeners.set(channel, fn) },
}));
jest.mock('../../logging', () => ({
  Logger: class {
    log() {}
    debug() {}
  },
}));

import { AppErrorCode } from '@shared/error-codes';
import { Movement } from '@shared/domain';
import { DatabaseService } from '../../repository/database.service';
import { handle } from '../../ipc/ipc-utils';
import { Channels } from '../../ipc/channels';
import { movementService } from '../../services/movement.service';
import { resetTestDb } from '../helpers/reset-db';
import { tables } from '../../constants';

const db = () => DatabaseService.getInstance().db;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function invoke(fn: (...args: any[]) => unknown) {
  handle(Channels.ACCOUNT_GET_ALL, fn);
  return listeners.get(Channels.ACCOUNT_GET_ALL)!({ sender: {} });
}

/** A new account with its default envelope (an account can't exist without one). Call it inside a
 *  transaction: the account's foreign key to the envelope is checked at the COMMIT. */
function insertAccount(name: string): number {
  const id = Number(
    db()
      .prepare(`INSERT INTO ${tables.accounts} (name, creation_date) VALUES (?, '2000-01-01')`)
      .run(name).lastInsertRowid,
  );
  db()
    .prepare(
      `INSERT INTO ${tables.envelopes} (name, account_id, is_default, creation_date) VALUES (?, ?, 1, '2000-01-01')`,
    )
    .run(`${name} envelope`, id);
  return id;
}

const accountCount = () =>
  (db().prepare(`SELECT COUNT(*) AS n FROM ${tables.accounts}`).get() as { n: number }).n;

/** A movement, and a new account to try to move it to. */
function movementAndOtherAccount(): { id: number; accountId: number; otherAccountId: number } {
  const row = db()
    .prepare(`SELECT id, account_id AS accountId FROM ${tables.movements} LIMIT 1`)
    .get() as { id: number; accountId: number };
  const otherAccountId = DatabaseService.getInstance().transaction(() => insertAccount('Other'));
  return { ...row, otherAccountId };
}

describe('handle with a real database', () => {
  beforeEach(() => resetTestDb());

  it('undoes every write of a request that throws', async () => {
    const before = accountCount();
    const result = await invoke(() => {
      insertAccount('Written then undone');
      throw new Error('fails after writing');
    });
    expect(result).toMatchObject({ ok: false, code: AppErrorCode.UNKNOWN });
    expect(accountCount()).toBe(before);
  });

  it("undoes a repository's own (nested) transaction too", async () => {
    const before = accountCount();
    await invoke(() => {
      DatabaseService.getInstance().transaction(() => {
        insertAccount('Nested');
      });
      throw new Error('fails after the nested transaction committed its savepoint');
    });
    expect(accountCount()).toBe(before);
  });

  it('keeps the writes of a request that works', async () => {
    const before = accountCount();
    await invoke(() => insertAccount('Kept'));
    expect(accountCount()).toBe(before + 1);
  });
});

describe('FIELD_FINAL on Movement.accountId', () => {
  beforeEach(() => resetTestDb());

  it('the database refuses a raw update, and the request gets the code and field', async () => {
    const { id, accountId, otherAccountId } = movementAndOtherAccount();
    const result = await invoke(() =>
      db()
        .prepare(`UPDATE ${tables.movements} SET account_id = ? WHERE id = ?`)
        .run(otherAccountId, id),
    );
    expect(result).toEqual({
      ok: false,
      code: AppErrorCode.FIELD_FINAL,
      severity: 'error',
      details: [{ entity: 'Movement', field: 'accountId' }],
    });
    const stored = db()
      .prepare(`SELECT account_id AS accountId FROM ${tables.movements} WHERE id = ?`)
      .get(id) as { accountId: number };
    expect(stored.accountId).toBe(accountId);
  });

  it('the database lets an update through that keeps the account', () => {
    const { id, accountId } = movementAndOtherAccount();
    expect(() =>
      db()
        .prepare(`UPDATE ${tables.movements} SET account_id = ?, name = 'Renamed' WHERE id = ?`)
        .run(accountId, id),
    ).not.toThrow();
  });

  it('the service refuses it first, with the value it was given', async () => {
    const { id, otherAccountId } = movementAndOtherAccount();
    const stored = movementService.getById(id)!;
    const result = await invoke(() =>
      movementService.update(Movement.from({ ...stored, accountId: otherAccountId })),
    );
    expect(result).toEqual({
      ok: false,
      code: AppErrorCode.FIELD_FINAL,
      severity: 'error',
      details: [{ entity: 'Movement', field: 'accountId', value: otherAccountId }],
    });
  });
});

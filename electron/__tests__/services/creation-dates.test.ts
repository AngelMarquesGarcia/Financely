import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-creation-dates');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { accountService } from '../../services/account.service';
import { envelopeService } from '../../services/envelope.service';
import { movementService } from '../../services/movement.service';
import { transferService } from '../../services/transfer.service';
import { periodicMovementService } from '../../services/periodic-movement.service';
import { importExportService } from '../../services/import-export.service';
import { categoryRepository } from '../../repository/category-repository.service';
import { AppErrorCode } from '@shared/error-codes';
import { Account, Envelope, Movement } from '@shared/domain';
import { dateToISO } from '../../repository/date-utils';
import { resetTestDb } from '../helpers/reset-db';
import { refusal, run } from '../helpers/refusal';
import { createAccount, createEnvelope } from '../helpers/create';

const day = (iso: string) => new Date(`${iso}T00:00:00`);
const category = () => categoryRepository.getAllCategories()[0].id;
const iso = (d: Date) => dateToISO(d);

/** An account created on `created`, with its default envelope (same day). */
function account(created: string, name = 'Dated'): { id: number; envelope: number } {
  const id = Number(createAccount(name, undefined, 0, day(created)));
  const envelope = envelopeService.getAll().find((e) => e.accountId === id && e.isDefault)!.id;
  return { id, envelope };
}

function movement(accountId: number, envelopeId: number, date: string): number {
  return Number(
    movementService.create(
      accountId,
      'Dated movement',
      null,
      1000,
      false,
      day(date),
      category(),
      new Map([[envelopeId, 1000]]),
      null,
    ),
  );
}

function periodic(accountId: number, envelopeId: number, dayOfMonth = 1): number {
  return Number(
    periodicMovementService.create({
      accountId,
      name: `Template ${dayOfMonth}`,
      concept: null,
      quantityCents: 1000,
      isPositive: false,
      dayOfMonth,
      categoryId: category(),
      envelopeIdMap: new Map([[envelopeId, 1000]]),
      additionalNotes: null,
    }),
  );
}

const coded = (code: AppErrorCode, entity: string, field: string) => ({
  code,
  details: [{ entity, field }],
});

describe('Creation dates — the services', () => {
  beforeEach(() => resetTestDb());

  it('account create needs a valid creation date; its default envelope gets the same', () => {
    expect(() =>
      accountService.create('No date', null as unknown as Date, 0, [
        { name: 'E', startingBalance: 0 },
      ]),
    ).toThrow('FIELD_REQUIRED Account.creationDate');
    expect(() =>
      accountService.create('Bad date', new Date('nope'), 0, [{ name: 'E', startingBalance: 0 }]),
    ).toThrow(/^FIELD_INVALID Account\.creationDate=.* \(a valid date\)/);
    const { id, envelope } = account('2026-03-15');
    expect(iso(accountService.getById(id)!.creationDate)).toBe('2026-03-15');
    expect(iso(envelopeService.getById(envelope)!.creationDate)).toBe('2026-03-15');
  });

  it('an envelope is not created before its account (the same day is fine)', () => {
    const { id } = account('2026-03-15');
    expect(() => createEnvelope('Early', id, 0, null, null, null, day('2026-03-14'))).toThrow(
      'DATE_BEFORE_START Envelope.creationDate="2026-03-14", Account.creationDate="2026-03-15"',
    );
    expect(createEnvelope('Same day', id, 0, null, null, null, day('2026-03-15'))).toBeGreaterThan(
      0,
    );
  });

  it('a movement is not dated before its account or its envelopes', () => {
    const { id, envelope } = account('2026-03-15');
    expect(() => movement(id, envelope, '2026-03-14')).toThrow(
      'DATE_BEFORE_START Movement.date="2026-03-14", Account.creationDate="2026-03-15"',
    );
    const later = Number(createEnvelope('Later', id, 0, null, null, null, day('2026-04-01')));
    expect(() => movement(id, later, '2026-03-20')).toThrow(
      'DATE_BEFORE_START Movement.date="2026-03-20", Envelope.creationDate="2026-04-01"',
    );
    const ok = movement(id, later, '2026-04-01');
    const stored = Movement.from(movementService.getById(ok)!);
    expect(() =>
      movementService.update(Movement.from({ ...stored, date: day('2026-03-31') })),
    ).toThrow('DATE_BEFORE_START Movement.date="2026-03-31", Envelope.creationDate="2026-04-01"');
  });

  it('a transfer is not dated before either envelope', () => {
    const { id, envelope } = account('2026-03-01');
    const later = Number(createEnvelope('Later', id, 0, null, null, null, day('2026-04-01')));
    expect(() => transferService.create(envelope, later, 500, day('2026-03-31'))).toThrow(
      'DATE_BEFORE_START Transfer.date="2026-03-31", Envelope.creationDate="2026-04-01"',
    );
    expect(() => transferService.create(later, envelope, 500, day('2026-03-31'))).toThrow(
      'DATE_BEFORE_START Transfer.date="2026-03-31", Envelope.creationDate="2026-04-01"',
    );
    expect(transferService.create(envelope, later, 500, day('2026-04-01'))).toBeGreaterThan(0);
  });

  it("a periodic movement's first instance is not before its account or its envelopes", () => {
    const now = new Date();
    const firstOfMonth = iso(new Date(now.getFullYear(), now.getMonth(), 1));
    const secondOfMonth = iso(new Date(now.getFullYear(), now.getMonth(), 2));
    const { id, envelope } = account(secondOfMonth);
    // Created this month, on day 1: before the account (created on the 2nd).
    expect(() => periodic(id, envelope, 1)).toThrow(
      `DATE_BEFORE_START PeriodicMovement.startMonth="${firstOfMonth}", Account.creationDate="${secondOfMonth}"`,
    );
    expect(periodic(id, envelope, 2)).toBeGreaterThan(0);
  });

  it('a periodic update can not move its start before its account', () => {
    const { id, envelope } = account('2020-01-15');
    const template = periodicMovementService.getById(periodic(id, envelope, 20))!;
    expect(() =>
      periodicMovementService.update({
        ...template,
        startMonth: { year: 2020, month: 0 },
        dayOfMonth: 10,
      }),
    ).toThrow(
      'DATE_BEFORE_START PeriodicMovement.startMonth="2020-01-10", Account.creationDate="2020-01-15"',
    );
    expect(
      periodicMovementService.update({
        ...template,
        startMonth: { year: 2020, month: 0 },
        dayOfMonth: 31,
      }),
    ).toBe(true);
  });

  it("an account's creation date moves earlier freely, later only up to its envelopes'", () => {
    const { id, envelope } = account('2026-03-15');
    const stored = Account.from(accountService.getById(id)!);
    expect(
      accountService.update(Account.from({ ...stored, creationDate: day('2026-01-01') })),
    ).toBe(true);
    // Its default envelope still starts on 2026-03-15.
    expect(() =>
      accountService.update(Account.from({ ...stored, creationDate: day('2026-03-16') })),
    ).toThrow(
      'DATE_BEFORE_START Envelope.creationDate="2026-03-15", Account.creationDate="2026-03-16"',
    );
    const env = Envelope.from(envelopeService.getById(envelope)!);
    expect(envelopeService.update(Envelope.from({ ...env, creationDate: day('2026-04-01') }))).toBe(
      true,
    );
    expect(
      accountService.update(Account.from({ ...stored, creationDate: day('2026-04-01') })),
    ).toBe(true);
  });

  it("an envelope's creation date moves earlier up to its account's, later up to its first use", () => {
    const { id, envelope } = account('2026-03-01');
    const env = Envelope.from(envelopeService.getById(envelope)!);
    const at = (date: string) => Envelope.from({ ...env, creationDate: day(date) });
    expect(() => envelopeService.update(at('2026-02-28'))).toThrow(
      'DATE_BEFORE_START Envelope.creationDate="2026-02-28", Account.creationDate="2026-03-01"',
    );
    movement(id, envelope, '2026-03-10');
    expect(() => envelopeService.update(at('2026-03-11'))).toThrow(
      'DATE_BEFORE_START Movement.date="2026-03-10", Envelope.creationDate="2026-03-11"',
    );
    expect(envelopeService.update(at('2026-03-10'))).toBe(true);
  });

  it("an envelope's creation date can't move past a transfer or a periodic first instance", () => {
    const { id, envelope } = account('2020-01-01');
    const other = Number(createEnvelope('Other', id, 0, null, null, null, day('2020-01-01')));
    transferService.create(other, envelope, 500, day('2020-02-10'));
    const env = Envelope.from(envelopeService.getById(envelope)!);
    expect(() =>
      envelopeService.update(Envelope.from({ ...env, creationDate: day('2020-02-11') })),
    ).toThrow('DATE_BEFORE_START Transfer.date="2020-02-10", Envelope.creationDate="2020-02-11"');

    const template = periodicMovementService.getById(periodic(id, other, 5))!;
    periodicMovementService.update({ ...template, startMonth: { year: 2020, month: 2 } });
    const otherEnv = Envelope.from(envelopeService.getById(other)!);
    expect(() =>
      envelopeService.update(Envelope.from({ ...otherEnv, creationDate: day('2020-03-06') })),
    ).toThrow('DATE_BEFORE_START Transfer.date="2020-02-10", Envelope.creationDate="2020-03-06"');
    const third = Number(createEnvelope('Third', id, 0, null, null, null, day('2020-01-01')));
    const t2 = periodicMovementService.getById(periodic(id, third, 7))!;
    periodicMovementService.update({ ...t2, startMonth: { year: 2020, month: 2 } });
    const thirdEnv = Envelope.from(envelopeService.getById(third)!);
    expect(() =>
      envelopeService.update(Envelope.from({ ...thirdEnv, creationDate: day('2020-03-08') })),
    ).toThrow(
      'DATE_BEFORE_START PeriodicMovement.startMonth="2020-03-07", Envelope.creationDate="2020-03-08"',
    );
  });

  it('import moves the account and the envelopes it uses back to the earliest movement', () => {
    const { id, envelope } = account('2026-06-01');
    const csv = 'concept,quantity,date\nOld one,-10.00,2026-03-05\nNewer,-5.00,2026-07-01\n';
    const { drafts } = importExportService.previewImport(csv, id);
    expect(importExportService.commitImport(drafts, id)).toBe(2);
    expect(iso(accountService.getById(id)!.creationDate)).toBe('2026-03-05');
    expect(iso(envelopeService.getById(envelope)!.creationDate)).toBe('2026-03-05');
  });

  it('the overflow redirect is dated no earlier than its target envelope', () => {
    const { id } = account('2026-03-01');
    const capped = Number(createEnvelope('Capped', id, 0, 0, 0, null, day('2026-03-01')));
    const sink = Number(createEnvelope('Sink', id, 0, null, null, null, day('2026-03-20')));
    const env = Envelope.from(envelopeService.getById(capped)!);
    envelopeService.update(Envelope.from({ ...env, overflowsTo: sink }));
    movementService.create(
      id,
      'Income',
      null,
      1000,
      true,
      day('2026-03-25'),
      category(),
      new Map([[capped, 1000]]),
      null,
    );
    const [transfer] = transferService.getForEnvelope(sink);
    expect(iso(transfer.date)).toBe('2026-03-20');
  });
});

describe('Creation dates — the database (raw writes)', () => {
  beforeEach(() => resetTestDb());

  it('refuses a missing or invalid creation date', () => {
    const { id, envelope } = account('2026-03-01');
    expect(refusal(() => run(`UPDATE accounts SET creation_date = NULL WHERE id = ?`, id))).toEqual(
      coded(AppErrorCode.FIELD_REQUIRED, 'Account', 'creationDate'),
    );
    expect(
      refusal(() => run(`UPDATE accounts SET creation_date = '2026-02-30' WHERE id = ?`, id)),
    ).toEqual(coded(AppErrorCode.FIELD_INVALID, 'Account', 'creationDate'));
    expect(
      refusal(() => run(`UPDATE envelopes SET creation_date = '2026-3-1' WHERE id = ?`, envelope)),
    ).toEqual(coded(AppErrorCode.FIELD_INVALID, 'Envelope', 'creationDate'));
  });

  it('refuses an envelope before its account, and an account moved past its envelopes', () => {
    const { id, envelope } = account('2026-03-01');
    expect(
      refusal(() =>
        run(
          `INSERT INTO envelopes (name, account_id, creation_date) VALUES ('E', ?, '2026-02-28')`,
          id,
        ),
      ),
    ).toEqual(coded(AppErrorCode.DATE_BEFORE_START, 'Envelope', 'creationDate'));
    expect(
      refusal(() =>
        run(`UPDATE envelopes SET creation_date = '2026-02-28' WHERE id = ?`, envelope),
      ),
    ).toEqual(coded(AppErrorCode.DATE_BEFORE_START, 'Envelope', 'creationDate'));
    expect(
      refusal(() => run(`UPDATE accounts SET creation_date = '2026-03-02' WHERE id = ?`, id)),
    ).toEqual(coded(AppErrorCode.DATE_BEFORE_START, 'Account', 'creationDate'));
  });

  it('refuses an envelope moved past a movement, a transfer or a periodic first instance', () => {
    const { id, envelope } = account('2020-01-01');
    const other = Number(createEnvelope('Other', id, 0, null, null, null, day('2020-01-01')));
    const third = Number(createEnvelope('Third', id, 0, null, null, null, day('2020-01-01')));
    movement(id, envelope, '2020-02-01');
    transferService.create(other, third, 100, day('2020-02-03'));
    const template = periodicMovementService.getById(periodic(id, envelope, 15))!;
    periodicMovementService.update({ ...template, startMonth: { year: 2020, month: 0 } });
    const move = (envelopeId: number, date: string) =>
      refusal(() => run(`UPDATE envelopes SET creation_date = ? WHERE id = ?`, date, envelopeId));
    const expected = coded(AppErrorCode.DATE_BEFORE_START, 'Envelope', 'creationDate');
    expect(move(envelope, '2020-01-16')).toEqual(expected); // the template, 2020-01-15
    expect(move(other, '2020-02-04')).toEqual(expected); // the transfer, from it
    expect(move(third, '2020-02-04')).toEqual(expected); // the transfer, to it
  });

  it("refuses a movement before its account's or its envelopes' creation", () => {
    const { id, envelope } = account('2026-03-01');
    const later = Number(createEnvelope('Later', id, 0, null, null, null, day('2026-04-01')));
    const insert = (date: string) =>
      run(
        `INSERT INTO movements (account_id, name, quantity_cents, isPositive, date, category_id)
         VALUES (?, 'Raw', 100, 0, ?, ?)`,
        id,
        date,
        category(),
      ).lastInsertRowid;
    const expected = coded(AppErrorCode.DATE_BEFORE_START, 'Movement', 'date');
    expect(refusal(() => insert('2026-02-28'))).toEqual(expected);
    expect(
      refusal(() => {
        const m = insert('2026-03-10');
        run(`INSERT INTO movement_envelopes VALUES (?, ?, 100)`, m, later);
      }),
    ).toEqual(expected);
    const m = movement(id, later, '2026-04-02');
    expect(refusal(() => run(`UPDATE movements SET date = '2026-03-31' WHERE id = ?`, m))).toEqual(
      expected,
    );
    const early = movement(id, envelope, '2026-03-05');
    expect(
      refusal(() =>
        run(`UPDATE movement_envelopes SET envelope_id = ? WHERE movement_id = ?`, later, early),
      ),
    ).toEqual(expected);
  });

  it('refuses a transfer before either envelope', () => {
    const { id, envelope } = account('2026-03-01');
    const later = Number(createEnvelope('Later', id, 0, null, null, null, day('2026-04-01')));
    const insert = (from: number, to: number) =>
      run(
        `INSERT INTO transfers (from_envelope_id, to_envelope_id, account_id, quantity_cents, date)
         VALUES (?, ?, ?, 100, '2026-03-15')`,
        from,
        to,
        id,
      );
    const expected = coded(AppErrorCode.DATE_BEFORE_START, 'Transfer', 'date');
    expect(refusal(() => insert(envelope, later))).toEqual(expected);
    expect(refusal(() => insert(later, envelope))).toEqual(expected);
  });

  it("refuses a periodic movement whose first instance is before its account's or envelopes'", () => {
    const { id, envelope } = account('2026-03-10');
    const later = Number(createEnvelope('Later', id, 0, null, null, null, day('2026-05-01')));
    const insert = (year: number, month: number, dayOfMonth: number) =>
      run(
        `INSERT INTO periodic_movements
           (account_id, name, quantity_cents, isPositive, day_of_month, category_id, start_year, start_month)
         VALUES (?, ?, 100, 0, ?, ?, ?, ?)`,
        id,
        `Raw ${year}-${month}-${dayOfMonth}`,
        dayOfMonth,
        category(),
        year,
        month,
      ).lastInsertRowid;
    const expected = coded(AppErrorCode.DATE_BEFORE_START, 'PeriodicMovement', 'startMonth');
    expect(refusal(() => insert(2026, 2, 9))).toEqual(expected);
    const template = Number(insert(2026, 2, 10));
    expect(
      refusal(() => run(`UPDATE periodic_movements SET day_of_month = 9 WHERE id = ?`, template)),
    ).toEqual(expected);
    expect(
      refusal(() =>
        run(`INSERT INTO periodic_movement_envelopes VALUES (?, ?, 100)`, template, later),
      ),
    ).toEqual(expected);
    run(`INSERT INTO periodic_movement_envelopes VALUES (?, ?, 100)`, template, envelope);
    expect(
      refusal(() =>
        run(
          `UPDATE periodic_movement_envelopes SET envelope_id = ? WHERE periodic_movement_id = ?`,
          later,
          template,
        ),
      ),
    ).toEqual(expected);
    // The 31st of a 30-day month is clamped to the 30th.
    const clamped = Number(insert(2026, 3, 31));
    expect(clamped).toBeGreaterThan(0);
  });
});

describe('Creation dates — the defaults and the seed', () => {
  it('the bootstrap account and envelope start today; the seed moves them to its data', () => {
    const db = DatabaseService.getInstance();
    db.dropAllTables();
    db.migrate();
    const today = iso(new Date());
    const defaultId = accountService.getAll().find((a) => a.isDefault)!.id;
    expect(iso(accountService.getById(defaultId)!.creationDate)).toBe(today);
    expect(envelopeService.getAll().map((e) => iso(e.creationDate))).toEqual([today]);
    db.createExampleData();
    expect(iso(accountService.getById(defaultId)!.creationDate)).toBe('2026-04-01');
    expect(new Set(envelopeService.getAll().map((e) => iso(e.creationDate)))).toEqual(
      new Set(['2026-04-01']),
    );
  });
});

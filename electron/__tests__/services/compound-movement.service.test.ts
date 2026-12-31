import { describe, it, expect, beforeAll, beforeEach, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.unmock('better-sqlite3');

const tmpDir = path.join(os.tmpdir(), 'financely-test-compound');
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
const dbPath = path.join(tmpDir, 'electron_database.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

jest.mock('electron', () => ({
  app: { getPath: jest.fn().mockReturnValue(tmpDir) },
}));

import { DatabaseService } from '../../repository/database.service';
import { resetTestDb } from '../helpers/reset-db';
import { defaultAccountId } from '../helpers/default-account';
import { compoundMovementService } from '../../services/compound-movement.service';
import { movementService } from '../../services/movement.service';
import { periodSummaryService } from '../../services/period-summary.service';
import { tagService } from '../../services/tag.service';
import { NewCompoundChild, NewCompoundFields, YearMonth } from '@shared/types';
import { Movement } from '@shared/domain';
import { AppErrorCode } from '@shared/error-codes';
import { refusal, run } from '../helpers/refusal';
import { createAccount } from '../helpers/create';

const one = (envelopeId: number, amount: number) => new Map([[envelopeId, amount]]);

/** Category + three distinct seed envelopes, all on the default account. */
function refs() {
  const db = DatabaseService.getInstance().db;
  const catId = Number(
    (db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number }).id,
  );
  const envs = db.prepare('SELECT id FROM envelopes ORDER BY id LIMIT 3').all() as { id: number }[];
  return { catId, env1: envs[0].id, env2: envs[1].id, env3: envs[2].id };
}

/** Creates a plain, confirmed movement and returns its id. */
function mov(
  name: string,
  date: Date,
  envId: number,
  amount = 1000,
  isPositive = false,
  isAnomalous = false,
): number {
  const { catId } = refs();
  return Number(
    movementService.create(
      defaultAccountId(),
      name,
      null,
      amount,
      isPositive,
      date,
      catId,
      one(envId, amount),
      null,
      isAnomalous,
    ),
  );
}

const APR = new Date(2026, 3, 10);
const MAY = new Date(2026, 4, 10);
const JUN = new Date(2026, 5, 10);

const fields = (over: Partial<NewCompoundFields> = {}): NewCompoundFields => ({
  name: 'Trip',
  isCancelable: false,
  isAnomalous: false,
  notes: null,
  ...over,
});

describe('CompoundMovementService — creation & membership rules', () => {
  beforeAll(() => resetTestDb());
  beforeEach(() => resetTestDb());

  it('creates a compound from existing movements and parents them', () => {
    const { env1 } = refs();
    const a = mov('Fuel', APR, env1);
    const b = mov('Hotel', APR, env1);
    const id = Number(compoundMovementService.create(fields(), [a, b]));

    expect(id).toBeGreaterThan(0);
    expect(movementService.getById(a)?.parentId).toBe(id);
    expect(movementService.getById(b)?.parentId).toBe(id);
    expect(
      compoundMovementService
        .getChildren(id)
        .map((m) => m.id)
        .sort(),
    ).toEqual([a, b].sort());
  });

  it('creates a compound from brand-new children', () => {
    const { catId, env1 } = refs();
    const child = (name: string): NewCompoundChild => ({
      name,
      concept: null,
      quantityCents: 500,
      isPositive: false,
      date: APR,
      categoryId: catId,
      envelopeIdMap: one(env1, 500),
      additionalNotes: null,
    });
    const id = Number(compoundMovementService.create(fields(), [], [child('A'), child('B')]));
    const children = compoundMovementService.getChildren(id);
    expect(children.length).toBe(2);
    expect(children.every((m) => m.parentId === id)).toBe(true);
  });

  it('rejects fewer than two children', () => {
    const { env1 } = refs();
    const a = mov('Solo', APR, env1);
    expect(() => compoundMovementService.create(fields(), [a])).toThrow(
      'COMPOUND_TOO_FEW_CHILDREN CompoundMovement (1)',
    );
  });

  it('rejects a blank name', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    expect(() => compoundMovementService.create(fields({ name: '  ' }), [a, b])).toThrow(
      'FIELD_REQUIRED CompoundMovement.name',
    );
  });

  it('rejects children on different accounts', () => {
    const db = DatabaseService.getInstance().db;
    const { env1, catId } = refs();
    const a = mov('OnDefault', APR, env1);
    const accB = Number(createAccount('Bank B'));
    const envB = Number(
      (
        db.prepare('SELECT id FROM envelopes WHERE account_id = ? LIMIT 1').get(accB) as {
          id: number;
        }
      ).id,
    );
    const b = Number(
      movementService.create(
        accB,
        'OnB',
        null,
        1000,
        false,
        APR,
        catId,
        one(envB, 1000),
        null,
        false,
        null,
        false,
      ),
    );
    expect(() => compoundMovementService.create(fields(), [a, b])).toThrow(
      `REFERENCE_CROSS_ACCOUNT Movement.accountId=${accB}, ` +
        `CompoundMovement.accountId=${defaultAccountId()}: movement ${b}`,
    );
  });

  it('rejects a split movement as a child', () => {
    const { catId, env1, env2 } = refs();
    const split = Number(
      movementService.create(
        defaultAccountId(),
        'Split',
        null,
        1000,
        false,
        APR,
        catId,
        new Map([
          [env1, 600],
          [env2, 400],
        ]),
        null,
      ),
    );
    const b = mov('B', APR, env1);
    expect(() => compoundMovementService.create(fields(), [split, b])).toThrow(
      `COMPOUND_CHILD_SPLIT Movement.id=${split}`,
    );
  });

  it('rejects a tentative movement as a child', () => {
    const { catId, env1 } = refs();
    const tentative = Number(
      movementService.create(
        defaultAccountId(),
        'Tent',
        null,
        1000,
        false,
        APR,
        catId,
        one(env1, 1000),
        null,
        false,
        null,
        true,
      ),
    );
    const b = mov('B', APR, env1);
    expect(() => compoundMovementService.create(fields(), [tentative, b])).toThrow(
      `COMPOUND_CHILD_TENTATIVE Movement.id=${tentative}`,
    );
  });

  it('rejects a movement already in another compound', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const c = mov('C', APR, env1);
    const first = Number(compoundMovementService.create(fields(), [a, b]));
    expect(() => compoundMovementService.create(fields(), [a, c])).toThrow(
      `COMPOUND_CHILD_ALREADY_PARENTED Movement.id=${a}, Movement.parentId=${first}`,
    );
  });

  it('rejects a cancelable compound whose children span envelopes', () => {
    const { env1, env2 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env2);
    expect(() => compoundMovementService.create(fields({ isCancelable: true }), [a, b])).toThrow(
      `COMPOUND_CANCELABLE_MULTI_ENVELOPE CompoundMovement, Envelope.id=${env1}, Envelope.id=${env2}`,
    );
  });

  it('takes the account from the new children when every child is new', () => {
    const db = DatabaseService.getInstance().db;
    const { catId } = refs();
    const accB = Number(createAccount('Bank B'));
    const envB = (
      db.prepare('SELECT id FROM envelopes WHERE account_id = ? LIMIT 1').get(accB) as {
        id: number;
      }
    ).id;
    const child = (name: string): NewCompoundChild => ({
      name,
      concept: null,
      quantityCents: 500,
      isPositive: false,
      date: APR,
      categoryId: catId,
      envelopeIdMap: one(envB, 500),
      additionalNotes: null,
    });
    const id = Number(compoundMovementService.create(fields(), [], [child('A'), child('B')]));
    expect(compoundMovementService.getById(id)?.accountId).toBe(accB);
    expect(compoundMovementService.getChildren(id).every((m) => m.accountId === accB)).toBe(true);
  });

  it('refuses a new child split across envelopes, or with no envelope', () => {
    const { catId, env1, env2 } = refs();
    const child = (envelopeIdMap: Map<number, number>): NewCompoundChild => ({
      name: 'New',
      concept: null,
      quantityCents: 500,
      isPositive: false,
      date: APR,
      categoryId: catId,
      envelopeIdMap,
      additionalNotes: null,
    });
    const split = new Map([
      [env1, 200],
      [env2, 300],
    ]);
    const ok = child(one(env1, 500));
    expect(() => compoundMovementService.create(fields(), [], [child(split), ok])).toThrow(
      'COMPOUND_CHILD_SPLIT Movement: a new child',
    );
    expect(() => compoundMovementService.create(fields(), [], [child(new Map()), ok])).toThrow(
      'FIELD_REQUIRED Movement.envelopeIdMap',
    );
    expect(() =>
      compoundMovementService.create(fields(), [], [child(one(999999, 500)), ok]),
    ).toThrow('REFERENCE_INVALID Movement.envelopeIdMap=999999, Envelope');
  });

  it('refuses a missing existing child', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    expect(() => compoundMovementService.create(fields(), [a, 999999])).toThrow(
      'NOT_FOUND Movement.id=999999',
    );
  });
});

describe('CompoundMovementService — owner month', () => {
  beforeEach(() => resetTestDb());

  it('defaults the owner month to the earliest child month', () => {
    const { env1 } = refs();
    const a = mov('May', MAY, env1);
    const b = mov('Apr', APR, env1);
    const id = Number(compoundMovementService.create(fields(), [a, b]));
    const c = compoundMovementService.getById(id)!;
    expect(c.ownerMonth).toEqual({ year: 2026, month: 3 }); // April
  });

  it('accepts an explicit owner month within the children months', () => {
    const { env1 } = refs();
    const a = mov('Apr', APR, env1);
    const b = mov('May', MAY, env1);
    const id = Number(
      compoundMovementService.create(fields({ ownerMonth: { year: 2026, month: 4 } }), [a, b]),
    );
    expect(compoundMovementService.getById(id)?.ownerMonth).toEqual({ year: 2026, month: 4 });
  });

  it('accepts an owner month no child falls in (not a rule)', () => {
    const { env1 } = refs();
    const a = mov('Apr', APR, env1);
    const b = mov('May', MAY, env1);
    const id = Number(
      compoundMovementService.create(fields({ ownerMonth: { year: 2026, month: 7 } }), [a, b]),
    );
    expect(compoundMovementService.getById(id)?.ownerMonth).toEqual({ year: 2026, month: 7 });
  });

  it('refuses an owner month before 1970, out of range or half set', () => {
    const { env1 } = refs();
    const a = mov('Apr', APR, env1);
    const b = mov('May', MAY, env1);
    const create = (ownerMonth: unknown) => () =>
      compoundMovementService.create(fields({ ownerMonth: ownerMonth as YearMonth }), [a, b]);
    const reason = '(a year from 1970 and a month from 0 to 11)';
    expect(create({ year: 1969, month: 3 })).toThrow(
      `FIELD_INVALID CompoundMovement.ownerMonth="{\\"year\\":1969,\\"month\\":3}" ${reason}`,
    );
    expect(create({ year: 2026, month: 12 })).toThrow(
      `FIELD_INVALID CompoundMovement.ownerMonth="{\\"year\\":2026,\\"month\\":12}" ${reason}`,
    );
    expect(create({ year: 2026 })).toThrow(
      `FIELD_INVALID CompoundMovement.ownerMonth="{\\"year\\":2026}" ${reason}`,
    );
    const id = Number(compoundMovementService.create(fields(), [a, b]));
    const c = compoundMovementService.getById(id)!;
    expect(() =>
      compoundMovementService.update({ ...c, ownerMonth: { year: 2026, month: -1 } }),
    ).toThrow('FIELD_INVALID CompoundMovement.ownerMonth=');
  });

  it('accepts a null owner month', () => {
    const { env1 } = refs();
    const a = mov('Apr', APR, env1);
    const b = mov('May', MAY, env1);
    const id = Number(compoundMovementService.create(fields({ ownerMonth: null }), [a, b]));
    expect(compoundMovementService.getById(id)!.ownerMonth).toBeNull();
  });

  it('accepts a yearly one, which changes to a month or to none and back', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', MAY, env1);
    const c = mov('C', JUN, env1);
    const id = Number(compoundMovementService.create(fields({ ownerMonth: 'yearly' }), [a, b, c]));
    const owner = () => compoundMovementService.getById(id)!.ownerMonth;
    expect(owner()).toBe('yearly');
    // It has no month to be left without movements.
    compoundMovementService.removeMember(id, a);
    expect(owner()).toBe('yearly');
    for (const next of [{ year: 2026, month: 5 }, 'yearly', null, 'yearly'] as const) {
      compoundMovementService.update({ ...compoundMovementService.getById(id)!, ownerMonth: next });
      expect(owner()).toEqual(next);
    }
  });

  it('refuses any other text', () => {
    const { env1 } = refs();
    const children = [mov('A', APR, env1), mov('B', MAY, env1)];
    expect(() =>
      compoundMovementService.create(fields({ ownerMonth: 'monthly' as 'yearly' }), children),
    ).toThrow('FIELD_INVALID CompoundMovement.ownerMonth=');
  });
});

describe('CompoundMovementService — anomaly inheritance (D2)', () => {
  beforeEach(() => resetTestDb());

  it('forces existing children anomalous when the compound is anomalous', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    compoundMovementService.create(fields({ isAnomalous: true }), [a, b]);
    expect(movementService.getById(a)?.isAnomalous).toBe(true);
    expect(movementService.getById(b)?.isAnomalous).toBe(true);
  });

  it('forbids a child from opting out while the parent is anomalous', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const id = Number(compoundMovementService.create(fields({ isAnomalous: true }), [a, b]));
    expect(() =>
      movementService.update(Movement.from({ ...movementService.getById(a)!, isAnomalous: false })),
    ).toThrow(`COMPOUND_ANOMALY_CHILD_CONFLICT CompoundMovement.id=${id}, Movement.id=${a}`);
  });

  it('marks the children before the compound when an update makes it anomalous', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const id = Number(compoundMovementService.create(fields(), [a, b]));
    compoundMovementService.update({ ...compoundMovementService.getById(id)!, isAnomalous: true });
    expect(compoundMovementService.getById(id)?.isAnomalous).toBe(true);
    expect(movementService.getById(a)?.isAnomalous).toBe(true);
    expect(movementService.getById(b)?.isAnomalous).toBe(true);
  });

  it('inherits anomalous onto a newly added member', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const c = mov('C', APR, env1);
    const id = Number(compoundMovementService.create(fields({ isAnomalous: true }), [a, b]));
    compoundMovementService.addMember(id, c);
    expect(movementService.getById(c)?.isAnomalous).toBe(true);
  });
});

describe('CompoundMovementService — add / remove / dissolve', () => {
  beforeEach(() => resetTestDb());

  it('addMember links an eligible movement', () => {
    const { env1 } = refs();
    const id = Number(
      compoundMovementService.create(fields(), [mov('A', APR, env1), mov('B', APR, env1)]),
    );
    const c = mov('C', APR, env1);
    compoundMovementService.addMember(id, c);
    expect(movementService.getById(c)?.parentId).toBe(id);
  });

  it('addMember rejects an envelope mismatch on a cancelable compound', () => {
    const { env1, env2 } = refs();
    const id = Number(
      compoundMovementService.create(fields({ isCancelable: true }), [
        mov('A', APR, env1),
        mov('B', APR, env1),
      ]),
    );
    const other = mov('Other', APR, env2);
    expect(() => compoundMovementService.addMember(id, other)).toThrow(
      `COMPOUND_CANCELABLE_MULTI_ENVELOPE CompoundMovement.id=${id}, Envelope.id=${env1}, Envelope.id=${env2}`,
    );
  });

  it('removeMember refuses a movement that is not a member', () => {
    const { env1 } = refs();
    const id = Number(
      compoundMovementService.create(fields(), [mov('A', APR, env1), mov('B', APR, env1)]),
    );
    const outside = mov('Outside', APR, env1);
    expect(() => compoundMovementService.removeMember(id, outside)).toThrow(
      `COMPOUND_CHILD_NOT_MEMBER Movement.id=${outside}, CompoundMovement.id=${id}`,
    );
  });

  it('removeMember un-parents a member while ≥2 remain', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const c = mov('C', APR, env1);
    const id = Number(compoundMovementService.create(fields(), [a, b, c]));
    compoundMovementService.removeMember(id, c);
    expect(movementService.getById(c)?.parentId).toBeNull();
    expect(compoundMovementService.getById(id)).toBeDefined();
  });

  it('dissolves the compound when membership drops below two', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const id = Number(compoundMovementService.create(fields(), [a, b]));
    compoundMovementService.removeMember(id, a);
    expect(compoundMovementService.getById(id)).toBeUndefined();
    expect(movementService.getById(b)?.parentId).toBeNull(); // survivor un-parented
  });

  it('re-anchors the owner month when its only child is removed', () => {
    const { env1 } = refs();
    const apr = mov('Apr', APR, env1);
    const may = mov('May', MAY, env1);
    const jun = mov('Jun', JUN, env1);
    const id = Number(compoundMovementService.create(fields(), [apr, may, jun])); // owner defaults to April
    compoundMovementService.removeMember(id, apr);
    expect(compoundMovementService.getById(id)?.ownerMonth).toEqual({ year: 2026, month: 4 }); // May, earliest remaining
  });

  it('auto-dissolves when a child is deleted directly through the movement service', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const id = Number(compoundMovementService.create(fields(), [a, b]));
    movementService.delete(a);
    expect(compoundMovementService.getById(id)).toBeUndefined();
    expect(movementService.getById(b)?.parentId).toBeNull();
  });
});

describe('CompoundMovementService — update & delete', () => {
  beforeEach(() => resetTestDb());

  it('updates name and notes', () => {
    const { env1 } = refs();
    const id = Number(
      compoundMovementService.create(fields(), [mov('A', APR, env1), mov('B', APR, env1)]),
    );
    const c = compoundMovementService.getById(id)!;
    compoundMovementService.update({ ...c, name: 'Asturias', notes: 'road trip' });
    const after = compoundMovementService.getById(id)!;
    expect(after.name).toBe('Asturias');
    expect(after.notes).toBe('road trip');
  });

  it('rejects flipping to cancelable when children span envelopes', () => {
    const { env1, env2 } = refs();
    const id = Number(
      compoundMovementService.create(fields(), [mov('A', APR, env1), mov('B', APR, env2)]),
    );
    const c = compoundMovementService.getById(id)!;
    expect(() => compoundMovementService.update({ ...c, isCancelable: true })).toThrow(
      `COMPOUND_CANCELABLE_MULTI_ENVELOPE CompoundMovement.id=${id}, Envelope.id=${env1}, Envelope.id=${env2}`,
    );
  });

  it('refuses a change of account, a blank name and a missing compound', () => {
    const { env1 } = refs();
    const id = Number(
      compoundMovementService.create(fields(), [mov('A', APR, env1), mov('B', APR, env1)]),
    );
    const c = compoundMovementService.getById(id)!;
    const other = Number(createAccount('Bank B'));
    expect(() => compoundMovementService.update({ ...c, accountId: other })).toThrow(
      `FIELD_FINAL CompoundMovement.accountId=${other}`,
    );
    expect(() => compoundMovementService.update({ ...c, name: ' ' })).toThrow(
      'FIELD_REQUIRED CompoundMovement.name',
    );
    expect(() => compoundMovementService.update({ ...c, id: 999999 })).toThrow(
      'NOT_FOUND CompoundMovement.id=999999',
    );
    expect(() => compoundMovementService.delete(999999, false)).toThrow(
      'NOT_FOUND CompoundMovement.id=999999',
    );
    expect(() => compoundMovementService.addMember(999999, mov('C', APR, env1))).toThrow(
      'NOT_FOUND CompoundMovement.id=999999',
    );
  });

  it('delete with deleteChildren removes the member movements', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const id = Number(compoundMovementService.create(fields(), [a, b]));
    compoundMovementService.delete(id, true);
    expect(compoundMovementService.getById(id)).toBeUndefined();
    expect(movementService.getById(a)).toBeUndefined();
    expect(movementService.getById(b)).toBeUndefined();
  });

  it('delete without deleteChildren keeps orphans and their anomalous flag (D16d)', () => {
    const { env1 } = refs();
    const a = mov('A', APR, env1);
    const b = mov('B', APR, env1);
    const id = Number(compoundMovementService.create(fields({ isAnomalous: true }), [a, b]));
    compoundMovementService.delete(id, false);
    expect(compoundMovementService.getById(id)).toBeUndefined();
    const survivorA = movementService.getById(a)!;
    expect(survivorA.parentId).toBeNull();
    expect(survivorA.isAnomalous).toBe(true); // no auto-revert
  });
});

describe('CompoundMovementService — several members at once, and saveEdit', () => {
  beforeEach(() => resetTestDb());

  const child = (name: string, over: Partial<NewCompoundChild> = {}): NewCompoundChild => {
    const { catId, env1 } = refs();
    return {
      name,
      concept: null,
      quantityCents: 500,
      isPositive: false,
      date: APR,
      categoryId: catId,
      envelopeIdMap: one(env1, 500),
      additionalNotes: null,
      ...over,
    };
  };
  const group = (ids: number[], over: Partial<NewCompoundFields> = {}): number =>
    Number(compoundMovementService.create(fields(over), ids));
  const members = (id: number): number[] =>
    compoundMovementService
      .getChildren(id)
      .map((m) => m.id)
      .sort((a, b) => a - b);
  const stored = (id: number) => compoundMovementService.getById(id)!;
  const none = { addIds: [], newChildren: [], removeIds: [] };
  /** As the IPC wrapper does: one transaction per request (DEC-19). */
  const request = (fn: () => unknown) => () => DatabaseService.getInstance().transaction(fn);

  it('creates a new member with its tags, and leaves those of one that joins', () => {
    const { env1 } = refs();
    const [t1, t2] = [1, 2].map((n) => Number(tagService.create('user', `Tag ${n}`, '#000000')));
    const old = mov('Old', APR, env1);
    tagService.addToMovement(t2, old);
    const id = Number(
      compoundMovementService.create(
        fields({ isAnomalous: true }),
        [old],
        [child('New', { tagIds: [t1, t2] })],
      ),
    );
    const created = members(id).find((m) => m !== old)!;
    const tagIds = (m: number) =>
      tagService
        .getForMovement(m)
        .map((t) => t.id)
        .sort((a, b) => a - b);
    expect(tagIds(created)).toEqual([t1, t2]);
    expect(tagIds(old)).toEqual([t2]);
  });

  it('refuses a new member with a tag that does not exist, and creates nothing', () => {
    const { env1 } = refs();
    const id = group([mov('A', APR, env1), mov('B', APR, env1)]);
    const before = movementService.getAll().length;
    expect(
      request(() =>
        compoundMovementService.createMembers(id, [child('Fine'), child('Bad', { tagIds: [999] })]),
      ),
    ).toThrow('REFERENCE_INVALID');
    expect(movementService.getAll().length).toBe(before);
  });

  it('adds several, or none when one of them cannot join', () => {
    const { env1 } = refs();
    const [a, b, c, d, e, f] = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => mov(n, APR, env1));
    const id = group([a, b]);
    compoundMovementService.addMembers(id, [c, d]);
    expect(members(id)).toEqual([a, b, c, d]);
    group([e, f]);
    const free = mov('G', APR, env1);
    expect(() => compoundMovementService.addMembers(id, [free, e])).toThrow(
      'COMPOUND_CHILD_ALREADY_PARENTED',
    );
    expect(members(id)).toEqual([a, b, c, d]);
  });

  it('refuses several for a cancelable compound when they differ among themselves', () => {
    const { env1, env2 } = refs();
    const id = group([mov('A', APR, env1), mov('B', APR, env1)], { isCancelable: true });
    const [c, d] = [mov('C', APR, env1), mov('D', APR, env2)];
    expect(() => compoundMovementService.addMembers(id, [c, d])).toThrow(
      'COMPOUND_CANCELABLE_MULTI_ENVELOPE',
    );
    expect(movementService.getById(c)?.parentId).toBeNull();
  });

  it('creates several and gives their ids in order', () => {
    const { env1 } = refs();
    const id = group([mov('A', APR, env1), mov('B', APR, env1)]);
    const ids = compoundMovementService.createMembers(id, [child('X'), child('Y')]).map(Number);
    expect(ids.map((m) => movementService.getById(m)?.name)).toEqual(['X', 'Y']);
    expect(members(id)).toHaveLength(4);
  });

  it('removes several, dissolves below two, and refuses one that is not a member', () => {
    const { env1 } = refs();
    const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((n) => mov(n, APR, env1));
    const id = group([a, b, c]);
    expect(() => compoundMovementService.removeMembers(id, [a, d])).toThrow(
      'COMPOUND_CHILD_NOT_MEMBER',
    );
    expect(members(id)).toEqual([a, b, c]);
    compoundMovementService.removeMembers(id, [a, b]);
    expect(compoundMovementService.getById(id)).toBeUndefined();
    expect(movementService.getById(c)?.parentId).toBeNull();
  });

  it('refreshes the owner month when the compound dissolves, even with no member in it', () => {
    const { env1 } = refs();
    mov('June', JUN, env1, 700);
    const [a, b] = [mov('A', APR, env1), mov('B', MAY, env1)];
    const id = group([a, b], { ownerMonth: { year: 2026, month: 5 } });
    const june = () =>
      periodSummaryService
        .getAll()
        .find((s) => s.envelopeId === null && s.year === 2026 && s.month === 5)!;
    expect(june().summaryCompoundAdjusted?.totalExpenseCents).toBe(2700);
    compoundMovementService.removeMember(id, a);
    expect(june().summaryCompoundAdjusted).toBeNull();
  });

  it('saveEdit saves the attributes and the members together', () => {
    const { env1 } = refs();
    const [a, b, c] = ['A', 'B', 'C'].map((n) => mov(n, APR, env1));
    const id = group([a, b]);
    compoundMovementService.saveEdit(
      { ...stored(id), name: 'Renamed', notes: 'n', ownerMonth: null },
      { addIds: [c], newChildren: [child('New')], removeIds: [a] },
    );
    expect(stored(id)).toMatchObject({ name: 'Renamed', notes: 'n', ownerMonth: null });
    expect(members(id)).toHaveLength(3);
    expect(members(id)).toEqual(expect.arrayContaining([b, c]));
    expect(movementService.getById(a)?.parentId).toBeNull();
  });

  it('saveEdit can replace every member without dissolving it, also with another envelope', () => {
    const { env1, env2 } = refs();
    const id = group([mov('A', APR, env1), mov('B', APR, env1)], { isCancelable: true });
    const next = [mov('C', MAY, env2), mov('D', MAY, env2)];
    compoundMovementService.saveEdit(
      { ...stored(id), ownerMonth: { year: 2026, month: 4 } },
      { ...none, addIds: next, removeIds: members(id) },
    );
    expect(members(id)).toEqual(next);
    expect(stored(id).ownerMonth).toEqual({ year: 2026, month: 4 });
  });

  it('saveEdit makes it cancelable while the one in another envelope leaves', () => {
    const { env1, env2 } = refs();
    const [a, b, odd] = [mov('A', APR, env1), mov('B', APR, env1), mov('Odd', APR, env2)];
    const id = group([a, b, odd]);
    compoundMovementService.saveEdit(
      { ...stored(id), isCancelable: true },
      { ...none, removeIds: [odd] },
    );
    expect(stored(id).isCancelable).toBe(true);
    expect(members(id)).toEqual([a, b]);
  });

  it('saveEdit marks as anomalous neither what leaves nor what joins one that no longer is', () => {
    const { env1 } = refs();
    const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((n) => mov(n, APR, env1));
    const id = group([a, b, c]);
    compoundMovementService.saveEdit(
      { ...stored(id), isAnomalous: true },
      { ...none, removeIds: [c] },
    );
    expect(movementService.getById(b)?.isAnomalous).toBe(true);
    expect(movementService.getById(c)?.isAnomalous).toBe(false);
    compoundMovementService.saveEdit(
      { ...stored(id), isAnomalous: false },
      { ...none, addIds: [d] },
    );
    expect(movementService.getById(d)?.isAnomalous).toBe(false);
  });

  it('saveEdit writes nothing when the last step is refused', () => {
    const { env1 } = refs();
    const [a, b, c] = ['A', 'B', 'C'].map((n) => mov(n, APR, env1));
    const id = group([a, b]);
    const before = movementService.getAll().length;
    expect(
      request(() =>
        compoundMovementService.saveEdit(
          { ...stored(id), name: 'Renamed' },
          { addIds: [c], newChildren: [child('Fine'), child('')], removeIds: [a] },
        ),
      ),
    ).toThrow('FIELD_REQUIRED Movement.name');
    expect(stored(id).name).toBe('Trip');
    expect(members(id)).toEqual([a, b]);
    expect(movementService.getAll().length).toBe(before);
  });

  it('saveEdit refuses fewer than two members at the end, and keeps the compound', () => {
    const { env1 } = refs();
    const [a, b] = ['A', 'B'].map((n) => mov(n, APR, env1));
    const id = group([a, b]);
    expect(
      request(() => compoundMovementService.saveEdit(stored(id), { ...none, removeIds: [a] })),
    ).toThrow('COMPOUND_TOO_FEW_CHILDREN');
    expect(members(id)).toEqual([a, b]);
  });
});

describe('CompoundMovement — the database (raw writes)', () => {
  beforeEach(() => resetTestDb());

  const compound = (accountId: number, cancelable = 0, anomalous = 0) =>
    Number(
      run(
        `INSERT INTO compound_movements (account_id, name, is_cancelable, is_anomalous)
         VALUES (?, 'Raw', ?, ?)`,
        accountId,
        cancelable,
        anomalous,
      ).lastInsertRowid,
    );
  /** A confirmed movement with one allocation per envelope (100 each), unparented. */
  const movement = (envelopes: number[], anomalous = 0) => {
    const id = Number(
      run(
        `INSERT INTO movements (account_id, name, quantity_cents, isPositive, date, category_id, is_anomalous)
         VALUES (?, 'Raw', ?, 0, '2026-04-10', ?, ?)`,
        defaultAccountId(),
        100 * envelopes.length,
        refs().catId,
        anomalous,
      ).lastInsertRowid,
    );
    for (const e of envelopes) run('INSERT INTO movement_envelopes VALUES (?, ?, 100)', id, e);
    return id;
  };
  const setParent = (id: number, parentId: number | null) =>
    run('UPDATE movements SET parent_id = ? WHERE id = ?', parentId, id);
  const coded = (code: AppErrorCode, entity: string, field: string) => ({
    code,
    details: [{ entity, field }],
  });

  it('refuses a bad field through named CHECKs', () => {
    const id = compound(defaultAccountId());
    const bad: [string, AppErrorCode, string][] = [
      [`name = '  '`, AppErrorCode.FIELD_REQUIRED, 'name'],
      ['is_cancelable = 2', AppErrorCode.FIELD_INVALID, 'isCancelable'],
      ['is_anomalous = 2', AppErrorCode.FIELD_INVALID, 'isAnomalous'],
      ['owner_year = 1969, owner_month = 0', AppErrorCode.FIELD_INVALID, 'ownerMonth'],
      ['owner_year = 2026, owner_month = 12', AppErrorCode.FIELD_INVALID, 'ownerMonth'],
      ['owner_year = 2026, owner_month = NULL', AppErrorCode.FIELD_INVALID, 'ownerMonth'],
      ['is_yearly = 2', AppErrorCode.FIELD_INVALID, 'ownerMonth'],
      [
        'is_yearly = 1, owner_year = 2026, owner_month = 3',
        AppErrorCode.FIELD_INVALID,
        'ownerMonth',
      ],
    ];
    for (const [set, code, field] of bad) {
      expect(refusal(() => run(`UPDATE compound_movements SET ${set} WHERE id = ?`, id))).toEqual(
        coded(code, 'CompoundMovement', field),
      );
    }
  });

  it('refuses a change of account', () => {
    const id = compound(defaultAccountId());
    const other = Number(createAccount('Bank B'));
    expect(
      refusal(() => run('UPDATE compound_movements SET account_id = ? WHERE id = ?', other, id)),
    ).toEqual(coded(AppErrorCode.FIELD_FINAL, 'CompoundMovement', 'accountId'));
  });

  it('refuses a periodic instance or a tentative movement as a child', () => {
    const parent = compound(defaultAccountId());
    const template = Number(
      run(
        `INSERT INTO periodic_movements
           (account_id, name, quantity_cents, isPositive, day_of_month, category_id, start_year, start_month)
         VALUES (?, 'Rent', 100, 0, 1, ?, 2026, 0)`,
        defaultAccountId(),
        refs().catId,
      ).lastInsertRowid,
    );
    expect(
      refusal(() =>
        run(
          `INSERT INTO movements (account_id, name, quantity_cents, isPositive, date, category_id, template_id, parent_id)
           VALUES (?, 'Instance', 100, 0, '2026-04-01', ?, ?, ?)`,
          defaultAccountId(),
          refs().catId,
          template,
          parent,
        ),
      ),
    ).toEqual(coded(AppErrorCode.COMPOUND_CHILD_PERIODIC, 'Movement', 'parentId'));

    const pending = Number(
      run(
        `INSERT INTO movements (account_id, name, quantity_cents, isPositive, date, category_id, is_tentative)
         VALUES (?, 'Pending', 100, 0, '2099-01-01', ?, 1)`,
        defaultAccountId(),
        refs().catId,
      ).lastInsertRowid,
    );
    expect(refusal(() => setParent(pending, parent))).toEqual(
      coded(AppErrorCode.COMPOUND_CHILD_TENTATIVE, 'Movement', 'parentId'),
    );
  });

  it("refuses moving a child straight to another compound, or to another account's", () => {
    const { env1 } = refs();
    const first = compound(defaultAccountId());
    const second = compound(defaultAccountId());
    const child = movement([env1]);
    setParent(child, first);
    expect(refusal(() => setParent(child, second))).toEqual(
      coded(AppErrorCode.COMPOUND_CHILD_ALREADY_PARENTED, 'Movement', 'parentId'),
    );
    setParent(child, null);

    const foreign = compound(Number(createAccount('Bank B')));
    expect(refusal(() => setParent(child, foreign))).toEqual(
      coded(AppErrorCode.REFERENCE_CROSS_ACCOUNT, 'Movement', 'parentId'),
    );
  });

  it('refuses a split child: joining with two allocations, or a second one added', () => {
    const { env1, env2 } = refs();
    const parent = compound(defaultAccountId());
    const split = movement([env1, env2]);
    expect(refusal(() => setParent(split, parent))).toEqual(
      coded(AppErrorCode.COMPOUND_CHILD_SPLIT, 'Movement', 'parentId'),
    );
    const child = movement([env1]);
    setParent(child, parent);
    expect(
      refusal(() => run('INSERT INTO movement_envelopes VALUES (?, ?, 50)', child, env2)),
    ).toEqual(coded(AppErrorCode.COMPOUND_CHILD_SPLIT, 'Movement', 'envelopeIdMap'));
  });

  it('refuses a cancelable compound spanning envelopes, from either side', () => {
    const { env1, env2 } = refs();
    const parent = compound(defaultAccountId(), 1);
    const a = movement([env1]);
    const b = movement([env1]);
    setParent(a, parent);
    setParent(b, parent);
    const other = movement([env2]);
    expect(refusal(() => setParent(other, parent))).toEqual(
      coded(AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE, 'Movement', 'parentId'),
    );
    // Rewriting a child's allocation (as an update does) into another envelope.
    expect(
      refusal(() => {
        run('DELETE FROM movement_envelopes WHERE movement_id = ?', b);
        run('INSERT INTO movement_envelopes VALUES (?, ?, 100)', b, env2);
      }),
    ).toEqual(coded(AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE, 'Movement', 'envelopeIdMap'));

    const plain = compound(defaultAccountId());
    setParent(movement([env1]), plain);
    setParent(movement([env2]), plain);
    expect(
      refusal(() => run('UPDATE compound_movements SET is_cancelable = 1 WHERE id = ?', plain)),
    ).toEqual(
      coded(AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE, 'CompoundMovement', 'isCancelable'),
    );
  });

  it("repoints a cancelable compound's children only under the merge flag", () => {
    const { env1 } = refs();
    const db = DatabaseService.getInstance().db;
    const envelope = Number(
      run(
        `INSERT INTO envelopes (name, account_id, creation_date) VALUES ('Doomed', ?, '2000-01-01')`,
        defaultAccountId(),
      ).lastInsertRowid,
    );
    const parent = compound(defaultAccountId(), 1);
    setParent(movement([envelope]), parent);
    setParent(movement([envelope]), parent);
    // One row at a time, the children differ halfway through: refused outside a merge.
    expect(
      refusal(() =>
        run('UPDATE movement_envelopes SET envelope_id = ? WHERE envelope_id = ?', env1, envelope),
      ).code,
    ).toBe(AppErrorCode.COMPOUND_CANCELABLE_MULTI_ENVELOPE);
    DatabaseService.getInstance().transaction(() => {
      run(`INSERT INTO write_flags (name) VALUES ('merge')`);
      run('UPDATE movement_envelopes SET envelope_id = ? WHERE envelope_id = ?', env1, envelope);
      run(`DELETE FROM write_flags WHERE name = 'merge'`);
    });
    const envelopes = db
      .prepare(
        `SELECT DISTINCT envelope_id AS id FROM movement_envelopes a
         JOIN movements m ON m.id = a.movement_id WHERE m.parent_id = ?`,
      )
      .all(parent);
    expect(envelopes).toEqual([{ id: env1 }]);
  });

  it('refuses a child that is not anomalous under an anomalous compound', () => {
    const { env1 } = refs();
    const anomalous = compound(defaultAccountId(), 0, 1);
    const plainChild = movement([env1]);
    expect(refusal(() => setParent(plainChild, anomalous))).toEqual(
      coded(AppErrorCode.COMPOUND_ANOMALY_CHILD_CONFLICT, 'Movement', 'isAnomalous'),
    );
    const child = movement([env1], 1);
    setParent(child, anomalous);
    expect(refusal(() => run('UPDATE movements SET is_anomalous = 0 WHERE id = ?', child))).toEqual(
      coded(AppErrorCode.COMPOUND_ANOMALY_CHILD_CONFLICT, 'Movement', 'isAnomalous'),
    );
    expect(
      refusal(() =>
        run(
          `INSERT INTO movements (account_id, name, quantity_cents, isPositive, date, category_id, parent_id)
           VALUES (?, 'Raw', 100, 0, '2026-04-10', ?, ?)`,
          defaultAccountId(),
          refs().catId,
          anomalous,
        ),
      ),
    ).toEqual(coded(AppErrorCode.COMPOUND_ANOMALY_CHILD_CONFLICT, 'Movement', 'isAnomalous'));

    const plain = compound(defaultAccountId());
    setParent(movement([env1]), plain);
    expect(
      refusal(() => run('UPDATE compound_movements SET is_anomalous = 1 WHERE id = ?', plain)),
    ).toEqual(
      coded(AppErrorCode.COMPOUND_ANOMALY_CHILD_CONFLICT, 'CompoundMovement', 'isAnomalous'),
    );
  });
});

describe('Movements of a group (MovementFilter.parentIds)', () => {
  it("lists only its members, and any of several's", () => {
    const { env1 } = refs();
    const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((name) => mov(name, APR, env1));
    mov('In no group', APR, env1);
    const first = Number(compoundMovementService.create(fields(), [a, b], []));
    const second = Number(compoundMovementService.create(fields(), [c, d], []));
    const listed = (parentIds: number[]) => movementService.getAll({ parentIds }).map((m) => m.id);
    expect(listed([first])).toEqual([a, b]);
    expect(listed([first, second])).toEqual([a, b, c, d]);
    expect(listed([])).toEqual([]);
  });
});

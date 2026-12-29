import { Account, Envelope } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import type { NewCompoundFields, OwnerMonth, YearMonth } from '@shared/types';
import { yearMonthOf } from '@shared/year-month';
import { accountService } from './account.service';
import { categoryService } from './category.service';
import { compoundMovementService } from './compound-movement.service';
import { envelopeService } from './envelope.service';
import { movementService } from './movement.service';
import { periodSummaryService } from './period-summary.service';
import { periodicMovementService } from './periodic-movement.service';
import { tagService } from './tag.service';
import { transferService } from './transfer.service';

/**
 * TESTING / DEV ONLY. The example data: every kind of movement, mark and figure, so the pages can be
 * tried without creating anything by hand.
 *
 * - Relative to today: the last 14 months, one of them empty (`EMPTY`). The same rows every time.
 * - Written through the services, so every rule is checked and overflows happen as in real use. This
 *   file sits above all of them: none may import it.
 * - Nothing confirmed is in the future: what this month hasn't reached yet is dated today, so every
 *   kind shows even on the 1st.
 * - Only for an empty database: refused (`DUPLICATE`) over existing data, this one included, so it
 *   never mixes with the user's or changes their default envelope. Run it in a transaction, as the
 *   IPC wrapper does, so a later refusal leaves nothing behind either.
 */

/** Months relative to this one: 0 is this month, -1 the last. */
const FIRST = -13;
const EMPTY = -11;
/** The periodic movements' first month. Before it, the same movements were created by hand. */
const PERIODIC_START = -10;
const JOINT_START = -6;

/** One entry per movement the page may show; what's left out takes the default. */
interface MovementOptions {
  concept?: string;
  notes?: string;
  tags?: number[];
  anomalous?: boolean;
}

/** Something to write on a day of a month. They're run in date order, as they'd really happen. */
interface Entry {
  day: number;
  write: (date: Date) => void;
}

export function seedExampleData(): void {
  assertNoData();
  const today = startOfDay(new Date());
  const monthAt = (offset: number): YearMonth =>
    yearMonthOf(new Date(today.getFullYear(), today.getMonth() + offset, 1));
  /** A day of a month, no later than the month's last day nor than today. */
  const dateAt = (offset: number, day: number): Date => {
    const { year, month } = monthAt(offset);
    const date = new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate()));
    return date > today ? today : date;
  };

  const category = categories();
  const tag = tags();
  const start = dateAt(FIRST, 1);
  const account = defaultAccountFrom(start);
  const envelope = envelopes(account, start);
  const joint = accountService.create(
    'Joint account',
    dateAt(JOINT_START, 1),
    180_000,
    [
      { name: 'Shared expenses', startingBalance: 60_000 },
      { name: 'Shared savings', startingBalance: 120_000 },
    ],
    'Shared with Alex, for the house',
  );
  const [sharedExpenses, sharedSavings] = ['Shared expenses', 'Shared savings'].map(
    (name) => envelopeService.getAll().find((e) => e.accountId === joint && e.name === name)!.id,
  );

  /** A confirmed movement; negative cents are an expense. Several envelopes make it split. */
  const add = (
    date: Date,
    name: string,
    cents: number,
    categoryId: number,
    where: number | Map<number, number>,
    { concept, notes, tags = [], anomalous = false }: MovementOptions = {},
    accountId = account,
  ): number => {
    const amount = Math.abs(cents);
    const id = Number(
      movementService.create(
        accountId,
        name,
        concept ?? null,
        amount,
        cents > 0,
        date,
        categoryId,
        where instanceof Map ? where : new Map([[where, amount]]),
        notes ?? null,
        anomalous,
      ),
    );
    for (const tagId of tags) tagService.addToMovement(tagId, id);
    return id;
  };

  // ── Periodic movements ─────────────────────────────────────────────────────
  // Created as today's, then moved back: their past instances are written month by month below.
  // `last`: the last month already covered, by an instance or by skipping it.
  const periodic = (
    name: string,
    cents: number,
    dayOfMonth: number,
    categoryId: number,
    where: number | Map<number, number>,
    last: number,
    {
      concept,
      notes,
      tags = [],
      active = true,
      startOffset = PERIODIC_START,
      accountId = account,
    }: MovementOptions & { active?: boolean; startOffset?: number; accountId?: number } = {},
  ): number => {
    const amount = Math.abs(cents);
    const id = Number(
      periodicMovementService.create({
        accountId,
        name,
        concept: concept ?? null,
        quantityCents: amount,
        isPositive: cents > 0,
        dayOfMonth,
        categoryId,
        envelopeIdMap: where instanceof Map ? where : new Map([[where, amount]]),
        additionalNotes: notes ?? null,
      }),
    );
    const created = periodicMovementService.getById(id)!;
    periodicMovementService.update(
      { ...created, active, startMonth: monthAt(startOffset), lastCreatedMonth: monthAt(last) },
      tags,
    );
    return id;
  };

  const SALARY = 230_000;
  const salarySplit = new Map([
    [envelope.bills, 100_000],
    [envelope.groceries, 32_000],
    [envelope.leisure, 12_000],
    [envelope.emergency, 30_000],
    [envelope.savings, 25_000],
    [envelope.unassigned, 31_000],
  ]);
  const RENT = -75_000;

  const salary = periodic('Salary', SALARY, 28, category.salary, salarySplit, -1, {
    concept: 'NOMINA',
    tags: [tag.recurring],
  });
  const rent = periodic('Rent', RENT, 1, category.housing, envelope.bills, 0, {
    concept: 'TRANSF ALQUILER',
    tags: [tag.recurring, tag.essential],
  });
  // Due on the 1st and not generated yet: tentative this month, whatever the day.
  const internet = periodic('Internet', -3_500, 1, category.bills, envelope.bills, -1, {
    concept: 'RECIBO FIBRA',
    tags: [tag.recurring],
  });
  const parking = periodic(
    'Parking space rent',
    6_000,
    1,
    category.housing,
    envelope.unassigned,
    -1,
    {
      notes: 'The neighbour pays it in cash some months',
      tags: [tag.recurring, tag.cash],
    },
  );
  const streaming = periodic('Video streaming', -1_299, 12, category.leisure, envelope.leisure, 0, {
    concept: 'STREAMING SUBSCR',
    tags: [tag.recurring, tag.avoidable],
  });
  const phone = periodic('Phone bill', -1_990, 31, category.bills, envelope.bills, -1, {
    concept: 'RECIBO MOVIL',
    tags: [tag.recurring],
  });
  // Skipped this month: it has last month's instance and none in this one.
  const music = periodic('Music lessons', -4_000, 10, category.leisure, envelope.leisure, 0, {
    notes: 'No lessons in the holidays',
    tags: [tag.recurring],
  });
  const GYM_LAST = -5;
  const gym = periodic('Gym', -3_490, 3, category.health, envelope.unassigned, GYM_LAST, {
    tags: [tag.recurring],
    active: false,
  });
  const contribution = periodic(
    'Contribution to the shared expenses',
    20_000,
    5,
    category.uncategorized,
    sharedExpenses,
    0,
    { startOffset: JOINT_START, accountId: joint },
  );
  // Last month's is left tentative on purpose (below), and this month's is generated after it.
  const water = periodic('Water bill', -2_850, 1, category.bills, sharedExpenses, -1, {
    concept: 'RECIBO AGUA',
    startOffset: JOINT_START,
    accountId: joint,
  });

  /** A past instance, confirmed. */
  const instance =
    (id: number, amountCents?: number) =>
    (date: Date): void => {
      periodicMovementService.createAdditionalInstance(id, date, amountCents);
    };

  // ── Month by month ─────────────────────────────────────────────────────────
  /** Movements that will be in a group, by the group they're for. */
  const members = { summer: [] as number[], lisbon: [] as number[], shoes: [] as number[] };
  const thisMonth = { mountains: [] as number[], dinner: [] as number[] };

  const SHOPPING = [6_240, 5_815, 8_130, 7_365, 5_490, 6_975];
  const ELECTRICITY = [8_845, 7_920, 6_310, 5_575, 5_860, 7_205];

  /** What every month has, except the empty one. */
  const usual = (offset: number): Entry[] => {
    const i = offset - FIRST;
    const shop = (day: number, n: number, notes?: string): Entry => ({
      day,
      write: (date) =>
        add(date, 'Weekly shopping', -SHOPPING[(i + n) % 6], category.food, envelope.groceries, {
          concept: n % 2 ? undefined : 'SUPERMERCADO',
          notes,
          tags: n % 2 ? [tag.essential, tag.market] : [tag.essential],
        }),
    });
    return [
      shop(4, 0),
      shop(11, 1),
      shop(18, 2, 'Includes the cleaning products'),
      shop(25, 3),
      {
        day: 9,
        write: (date) =>
          add(date, 'Electricity', -ELECTRICITY[i % 6], category.bills, envelope.bills, {
            concept: 'RECIBO LUZ',
            tags: [tag.essential],
          }),
      },
      {
        day: 14,
        write: (date) =>
          add(date, 'Transport pass', -3_270, category.transport, envelope.unassigned),
      },
      {
        day: 16,
        write: (date) =>
          add(date, 'Cinema', -1_840, category.leisure, envelope.leisure, {
            tags: [tag.friends],
          }),
      },
    ];
  };

  /** The past instances of the default account's periodic movements. */
  const instances = (offset: number): Entry[] => {
    if (offset < PERIODIC_START) {
      return [
        {
          day: 1,
          write: (date) =>
            add(date, 'Rent', RENT, category.housing, envelope.bills, {
              concept: 'TRANSF ALQUILER',
              tags: [tag.essential],
            }),
        },
        {
          day: 28,
          write: (date) =>
            add(date, 'Salary', SALARY, category.salary, salarySplit, { concept: 'NOMINA' }),
        },
      ];
    }
    const entries: Entry[] = [
      { day: 1, write: instance(rent) },
      { day: 12, write: instance(streaming) },
    ];
    if (offset === 0) return entries;
    entries.push(
      { day: 1, write: instance(internet) },
      { day: 1, write: instance(parking) },
      { day: 10, write: instance(music) },
      { day: 28, write: instance(salary) },
      { day: 31, write: instance(phone) },
    );
    if (offset <= GYM_LAST) entries.push({ day: 3, write: instance(gym) });
    return entries;
  };

  const jointAccount = (offset: number): Entry[] => {
    // Its water bill of last month is still tentative, so nothing after that month is confirmed.
    if (offset < JOINT_START || offset === 0) return [];
    return [
      { day: 5, write: instance(contribution) },
      offset === -1
        ? {
            day: 1,
            write: (date) =>
              movementService.create(
                joint,
                'Water bill',
                'RECIBO AGUA',
                2_850,
                false,
                date,
                category.bills,
                new Map([[sharedExpenses, 2_850]]),
                null,
                false,
                water,
                true,
              ),
          }
        : { day: 1, write: instance(water) },
      {
        day: 20,
        write: (date) =>
          add(date, 'Shared shopping', -11_430, category.food, sharedExpenses, {}, joint),
      },
      {
        day: 24,
        write: () =>
          transferService.create(sharedExpenses, sharedSavings, 3_000, dateAt(offset, 24)),
      },
    ];
  };

  /** What happens only once, by month. */
  const once: Record<number, Entry[]> = {
    [FIRST]: [
      {
        day: 1,
        write: (date) =>
          add(
            date,
            'Opening transfer from the old bank',
            950_000,
            category.uncategorized,
            new Map([
              [envelope.savings, 700_000],
              [envelope.emergency, 150_000],
              [envelope.unassigned, 100_000],
            ]),
            { concept: 'TRASPASO', anomalous: true, tags: [tag.oneOff] },
          ),
      },
    ],
    [-7]: [
      {
        day: 13,
        write: (date) =>
          add(date, 'Second-hand motorbike', -320_000, category.transport, envelope.savings, {
            concept: 'TRANSF COMPRAVENTA',
            notes: 'Papers and insurance included',
            anomalous: true,
            tags: [tag.oneOff],
          }),
      },
    ],
    [-6]: [
      {
        day: 15,
        write: (date) =>
          transferService.create(
            envelope.savings,
            envelope.trips,
            110_000,
            date,
            false,
            'For the summer holidays',
          ),
      },
    ],
    [-5]: [
      {
        day: 22,
        write: (date) =>
          members.summer.push(
            add(date, 'Holiday flights', -38_240, category.travel, envelope.trips, {
              concept: 'AEROLINEA',
              tags: [tag.family],
            }),
          ),
      },
    ],
    [-4]: [
      {
        day: 6,
        write: (date) =>
          members.summer.push(
            add(date, 'Holiday apartment', -54_000, category.travel, envelope.trips, {
              tags: [tag.family],
            }),
            add(date, 'Boat trip', -12_600, category.travel, envelope.trips, {
              tags: [tag.family, tag.cash],
            }),
          ),
      },
    ],
    [-2]: [
      {
        day: 8,
        write: (date) =>
          members.shoes.push(
            add(date, 'Running shoes', -8_995, category.shopping, envelope.unassigned, {
              tags: [tag.avoidable],
            }),
          ),
      },
      {
        day: 20,
        write: (date) =>
          transferService.create(envelope.savings, envelope.trips, 60_000, date, false, 'Lisbon'),
      },
    ],
    [-1]: [
      {
        day: 7,
        write: (date) =>
          members.shoes.push(
            add(date, 'Refund: running shoes', 8_995, category.shopping, envelope.unassigned, {
              concept: 'DEVOLUCION',
            }),
          ),
      },
      {
        day: 17,
        write: (date) =>
          members.lisbon.push(
            add(date, 'Lisbon: hotel', -26_400, category.travel, envelope.trips, {
              concept: 'HOTEL LISBOA',
            }),
          ),
      },
      {
        day: 21,
        write: (date) =>
          add(date, 'Laptop', -124_900, category.shopping, envelope.savings, {
            anomalous: true,
            notes: 'Three-year warranty; the invoice is in the email',
            tags: [tag.oneOff],
          }),
      },
    ],
    [0]: [
      {
        day: 2,
        write: (date) => transferService.create(envelope.unassigned, envelope.leisure, 4_000, date),
      },
      {
        day: 3,
        write: (date) =>
          add(date, 'Freelance: logo design', 35_000, category.salary, envelope.unassigned, {
            notes: 'Second and last payment',
            tags: [tag.oneOff],
          }),
      },
      {
        day: 5,
        write: (date) =>
          add(date, 'Vending machine', -80, category.food, envelope.unassigned, {
            tags: [tag.cash],
          }),
      },
      {
        day: 6,
        write: (date) =>
          members.lisbon.push(
            add(date, 'Lisbon: flights', -21_350, category.travel, envelope.trips, {
              concept: 'AEROLINEA',
            }),
          ),
      },
      {
        day: 7,
        write: (date) =>
          add(date, 'Concert tickets', -6_400, category.leisure, envelope.leisure, {
            concept: 'ENTRADAS',
            tags: [tag.avoidable, tag.friends],
          }),
      },
      {
        day: 8,
        write: (date) =>
          add(date, 'Dentist: crown', -48_000, category.health, envelope.savings, {
            anomalous: true,
            tags: [tag.essential, tag.oneOff],
          }),
      },
      {
        day: 10,
        write: (date) =>
          add(
            date,
            'Shelves, lamp and kitchen things',
            -13_780,
            category.shopping,
            new Map([
              [envelope.bills, 9_000],
              [envelope.unassigned, 4_780],
            ]),
            { concept: 'MUEBLES' },
          ),
      },
      {
        day: 11,
        write: (date) =>
          add(date, 'Refund: lamp', 2_499, category.shopping, envelope.unassigned, {
            concept: 'DEVOLUCION MUEBLES',
          }),
      },
      {
        day: 13,
        write: (date) =>
          add(
            date,
            "Quarterly contribution to the neighbours' association, with the lift repair",
            -9_650,
            category.housing,
            envelope.bills,
            {
              concept: 'COMUNIDAD DE PROPIETARIOS CUOTA TRIMESTRAL Y DERRAMA ASCENSOR',
              notes:
                'The repair is split over four quarters. This is the second payment, and the amount may go down if the insurance ends up covering part of it.',
              tags: [tag.essential, tag.recurring, tag.family, tag.market],
            },
          ),
      },
      {
        day: 15,
        write: (date) =>
          thisMonth.dinner.push(
            add(date, 'Dinner with friends', -8_400, category.food, envelope.leisure, {
              tags: [tag.friends],
            }),
            add(date, 'Dinner: Marta pays me back', 4_200, category.food, envelope.leisure, {
              concept: 'BIZUM',
            }),
            add(date, 'Dinner: Luis pays me back', 4_200, category.food, envelope.leisure, {
              concept: 'BIZUM',
            }),
          ),
      },
      {
        day: 19,
        write: (date) =>
          thisMonth.mountains.push(
            add(date, 'Mountain hut', -9_600, category.travel, envelope.trips),
            add(date, 'Petrol', -4_215, category.transport, envelope.trips),
            add(date, 'Lunch at the viewpoint', -3_150, category.food, envelope.trips, {
              tags: [tag.friends],
            }),
          ),
      },
      {
        day: 20,
        write: (date) =>
          add(date, 'Cash withdrawal', -5_000, category.uncategorized, envelope.unassigned),
      },
    ],
  };

  for (let offset = FIRST; offset <= 0; offset++) {
    // Reading the summaries recalculates them: a month created while the one before still has
    // changes nobody has read would get a wrong balance (KI-1).
    periodSummaryService.getAll();
    if (offset === EMPTY) continue;
    const entries = [
      ...(once[offset] ?? []),
      ...instances(offset),
      ...usual(offset),
      ...jointAccount(offset),
    ].sort((a, b) => a.day - b.day);
    for (const { day, write } of entries) write(dateAt(offset, day));
  }

  // ── Groups ─────────────────────────────────────────────────────────────────
  const group = (
    name: string,
    children: number[],
    ownerMonth: OwnerMonth,
    fields: Partial<NewCompoundFields> = {},
  ): void => {
    compoundMovementService.create(
      { name, isCancelable: false, isAnomalous: false, notes: null, ...fields, ownerMonth },
      children,
    );
  };
  group('Weekend in the mountains', thisMonth.mountains, monthAt(0));
  // Counts last month, so this month's flights are greyed out.
  group('Trip to Lisbon', members.lisbon, monthAt(-1), { notes: 'In spring, if the dates hold' });
  // Counts in the year, and in no month: greyed out in all of them.
  group('Summer holidays', members.summer, 'yearly', { isAnomalous: true });
  // Only to see them together: each one counts in its own month.
  group('Running shoes, returned', members.shoes, null);
  // Its members add up to 0.
  group('Dinner with friends', thisMonth.dinner, monthAt(0), { isCancelable: true });

  // What the app does on startup: this month's tentative movements.
  periodSummaryService.getAll();
  periodicMovementService.generateDueForAll();
  periodSummaryService.getAll();
}

/** Movements, or a budget in the default envelope (the seed sets one): something would be mixed or lost. */
function assertNoData(): void {
  const hasBudget = envelopeService.getAll().some((e) => e.isDefault && e.budgetCents != null);
  if (!hasBudget && movementService.getAll().length === 0) return;
  throw new AppError(AppErrorCode.DUPLICATE, {
    message: 'the example data needs an empty database (dropAllTables first)',
  });
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** The default account, starting on `start` (on a new database it starts today). */
function defaultAccountFrom(start: Date): number {
  const account = accountService.getAll().find((a) => a.isDefault)!;
  if (account.creationDate > start) {
    accountService.update(Account.from({ ...account, creationDate: start }));
  }
  return account.id;
}

function envelopes(accountId: number, start: Date) {
  const create = (
    name: string,
    budget: number | null = null,
    cap: number | null = null,
    overflowsTo: number | null = null,
  ): number => Number(envelopeService.create(name, accountId, start, 0, budget, cap, overflowsTo));

  // The account's own envelope, now with a budget.
  const unassigned = envelopeService
    .getAll()
    .find((e) => e.accountId === accountId && e.isDefault)!;
  const creationDate = unassigned.creationDate > start ? start : unassigned.creationDate;
  envelopeService.update(Envelope.from({ ...unassigned, creationDate, budgetCents: 40_000 }));

  const savings = create('Savings');
  return {
    unassigned: unassigned.id,
    savings,
    bills: create('Housing and bills', 100_000),
    groceries: create('Groceries', 32_000),
    // This month's expenses go over it.
    leisure: create('Leisure', 12_000),
    // Reaches its cap after a few salaries; from then on, the surplus goes to Savings.
    emergency: create('Emergency fund', null, 300_000, savings),
    trips: create('Trips, weekends away and family visits'),
  };
}

function categories() {
  const create = (name: string, color: string, emoji: string): number =>
    Number(categoryService.create(name, color, emoji));
  return {
    uncategorized: categoryService.getAll().find((c) => c.isDefault)!.id,
    salary: create('Salary', '#22c55e', '💼'),
    food: create('Food', '#ef4444', '🍕'),
    housing: create('Housing', '#3b82f6', '🏠'),
    bills: create('Bills', '#64748b', '💡'),
    transport: create('Transport', '#06b6d4', '🚗'),
    leisure: create('Leisure', '#8b5cf6', '🎬'),
    health: create('Health', '#f97316', '💊'),
    travel: create('Travel', '#eab308', '✈️'),
    shopping: create('Shopping', '#ec4899', '👕'),
  };
}

function tags() {
  const create = (type: string, name: string, color: string): number =>
    Number(tagService.create(type, name, color));
  return {
    recurring: create('frequency', 'Recurring', '#22c55e'),
    oneOff: create('frequency', 'One-off', '#3b82f6'),
    essential: create('priority', 'Essential', '#ef4444'),
    avoidable: create('priority', 'Avoidable', '#94a3b8'),
    family: create('with', 'Family', '#ec4899'),
    friends: create('with', 'Friends', '#8b5cf6'),
    cash: create('payment', 'Cash', '#eab308'),
    market: create('merchant', 'Neighbourhood market', '#06b6d4'),
  };
}

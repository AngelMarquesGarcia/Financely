# Enforcing the rules

How the rules in [rules.md](rules.md) are checked, and what to pay attention to while working on
the code that writes. The rules themselves (what exists, which fields they bind) are in `rules.md`;
this file is the how. Written 2026-12-03 from `invariants-v1.md` and `invariants-v2.md` (deleted
2026-12-07) as the proposal; implemented 2026-12-06 to 2026-12-07, and kept as the reference.

**Keep it up to date:** a new rule gets a row in _Per code_; a new method that writes gets a row in
_Write paths_ and is checked against the set rules below.

## Principle

**Both check.** The database checks everything it can, since no write path can skip it. The
services still check every rule they can, before writing, so the error has its code and its field
(why both: `DEC-24`). A service
skips a check only for a reason, given in _Per code_: it's expensive, or the data isn't user input
(the summary engine's rows). Set rules are the exception the other way: the database can't check
them at all (below).

A check guards what would break, not what looks odd (_integrity, not intent_, `rules.md`).

## ⚠ The weak spot: set rules

**The database can't check rules about a set of rows.** SQLite checks row by row, at each statement;
there's no check at the end of a transaction (only deferred foreign keys wait for the `COMMIT`). A
rule about a sum, or about "at least one", is only true once every row of the set is written, so no
`CHECK` or trigger can see it.

These rules are checked by **the repository method that writes the set**: once the rows are in, it
queries them (sums the allocations, counts them) and throws the rule's code, inside the same
transaction, so the throw undoes the write. **Any new method that writes one of these sets must do
the same.** Nothing else will catch it. The service checks the input and the repository what was
actually written, so a change to the rule changes both (`DEC-18`).

| Rule                                 | The set                                                                                                                             | Written by                                                                                                  |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `SPLIT_SUM_MISMATCH`                 | A movement's or periodic movement's allocations against its amount; an account's envelopes' starting balances against the account's | Movement create and update, periodic create and update, account create (with its envelopes), envelope merge |
| `FIELD_REQUIRED` on a list           | A movement's or periodic movement's allocations: at least one                                                                       | The same, plus envelope merge (moves allocations)                                                           |
| `COMPOUND_TOO_FEW_CHILDREN`          | A compound's children: at least two                                                                                                 | Compound create; removing or deleting a child dissolves it below two                                        |
| `COMPOUND_CHILD_SPLIT`, at least one | A child's allocations                                                                                                               | As for any movement                                                                                         |

Done for a movement's allocations (2026-12-07): `insertMovement` and `updateMovement` re-count and
re-sum the rows they wrote (`recheckAllocations`), in their transaction. A compound's children
(2026-12-07): its `create` and its `saveEdit` re-count them at the end of their transaction
(`CompoundMovementRepository.recheckChildCount`); a child's one allocation is the movement's. A
periodic movement's allocations (2026-12-07): `PeriodicMovementRepository.insert` and `update`
(`recheckAllocations`, as for movements). An account's starting balances (2026-12-07):
`AccountRepository.insertWithEnvelopes` re-sums its envelopes' (`recheckStartingBalances`).

Possible later upgrade (not decided): the transaction wrapper runs these checks just before
committing, limited to the rows that changed (triggers record them in a table).

**Also checked only in services** (the database can't see them, for other reasons), so the service
check is the only one:

- `ENVELOPE_STARTING_BALANCE_NOT_ZERO`: it can't tell an envelope created with its account from one
  created later.
- `PERIODIC_ALREADY_INSTANTIATED`: it's about the cursor and the instances together.
- `MOVEMENT_NOT_TENTATIVE`, confirming: confirming a confirmed movement writes nothing it can see.
- `NOT_FOUND`, `ID_INVALID`, `ENVELOPE_MERGE_INTO_SELF`: about the request, not stored rows.

## Per code

Where each rule is checked. Implemented entity by entity (2026-12-06 to 2026-12-07; the steps are in
`tracking/change_history.md`): the defaults, every entity but the period summaries (Account,
Category, Tag, Envelope, Transfer, Movement, Compound movement, Periodic movement), the creation
dates (`DATE_BEFORE_START`), the starting balances on the envelopes and the envelope merge. The services' field checks are the helpers in
`electron/services/checks.ts`. Each code's error details and message are in
`error-handling.md`, _Error details_. **Broken by** is the writes that could break it, in
generic terms; _Write paths_ below lists the actual methods.

### Generic rules

| Code                      | Broken by                                                                                      | Enforced in services?                                                                                                          | Enforced in DB?                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FIELD_REQUIRED`          | entity save                                                                                    | Yes: validating the input                                                                                                      | NOT NULL: `NOT NULL`. NOT EMPTY text: a named `CHECK(trim(x) <> '')`. Lists: no (a set rule)                                                                                                                                                                                                                                                                                                                                            |
| `FIELD_INVALID`           | entity save                                                                                    | Yes: validating the input                                                                                                      | A named `CHECK` per field (`typeof`, the range; dates `date(x) IS x`, which also refuses `2026-02-30` and `2026-4-1`). A periodic movement's start month after this one: a trigger (`periodic_start_future_*`), since a `CHECK` can't read the date                                                                                                                                                                                     |
| `FIELDS_INCOMPLETE`       | entity save                                                                                    | Yes: validating the input                                                                                                      | A named `CHECK((a IS NULL) = (b IS NULL))`. No field uses it since 2026-12-07: the owner month, start month and cursor became one `YearMonth` each (their two columns keep the `CHECK`, as `FIELD_INVALID`); the period summaries' pairs will                                                                                                                                                                                           |
| `REFERENCE_INVALID`       | entity save; the referenced entity's delete                                                    | Yes: that the id exists, before writing                                                                                        | The foreign key, as the fallback                                                                                                                                                                                                                                                                                                                                                                                                        |
| `REFERENCE_CROSS_ACCOUNT` | entity save (the reference; accounts are FINAL)                                                | Yes: reads the referenced row's account                                                                                        | A trigger on insert and on update of the reference. Done: a movement's allocations and compound (`parent_id`), a periodic movement's allocations, an envelope's overflow target, a transfer's envelopes                                                                                                                                                                                                                                 |
| `DUPLICATE`               | entity save                                                                                    | Yes: one lookup on the unique column                                                                                           | A unique index (with `COALESCE` where a null counts as a value)                                                                                                                                                                                                                                                                                                                                                                         |
| `FIELD_FINAL`             | entity update                                                                                  | Yes: the update compares with the stored row                                                                                   | A `BEFORE UPDATE OF` trigger per FINAL column (the merge's exception: _FINAL fields_). Done: `Movement.accountId` (2026-12-06), `Envelope.accountId`, every column of Transfer, `CompoundMovement.accountId`, `PeriodicMovement.accountId` and `Movement.templateId` (2026-12-07; the last once its foreign key stopped being `ON DELETE SET NULL`, which wrote it), `Account.startingBalance`, `Envelope.startingBalance` (2026-12-07) |
| `DEFAULT_MISSING`         | account create, `setDefault`, deleting a default                                               | Yes, before writing                                                                                                            | Envelope: the deferred foreign key to `default_for`. Account, category: the `defaults` table. Done 2026-12-07 (_Defaults_)                                                                                                                                                                                                                                                                                                              |
| `DEFAULT_DELETE`          | deleting a default                                                                             | Yes, before writing                                                                                                            | `guard_delete_*` triggers; the same foreign keys behind them. Done 2026-12-07                                                                                                                                                                                                                                                                                                                                                           |
| `SPLIT_SUM_MISMATCH`      | entity save (a movement's or periodic movement's allocations; account create, its envelopes)   | Yes: sums the input. The repository method that writes the set re-checks the written rows (the backstop the database can't be) | No: a set rule. Done: movements, periodic movements, account create, envelope merge (2026-12-07)                                                                                                                                                                                                                                                                                                                                        |
| `DATE_BEFORE_START`       | the dated entity's save; a change to its account's or envelope's creation date; envelope merge | Yes: the dated row against its parent's creation date; a creation date change against the earliest dated row (one query)       | Triggers on the dated rows and on `creation_date`. Done 2026-12-07 (_Creation dates_ below)                                                                                                                                                                                                                                                                                                                                             |
| `NOT_FOUND`               | any request naming an id                                                                       | Yes: before acting (or the repository checks `changes`)                                                                        | No: it's about the request                                                                                                                                                                                                                                                                                                                                                                                                              |

### Entity rules

| Code                                                                    | Broken by                                              | Enforced in services?                                                                                                     | Enforced in DB?                                                                                                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ENVELOPE_STARTING_BALANCE_NOT_ZERO`                                    | envelope create                                        | Yes: envelope create. Done 2026-12-07                                                                                     | No: it can't tell an envelope created with its account from one created later                                                                                   |
| `ENVELOPE_OVERFLOWS_TO_SELF`                                            | envelope update                                        | Yes                                                                                                                       | A trigger on update (at insert there's no id to point at)                                                                                                       |
| `ENVELOPE_DEFAULT_CAN_OVERFLOW`                                         | envelope save, `setDefault` (which clears both first)  | Yes (`setDefault` clears both)                                                                                            | `CHECK(is_default = 0 OR (max_savings_cents IS NULL AND overflows_to IS NULL))`                                                                                 |
| `ENVELOPE_IN_USE`                                                       | envelope delete                                        | Yes: counts what links to it                                                                                              | Foreign keys from allocations and transfers, `NO ACTION`, and `guard_delete_envelope_in_use` (for the code). Done 2026-12-07                                    |
| `ENVELOPE_MERGE_INTO_SELF`                                              | envelope merge                                         | Yes: merge                                                                                                                | No: it's about the operation, nothing would be stored                                                                                                           |
| `MOVEMENT_NOT_TENTATIVE`                                                | movement confirm, update                               | Yes: confirm and update                                                                                                   | Going back: a trigger refusing `is_tentative` 0 → 1. Done 2026-12-07                                                                                            |
| `MOVEMENT_TENTATIVE_NOT_LAST` (was `MOVEMENT_PREVIOUS_MONTH_TENTATIVE`) | movement insert; a change to its date or `isTentative` | Yes: one query over the account's movements                                                                               | A trigger on insert and update (one query over the account's movements). Done 2026-12-07, for confirmed rows (see _Gaps_)                                       |
| `COMPOUND_CHILD_ALREADY_PARENTED`                                       | setting a movement's compound                          | Yes                                                                                                                       | A trigger on `parent_id` going from one compound to another. Done 2026-12-07                                                                                    |
| `COMPOUND_CHILD_SPLIT`                                                  | adding a child; a child's allocations                  | Yes: adding a child, and a child's update                                                                                 | Triggers on allocation insert (a second one), allocation update of `movement_id` and on `parent_id` (more than one). Done 2026-12-07                            |
| `COMPOUND_CHILD_PERIODIC`                                               | adding a child                                         | Yes: adding a child                                                                                                       | `CHECK(parent_id IS NULL OR template_id IS NULL)`. Done 2026-12-07                                                                                              |
| `COMPOUND_CHILD_TENTATIVE`                                              | adding a child                                         | Yes: adding a child                                                                                                       | `CHECK(parent_id IS NULL OR is_tentative = 0)`. Done 2026-12-07                                                                                                 |
| `COMPOUND_TOO_FEW_CHILDREN`                                             | compound create; removing or deleting a child          | Yes: compound create and `saveEdit`, which re-count the written children. Removing or deleting one dissolves it below two | No: a set rule (the compound is written before its children). Done 2026-12-07                                                                                   |
| `COMPOUND_CANCELABLE_MULTI_ENVELOPE`                                    | compound save; adding a child; a child's allocations   | Yes: reads the children's allocations                                                                                     | Triggers on allocation insert and update, `parent_id` and `is_cancelable`; the update one lets the merge through (_FINAL fields_). Done 2026-12-07              |
| `COMPOUND_ANOMALY_CHILD_CONFLICT`                                       | compound update; a child's update                      | Yes: a child's update reads its compound; marking the compound marks its children first                                   | Triggers on both tables (a child's insert, `is_anomalous` and `parent_id`; the compound's `is_anomalous`). Done 2026-12-07                                      |
| `PERIODIC_DELETE_HAS_INSTANCES`                                         | periodic delete                                        | Yes: before deleting                                                                                                      | The foreign key from `movements.template_id`, `NO ACTION`, and the trigger `guard_delete_periodic_with_instances` (for the code). Done 2026-12-07               |
| `PERIODIC_ALREADY_INSTANTIATED`                                         | early instance, skip                                   | Yes                                                                                                                       | No: it's about the cursor and the instances together. Done 2026-12-07 (service)                                                                                 |
| `PERIODIC_DATE_FUTURE`                                                  | an instance created by hand                            | Yes: a month after the current one (decided 2026-12-06)                                                                   | A trigger on movement insert with a `template_id` (`periodic_date_future`, against `date('now', 'localtime')`; generated ones are never later). Done 2026-12-07 |
| `TRANSFER_SAME_ENVELOPE`                                                | transfer create                                        | Yes                                                                                                                       | `CHECK(from_envelope_id <> to_envelope_id)`. Done 2026-12-07                                                                                                    |
| (new) `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`                             | summary save                                           | No: the engine builds these rows itself, from no user input (pending the rework)                                          | `CHECK(envelope_id IS NOT NULL OR (net_transfers_cents = 0 AND budget_cents IS NULL AND max_savings_cents IS NULL))`. Pending the rework                        |

### Codes that aren't rules on stored data

| Code                           | Thrown by                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| `COMPOUND_CHILD_NOT_MEMBER`    | The service, removing a child                                                             |
| `ID_INVALID`                   | The IPC handlers, once, where ids come in (`validId`, `validIds`; implemented 2026-12-06) |
| `EXPORT_CONTAINS_TENTATIVE`    | Export                                                                                    |
| `IMPORT_ACCOUNT_HAS_TENTATIVE` | Import                                                                                    |
| `IMPORT_MISSING_COLUMNS`       | Import                                                                                    |
| `RESTORE_INVALID_FILE`         | Restore                                                                                   |
| `BACKUP_FAILED`                | Backup                                                                                    |
| `INTEGRITY_CHECK_FAILED`       | The summary computation                                                                   |
| `CONSTRAINT_VIOLATION`         | `toFailure`, for a SQLite error it can't map                                              |
| `UNKNOWN`                      | The handler wrapper, for anything else                                                    |

## The database

### How SQLite runs the checks

Tried on better-sqlite3 2026-11-24.

- **When:** `NOT NULL`, `CHECK`, `UNIQUE` and triggers are checked at each statement, row by row.
  Only foreign keys declared `DEFERRABLE INITIALLY DEFERRED` wait for the `COMMIT`. There's no
  trigger at the end of a statement or transaction, which is what makes the set rules awkward.
- **What a refusal undoes:** a `RAISE(ABORT, …)` undoes its own statement. Inside a transaction
  (`db.transaction(…)`), the thrown error rolls the whole transaction back; outside one, the
  statements before it stay written. So a request that writes several times needs to be one
  transaction (today movement create isn't: `known-issues.md`). Running each IPC request inside one
  transaction (in the `handle` wrapper) would cover all of them at once; backup and restore would
  stay outside (`ATTACH` can't run in a transaction).
- **The error:** a trigger's arrives as a `SqliteError` with code `SQLITE_CONSTRAINT_TRIGGER` and the
  `RAISE` text as its message: `toFailure` would map that text to the code. A failed `CHECK` or
  foreign key carries no code (`CHECK constraint failed: <name>` names the constraint, a foreign key
  doesn't even name the table), so where the user should see a specific code, the service keeps its
  check and the database is the backstop.
- **Ignoring a field instead of refusing:** a `BEFORE` trigger can't change the values being written.
  An `AFTER UPDATE` trigger can write the old value back (tried: it works), but silently, with no way
  to warn. `RAISE(IGNORE)` skips the whole row. Refusing is the option.
- **The seed** goes through the triggers like any write: it runs after the schema (and triggers) are
  created. The example data goes through the services too (`example-data.service.ts`). The tests' own
  rows (`helpers/fixture.ts`, raw SQL) skip them, so only the schema checks those: one breaking a rule
  fails every integration test (`resetTestDb`). Restoring an old backup also goes through them.
- **Existing code** keeps working: the service checks stay (they throw first, with their codes).
  What changes: `toFailure` maps trigger messages; writes that are order-dependent keep the order the
  rule needs (children before an anomalous compound); the bootstrap rows go in one transaction (the
  deferred foreign key below).

### Mapping its errors to codes

**Implemented 2026-12-06** in `electron/repository/sqlite-errors.ts` (`fromSqliteError`), called by
`toFailure`. SQLite's own errors already name the field, so `toFailure` could turn
them into grouped codes with no trigger per rule. Tried 2026-11-24; names re-tried 2026-11-25. A
`CHECK`'s name is ours and comes through verbatim, so it can carry the code; the other constraints
report the table and column instead of their name:

| SQLite error                                                                                         | Message                                                              | Grouped code                                                 |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| `SQLITE_CONSTRAINT_NOTNULL` (a name is ignored)                                                      | `NOT NULL constraint failed: p.name`                                 | `FIELD_REQUIRED`, field from the message                     |
| `SQLITE_CONSTRAINT_UNIQUE` (a name is ignored)                                                       | `UNIQUE constraint failed: p.name`                                   | `DUPLICATE`, fields from the message                         |
| `SQLITE_CONSTRAINT_CHECK`, named (`CONSTRAINT "FIELD_INVALID:PeriodicMovement.dayOfMonth" CHECK(…)`) | `CHECK constraint failed: FIELD_INVALID:PeriodicMovement.dayOfMonth` | the code and field, both from the name                       |
| `SQLITE_CONSTRAINT_CHECK`, unnamed                                                                   | `CHECK constraint failed: x>0` (the expression)                      | Not mappable: name every `CHECK`                             |
| `SQLITE_CONSTRAINT_FOREIGNKEY` (a name is ignored)                                                   | `FOREIGN KEY constraint failed` (nothing else)                       | `REFERENCE_INVALID`, field unknown                           |
| `SQLITE_CONSTRAINT_TRIGGER`                                                                          | the `RAISE` text                                                     | whatever the trigger says (`FIELD_FINAL:Movement.accountId`) |

The field is written `Entity.field` (`PeriodicMovement.dayOfMonth`), the domain class and its
property. The column names in the messages are the table's (`movements.quantity_cents`); a small map
turns them into `Movement.quantityCents`. Foreign keys are the weak spot: the service keeps its existence
checks where the user should see which reference failed.

### Foreign keys: `NO ACTION`, not `RESTRICT`

`DEC-38`. The foreign keys that refuse a delete (allocations and transfers pointing at an
envelope, instances pointing at their periodic movement) are `NO ACTION`. Deleting an account
cascades to its envelopes and its movements, one table after the other, in an order SQLite picks.
`RESTRICT` checks the moment an envelope row goes: if the envelopes go first, their allocations are
still there and the account delete fails. `NO ACTION` checks at the end of the statement, when the
allocations are gone too. Both refuse deleting an envelope still in use. Tried 2026-12-03: with
`RESTRICT` the account delete passed or failed depending on the order the tables were created; with
`NO ACTION` it always passed. All of them are `NO ACTION` since 2026-12-07 (the envelope ones with
the merge); deleting an envelope in use gets its code from `guard_delete_envelope_in_use`.

### FINAL fields

A `BEFORE UPDATE` trigger per FINAL column (`WHEN NEW.x IS NOT OLD.x`). The
merge's starting balance change is the one exception, and a trigger can't tell who's writing. So
the merge sets a flag in the same transaction, and the trigger lets the change through while it's
there (tried 2026-11-28):

```sql
CREATE TABLE write_flags (name TEXT PRIMARY KEY);  -- always empty outside a merge

CREATE TRIGGER envelope_starting_balance_final
BEFORE UPDATE OF starting_balance ON envelopes
WHEN NEW.starting_balance IS NOT OLD.starting_balance
 AND NOT EXISTS (SELECT 1 FROM write_flags WHERE name = 'merge')
BEGIN
  SELECT RAISE(ABORT, 'FIELD_FINAL:Envelope.startingBalance');
END;

-- the merge, in one transaction:
INSERT INTO write_flags VALUES ('merge');
UPDATE envelopes SET starting_balance = starting_balance + :a WHERE id = :b;
-- ...the rest of the merge...
DELETE FROM write_flags;
```

The merge also repoints transfers (`technical-reference.md`, _Envelope merge_, step 4), so the
transfers' `from_envelope_id` and `to_envelope_id` triggers (FINAL since 2026-12-07) have the same
exception, and so does `compound_cancelable_allocation_update`: the merge repoints a cancelable
compound's allocations one row at a time, so its children differ halfway through. Built 2026-12-07
(`EnvelopeRepository.merge`).

The flag is written and removed inside the transaction, so it's never saved, and a failed merge
rolls it back with everything else. A temporary table won't do: a normal trigger can't see
temporary tables ("no such table"), so the trigger would have to be temporary too, recreated on
every connection.

## Creation dates

**Implemented 2026-12-07** (tests: `electron/__tests__/services/creation-dates.test.ts`).
Accounts and envelopes have a `creation_date` (`NOT NULL`, `date(x) IS x`); nothing is dated before
the creation date of what it belongs to (`DATE_BEFORE_START`). Triggers in `createStartDateTriggers`
(`database.service.ts`), the services first:

| Dated row                        | Bounded by                                            | Service                                           | Triggers                                                                         |
| -------------------------------- | ----------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| Envelope `creationDate`          | its account's                                         | envelope create and update                        | envelope insert and `creation_date` update                                       |
| Movement `date`                  | its account's and its envelopes'                      | movement `checkFields` (create, update)           | movement insert, `date` update (with its allocations); allocation insert, update |
| Transfer `date`                  | both envelopes'                                       | transfer create                                   | transfer insert; update of its envelopes (the merge)                             |
| Periodic movement first instance | its account's and its envelopes'                      | periodic create and update (`checkFirstInstance`) | template insert, update of its start or day; allocation insert, update           |
| Account `creationDate`, moved    | not past its envelopes' (they bound everything else)  | account update (`earliestEnvelope`)               | account `creation_date` update                                                   |
| Envelope `creationDate`, moved   | not past a movement, transfer or first instance in it | envelope update (`earliestUse`)                   | envelope `creation_date` update                                                  |

- **The first instance** is the start month on `dayOfMonth`, clamped to the month's last day
  (`firstInstanceSql` in `date-utils.ts`, as `PeriodicMovement.expectedDate`). Checking it keeps
  `runDue` from generating an instance the movement's triggers refuse.
- **An account is only checked against its envelopes**, one query on `envelopes(account_id)`:
  movements, transfers and first instances are each bounded by an envelope's creation date, which is
  never before the account's. Moving an account later means moving its envelopes first.
- **Invalid values** pass the triggers (`date(x) IS x`, a start year of at least 1970), so the field's
  `CHECK` gives `FIELD_INVALID`: a `BEFORE` trigger runs before the `CHECK`s.
- **Indexes:** none new. `EXPLAIN QUERY PLAN` (2026-12-07): the envelope's uses go through
  `idx_movement_envelopes_envelope`, the transfers' MULTI-INDEX OR and
  `idx_periodic_movement_envelopes_envelope`; the account's envelopes through `idx_envelopes_account`;
  a row's allocations through their primary keys.
- **Import** moves the account's creation date back to its earliest imported movement, then each
  envelope it uses to the earliest movement it gets, before writing them (_Writing order_).
- **The overflow redirect** dates its transfer on the month's first day or the later envelope's
  creation date; a target created after the month gets nothing (`known-issues.md`).

## Defaults

**Implemented 2026-12-07** (`ensureSchema` in `database.service.ts`; tests:
`electron/__tests__/repository/defaults.test.ts`, one per row of the two _Guarantee_ tables below,
each with a raw write that bypasses the services). Before, partial unique indexes only kept **at most
one** default per scope.

**The default envelope is guaranteed by a deferred foreign key** (`DEC-20`). The envelope
has a computed column holding its account's id only while it's the default, and the account's id
must point at one:

```sql
-- envelopes
default_for INTEGER GENERATED ALWAYS AS (CASE WHEN is_default = 1 THEN account_id END) STORED,
CREATE UNIQUE INDEX uq_envelope_default_for ON envelopes(default_for);  -- at most one

-- accounts
id INTEGER PRIMARY KEY AUTOINCREMENT
   REFERENCES envelopes(default_for) DEFERRABLE INITIALLY DEFERRED  -- at least one, at COMMIT
```

The foreign key runs from the account to the envelope: the account's id must appear as some
envelope's `default_for`, and only the default envelope has one. The envelope still belongs to its
account through `account_id` as before; nothing about ids changes.

| Guarantee                         | How                                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `default_for` is right            | It's computed by SQLite on every write of the row; nobody can write it.                                                      |
| At most one default per account   | The unique index on `default_for` (non-defaults are NULL, and NULLs don't clash): `DUPLICATE` on `Envelope.isDefault`.       |
| At least one default per account  | The foreign key: the account's id (never NULL) must match a default envelope's `default_for`.                                |
| Creating an account               | The account and its default envelope go in one transaction: the foreign key waits for the `COMMIT`.                          |
| Can't delete or unset the default | Deleting it: the trigger `guard_delete_default_envelope` (`DEFAULT_DELETE`). Unsetting it: the `COMMIT` fails.               |
| `setDefault`                      | Unset the old default, then set the new, in one transaction: the index checks each row, the foreign key only the end result. |
| Deleting the account              | Allowed: its envelopes cascade with it (the trigger lets the default go when its account is going).                          |

Every row tried on better-sqlite3 (2026-11-24, again 2026-12-07).

**Foreign key errors are unhelpful.** A foreign key can be given a name (`CONSTRAINT
"Account.defaultEnvelope" FOREIGN KEY …`), but SQLite never reports it: immediate and deferred
failures both read `FOREIGN KEY constraint failed` (code `SQLITE_CONSTRAINT_FOREIGNKEY`, mapped to
`REFERENCE_INVALID`; tried 2026-11-25). A deferred check only counts violations, so it can't say
which one. So the service still checks first (account create, `setDefault`, envelope delete), with
its codes; the deletes also have triggers that give the code (`guard_delete_*`), and the foreign
keys are the fallback. The same holds for the `defaults` table below.

**The default account and category live in a `defaults` table** (`DEC-20`). They have no
parent to point from, so the default is stored as a pointer in a table with one row and one column
per default. It replaced the `is_default` columns of both; the repositories fill `isDefault` with a
subquery in the same `SELECT` (`id = (SELECT account_id FROM defaults) AS isDefault`).

```sql
CREATE TABLE defaults (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  account_id  INTEGER NOT NULL REFERENCES accounts(id),
  category_id INTEGER NOT NULL REFERENCES categories(id)
);
```

| Guarantee                        | How                                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Only one row                     | A second row with `id = 1` is a `DUPLICATE`; any other id breaks the (unnamed) `CHECK`.              |
| The row can't be deleted         | The trigger `guard_delete_defaults` (`DEFAULT_MISSING`).                                             |
| Exactly one default account      | One column holds one value; `NOT NULL` means it's never empty (`FIELD_REQUIRED`).                    |
| The default exists               | The foreign key: `account_id` must be a real account (`REFERENCE_INVALID`).                          |
| Can't delete the default account | The trigger `guard_delete_default_account` (`DEFAULT_DELETE`); the same foreign key behind it.       |
| `setDefault`                     | One statement, `UPDATE defaults SET account_id = ?`; the service checks the id exists (`NOT_FOUND`). |

Categories work the same through `category_id` (`guard_delete_default_category`). At startup the
default account (with its envelope `Unassigned`) and the category `Uncategorized` are created before
the row, in one transaction (`ensureBootstrapRows`). The service still checks `setDefault` and the
deletes, with their codes; the database is the fallback.

**What else changed with it:** `dropAllTables` runs in one transaction (dropping the envelopes
before the accounts would break the accounts' foreign key until both are gone), and `restore` drops
the `guard_delete_*` triggers while it replaces every row and creates them again before its
transaction ends. `restore` also names the columns it copies, since a computed one can't be written.
At startup, a table whose stored `CREATE` statement differs from the schema stops the app with a
message to delete the database (`checkTablesMatchSchema`): `CREATE TABLE IF NOT EXISTS` would keep
the old table, and there are no migrations while the schema version is 1.

## Transactions

**Implemented 2026-12-06** (`DEC-19`): each IPC request runs in one
transaction, so a refused write undoes the whole request. `DatabaseService.transaction(fn)` wraps
better-sqlite3's, and the global wrapper (`handle`) runs every handler inside it. The repositories'
and services' own transactions inside it become savepoints, so the request's still decides. A
prerequisite for the database checks: without it, a refusal undoes only its own statement and
leaves the earlier writes of the same request in place. Opted out (`{ transaction: false }`):
`db:backup` and `dev:fail` (async: better-sqlite3 transactions can't span an `await`, and it throws
if one is tried) and `db:restore` (`ATTACH` can't run inside a transaction; restore opens its own
around the copy). Later: review whether some belong in the service layer.

## Writing order

Checks run row by row, so some writes must follow an order:

- `setDefault`: unset the old default before setting the new (the unique index checks each row).
- An anomalous compound: mark its children before the compound (done 2026-12-07: `create` and
  `addMembers` mark an existing child before `setParent`, `update` marks the children before writing
  the compound).
- An edit of a compound (`saveEdit`): the children that leave, then the compound, then the ones that
  join. Otherwise the ones that leave could stop it from becoming cancelable, or be marked anomalous.
- Account create: the account and its envelopes in one transaction (the deferred foreign key waits
  for the `COMMIT`).
- At startup: the default account (with its default envelope) and category before the `defaults` row,
  in one transaction.
- The seed and restoring a backup go through every check like any write.
- A creation date moving earlier: the account's before its envelopes' (an envelope can't start before
  its account). Import does it before writing its movements; the seed before writing its data.
- Movement and periodic updates delete the allocations before writing the row and write them back
  after, so the row's `DATE_BEFORE_START` trigger sees only the new envelopes.

## Write paths

Every method that writes to the database, as of 2026-11-24 (today's code, not the proposal). **Keep it up to date** when a method that writes is added or changed. Foreign
key cascades are writes too, listed after.

| Where                        | Method                                               | Writes                                                                                                                                                                                                                                                     |
| ---------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AccountRepository`          | `insertWithEnvelopes`                                | One account and its envelopes (the first its default), then `recheckStartingBalances`                                                                                                                                                                      |
|                              | `insertAccount`, `updateAccount`, `deleteAccount`    | One account (a new one needs its default envelope in the same transaction)                                                                                                                                                                                 |
|                              | `setCreationDate`                                    | One account's `creation_date` (import moves it back)                                                                                                                                                                                                       |
|                              | `setDefault`                                         | The `defaults` row's `account_id`                                                                                                                                                                                                                          |
| `CategoryRepository`         | `insertCategory`, `updateCategory`, `deleteCategory` | One category                                                                                                                                                                                                                                               |
|                              | `setDefault`                                         | The `defaults` row's `category_id`                                                                                                                                                                                                                         |
|                              | `reassignMovements`                                  | Every movement in a category: its `category_id` (bulk)                                                                                                                                                                                                     |
| `EnvelopeRepository`         | `insertEnvelope`, `updateEnvelope`, `deleteEnvelope` | One envelope                                                                                                                                                                                                                                               |
|                              | `setDefault`                                         | Two envelopes of one account, as for accounts                                                                                                                                                                                                              |
|                              | `setCreationDate`                                    | One envelope's `creation_date` (import moves it back)                                                                                                                                                                                                      |
|                              | `reassignMovements`                                  | Every allocation of an envelope, movement and periodic: merges amounts into an existing one, deletes the merged, repoints the rest (bulk)                                                                                                                  |
|                              | `merge`                                              | One merge, one transaction: B's values, `reassignMovements`, A↔B transfers deleted, the rest and the overflow targets repointed, A deleted; through the `merge` write flag                                                                                 |
|                              |                                                      | `recheckMergedSums` re-sums every owner with a B allocation                                                                                                                                                                                                |
| `MovementRepository`         | `insertMovement`, `updateMovement`                   | One movement and its allocations (update deletes them, writes the row, rewrites them; one transaction)                                                                                                                                                     |
|                              | `confirm`                                            | One movement's `is_tentative`                                                                                                                                                                                                                              |
|                              | `setParent`                                          | One movement's `parent_id`                                                                                                                                                                                                                                 |
|                              | `deleteMovement`, `deleteManyMovements`              | Movements and their allocations                                                                                                                                                                                                                            |
| `CompoundMovementRepository` | `insert`, `update`, `delete`                         | One compound (delete unlinks children, `ON DELETE SET NULL`). `create` (the service) writes it, then its children's `parent_id`, then `recheckChildCount`. `saveEdit` clears the `parent_id` of those that leave, updates it, adds the rest, and re-counts |
| `PeriodicMovementRepository` | `insert`, `update`                                   | One periodic movement and its allocations (update deletes them, writes the row, rewrites them), then `recheckAllocations`                                                                                                                                  |
|                              | `setActive`, `setCursor`                             | One column or pair of one periodic movement                                                                                                                                                                                                                |
|                              | `setTags`                                            | Its tag links: deletes and rewrites them                                                                                                                                                                                                                   |
|                              | `delete`                                             | Its tag links, allocations and row                                                                                                                                                                                                                         |
| `TagRepository`              | `insertTag`, `updateTag`, `deleteTag`                | One tag                                                                                                                                                                                                                                                    |
|                              | `addTagToMovement`, `removeTagFromMovement`          | One movement–tag link                                                                                                                                                                                                                                      |
|                              | `setTagsForMovement`                                 | A movement's tag links: deletes and rewrites them (one transaction)                                                                                                                                                                                        |
| `TransferRepository`         | `insert`, `delete`                                   | One transfer                                                                                                                                                                                                                                               |
| `ImportExportService`        | `commitImport` (`moveStartsBack`)                    | The target account's and its used envelopes' `creation_date`, moved back before the movements are written                                                                                                                                                  |
| `PeriodSummaryRepository`    | `insert`, `update`, `delete`                         | One summary (`PeriodSummaryService.upsert` picks insert or update)                                                                                                                                                                                         |
|                              | `markLaterDirty`                                     | Every later summary of an account or envelope: `dirty_state` (bulk)                                                                                                                                                                                        |
|                              | `stampEnvelopeSnapshot`                              | One envelope's summary for one month: budget and savings cap                                                                                                                                                                                               |
|                              | `deleteAllForEnvelope`                               | Every summary of an envelope (bulk)                                                                                                                                                                                                                        |
| `DatabaseService`            | `ensureSchema` (every start)                         | The bootstrap rows, in one transaction: default account, its `Unassigned` envelope (both created today), `Uncategorized` category, the `defaults` row; version                                                                                             |
|                              | `restore`                                            | Every table: deletes all rows, copies the backup's in (the `guard_delete_*` triggers dropped meanwhile)                                                                                                                                                    |
|                              | `dropAllTables`                                      | Drops every table (one transaction)                                                                                                                                                                                                                        |

**Cascades:** deleting an account deletes its envelopes, compounds, periodic movements, transfers
and summaries (its movements have no cascade, so the delete fails while it has any). Deleting an
envelope is refused while anything links to it (`ENVELOPE_IN_USE`, 2026-12-07); one that goes takes
its summaries and clears `overflows_to` pointing at it. Deleting a movement deletes its allocations and tag links; a periodic
movement with instances can't be deleted (`template_id` is `NO ACTION`); a compound clears `parent_id` on its movements; a tag deletes its links.

## Gaps in today's code

Where today's code doesn't check what it should (first listed 2026-11-22, revised 2026-11-24; tracked in `known-issues.md`). Fixed 2026-12-07: periodic movements changing account
(as movements, envelopes and compounds: `FIELD_FINAL` in the service and a trigger), and periodic
movement envelopes from another account.

- **The tentative suffix** is checked for confirmed movements (any earlier month, 2026-12-07; before,
  only the previous one), not for a tentative written before a confirmed month (a periodic catch-up
  after confirmed movements were booked): refusing those would stop the generation. Movements:
  envelopes from another account, update's missing checks (category, existence, the suffix on a date
  change): fixed 2026-12-07.

# Rules

The rules the stored data must keep: what they are, not how they're enforced. How each is checked,
and what to watch for while working on the code, is in [rules-enforcement.md](rules-enforcement.md).

- **[Rules by entity](#rules-by-entity):** each entity's fields with their rules, like a SQL table
  definition, then the rules that span several fields under _General_.
- **[Rules inventory](#rules-inventory):** every code once, with the rule it stands for. A reference
  sheet. Generic rules count once: "an envelope must have a name" and "a movement must have an
  amount" are both `FIELD_REQUIRED`.

Built 2026-11-25 as `invariants-v3.md` from v2 and v1 (deleted 2026-12-07; in git history, commit
`b7e2adc`); renamed 2026-12-03. Every code here is in `error-codes.ts` since 2026-12-07; _From
today's codes_ records what the old codes became.

## Integrity, not intent

The test for whether something is a rule: it checks that nothing breaks, not that the data makes
sense. A rule guards what would break the app or make the data inconsistent (a name that's empty,
allocations that don't add up to the amount, an envelope pointing at another account's envelope). If
the user wants something odd that breaks nothing, it's allowed, with at most a warning in the
frontend.

- A compound's owner month on a month with none of its children: odd, breaks nothing. Allowed.
- An account with a negative starting balance: an indebted account. Allowed.
- A date in the future: nothing compares dates with today; they only filter and group. Allowed.

Weigh it hardest when the check would be expensive. (Agreed 2026-11-24 as "rules enforce syntactic
structure, not semantic meaning"; renamed 2026-11-25. Why: `DEC-17`.)

## Rules by entity

**Notation** besides the tags below: _optional_ means it can be null; **(proposed)** comes from the
period summaries rework (`period-summaries.md`); **(new)** was noticed while writing v2,
to review; ~~struck out~~ is deprecated or to be removed. _On delete_ lines describe what happens, not
rules. Booleans are NOT NULL and default to false in the database (decided 2026-11-28), so a write
can leave them out; except `isPositive`, which gets no default, and `active`, which defaults to
true. In TypeScript the domain types keep them required and `from()` fills in the defaults.

### Account

- `name`: NOT NULL, NOT EMPTY, UNIQUE.
- `description`: optional.
- `startingBalance`: NOT NULL, whole cents (any sign), FINAL.
- `creationDate`: NOT NULL, a valid date (implemented 2026-12-07; required on create, editable).
- `isDefault`: not stored; read from [Defaults](#defaults) (`DEC-20`).

**General:**

- **Its balance at the end of each month matches the bank's** (no code, can't be checked): an account
  mirrors a real one. The app has no access to the bank, so it's up to the user to compare them; what
  the app must guarantee is that nothing it does on its own breaks it (`DEC-5`).
- `DEFAULT_MISSING`: exactly one default account (held in _Defaults_).
- `DEFAULT_DELETE`: the default account can't be deleted.
- `DEFAULT_MISSING`: every account has exactly one default envelope (see _Envelope_).
- `SPLIT_SUM_MISMATCH(startingBalance, envelopes' startingBalance)` (was
  `ACCOUNT_STARTING_BALANCE_MISMATCH`). Checked when the account is created together with its
  envelopes (`DEC-22`; the first envelope is its default; without envelopes, one default envelope
  `Unassigned` takes the whole starting balance). Starting balances are FINAL, later envelopes start
  at 0, and a merge moves the starting balance along, so nothing else can break it.
- `DATE_BEFORE_START(creationDate)`: the creation date can't move past its envelopes' creation dates.
  They bound everything dated in them (every movement, transfer and periodic movement has an
  envelope), so it can't move past its earliest movement, transfer or periodic first instance either.
  Moving it earlier is always allowed. Importing movements dated before it moves it back to the
  earliest one (2026-12-07).
- _On delete:_ everything it owns is deleted. (Today its movements block the delete:
  `known-issues.md`, KI-11.)

### Defaults

One row, holding the app-wide defaults (`DEC-20`).

- `id`: always 1 (so there's only one row).
- `accountId`: NOT NULL, → Account.
- `categoryId`: NOT NULL, → Category.

**General:**

- `DEFAULT_MISSING`: the row can't be deleted.
- `DEFAULT_DELETE`: the account and category it names can't be deleted.

### Envelope

- `accountId`: NOT NULL, → Account, FINAL.
- `name`: NOT NULL, NOT EMPTY.
- `isDefault`: NOT NULL, boolean.
- `startingBalance`: NOT NULL, whole cents, FINAL.
- `budgetCents`: optional, whole cents, `≥ 0`.
- `maxSavingsCents`: optional, whole cents, `≥ 0`.
- `overflowsTo`: optional, → Envelope in its account.
- `creationDate`: NOT NULL, a valid date, `DATE_BEFORE_START` (not before its account's; the same
  day is fine).

**General:**

- `UNIQUE(accountId, name)`: unique per account (decided 2026-11-28).
- `DEFAULT_MISSING`: exactly one default per account.
- `DEFAULT_DELETE`: the default can't be deleted.
- `ENVELOPE_OVERFLOWS_TO_SELF(overflowsTo)`.
- `ENVELOPE_DEFAULT_CAN_OVERFLOW(isDefault, maxSavingsCents, overflowsTo)` (merges
  `ENVELOPE_DEFAULT_HAS_SAVINGS_CAP` and `ENVELOPE_DEFAULT_HAS_OVERFLOW_TARGET`, 2026-11-28).
- `ENVELOPE_STARTING_BALANCE_NOT_ZERO(startingBalance)`: an envelope created on its own (not with
  its account) starts at 0, whatever its creation date. Checked on create only (FINAL after).
- `DATE_BEFORE_START(creationDate)`: the creation date can't move past its earliest movement,
  transfer or periodic movement's first instance. Moving it earlier is allowed, down to its
  account's. Importing movements dated before it moves it back to the earliest one it gets.
- `ENVELOPE_IN_USE`: an envelope can't be deleted while any movement, periodic movement or
  transfer links to it (`DEC-23`). The database
  refuses it through the foreign keys. Delete stays offered to the frontend, for an envelope created
  by mistake (nothing links to it yet); one in use is merged instead. Built 2026-12-07 (a trigger
  gives the code).
- `ENVELOPE_MERGE_INTO_SELF`: an envelope can't be merged into itself (2026-12-03).
- **Merge** (`DEC-23`): what it does is in
  `functional-overview.md` (_Envelope_) and `technical-reference.md` (_Envelope merge_). The rules
  it involves: it's the one write allowed to change B's FINAL `startingBalance`; it's refused by
  `DEFAULT_DELETE` (A is the default), `ENVELOPE_MERGE_INTO_SELF`, `REFERENCE_CROSS_ACCOUNT` and
  `DATE_BEFORE_START` (B created after A).

### Category

- `name`: NOT NULL, NOT EMPTY, UNIQUE.
- `color`: optional.
- `emoji`: optional.
- ~~`envelopeId`~~: removed 2026-12-07 (`DEC-37`).
- `isDefault`: not stored; read from [Defaults](#defaults) (`DEC-20`).
- `movementCount`: not stored; counted when categories are listed.

**General:**

- `DEFAULT_MISSING`: exactly one default category (held in _Defaults_).
- `DEFAULT_DELETE`: the default category can't be deleted.
- _On delete:_ its movements move to the default category.

### Tag

- `type`: NOT NULL, NOT EMPTY.
- `name`: NOT NULL, NOT EMPTY.
- `color`: NOT NULL, NOT EMPTY.

**General:**

- `UNIQUE(type, name)`.
- _On delete:_ its links to movements and periodic movements are deleted.

### Movement

- `accountId`: NOT NULL, → Account, FINAL.
- `name`: NOT NULL, NOT EMPTY.
- `concept`: optional.
- `quantityCents`: NOT NULL, whole cents, `> 0`.
- `isPositive`: NOT NULL, boolean.
- `date`: NOT NULL, a valid date, `DATE_BEFORE_START` (its account's and envelopes' creation dates).
- `categoryId`: NOT NULL, → Category.
- `envelopeIdMap` (its allocations, one amount per envelope): NOT EMPTY. Each envelope → Envelope in
  its account; each amount whole cents, `> 0`.
- `additionalNotes`: optional.
- `templateId`: optional, → PeriodicMovement, FINAL.
- `isTentative`: NOT NULL, boolean, `MOVEMENT_NOT_TENTATIVE`.
- `isAnomalous`: NOT NULL, boolean.
- `parentId`: optional, → CompoundMovement in its account, `COMPOUND_CHILD_ALREADY_PARENTED`.
- `tags`: any number, each → Tag.

**General:**

- `SPLIT_SUM_MISMATCH(envelopeIdMap, quantityCents)`.
- `MOVEMENT_TENTATIVE_NOT_LAST(isTentative, date)` (was `MOVEMENT_PREVIOUS_MONTH_TENTATIVE`).
- `COMPOUND_CHILD_SPLIT(parentId, envelopeIdMap)`.
- `COMPOUND_CHILD_PERIODIC(parentId, templateId)`.
- `COMPOUND_CHILD_TENTATIVE(parentId, isTentative)`.

### Compound movement

- `accountId`: NOT NULL, → Account, FINAL.
- `name`: NOT NULL, NOT EMPTY.
- `isCancelable`: NOT NULL, boolean.
- `ownerMonth`: optional, `'yearly'` or a `YearMonth` (year `≥ 1970`, month `0–11`; one field since
  2026-12-07, so it can't be half set, nor yearly and a month at once).
- `isAnomalous`: NOT NULL, boolean.
- `notes`: optional.

**General:**

- `COMPOUND_TOO_FEW_CHILDREN`. Dropping below two dissolves it instead.
- `COMPOUND_CANCELABLE_MULTI_ENVELOPE(isCancelable, children's envelopes)`.
- `COMPOUND_ANOMALY_CHILD_CONFLICT(isAnomalous, children's isAnomalous)`.

### Periodic movement

- `accountId`: NOT NULL, → Account, FINAL.
- `name`: NOT NULL, NOT EMPTY, UNIQUE.
- `concept`: optional.
- `quantityCents`: NOT NULL, whole cents, `> 0`.
- `isPositive`: NOT NULL, boolean.
- `dayOfMonth`: NOT NULL, `1–31`.
- `categoryId`: NOT NULL, → Category.
- `envelopeIdMap`: as for a movement: NOT EMPTY; each envelope → Envelope in its account; each
  amount whole cents, `> 0`.
- `additionalNotes`: optional.
- `active`: NOT NULL, boolean.
- `startMonth`: NOT NULL, a `YearMonth` (year `≥ 1970`, month `0–11`), `DATE_BEFORE_START` (its first instance: the start month on its
  `dayOfMonth`, clamped to the month's last day; not before its account's and envelopes' creation
  dates, 2026-12-07). Otherwise the generation would create an instance the movement's own
  `DATE_BEFORE_START` refuses. Not after the current month (`FIELD_INVALID`, 2026-12-29): receiving or
  skipping this month's instance would leave the cursor before the start. Once created, the user can't
  change it: the form only shows it, though the backend allows it, since nothing breaks.
- `lastCreatedMonth` (the cursor): optional, a `YearMonth` (year `≥ 1970`, month `0–11`).
- `tags`: any number, each → Tag.

**General:**

- `SPLIT_SUM_MISMATCH(envelopeIdMap, quantityCents)`.
- `PERIODIC_DELETE_HAS_INSTANCES`.
- `PERIODIC_ALREADY_INSTANTIATED`.
- `PERIODIC_DATE_FUTURE` (2026-11-28, agreed 2026-12-06): an instance created by hand can be dated any day of
  the current month, future days included, but not in a later month (that would move the cursor
  ahead).

### Transfer

Never edited, only created and deleted: every field is FINAL.

- `accountId`: NOT NULL, → Account.
- `fromEnvelopeId`: NOT NULL, → Envelope in its account.
- `toEnvelopeId`: NOT NULL, → Envelope in its account.
- `quantityCents`: NOT NULL, whole cents, `> 0`.
- `date`: NOT NULL, a valid date, `DATE_BEFORE_START` (both envelopes' creation dates).
- `isAuto`: NOT NULL, boolean (created by an overflow redirect).
- `notes`: optional.

**General:**

- `TRANSFER_SAME_ENVELOPE(fromEnvelopeId, toEnvelopeId)`.

### Period summary

- `accountId`: NOT NULL, → Account, FINAL.
- `envelopeId`: optional (null: the account-level summary), → Envelope in its account, FINAL.
- `accountName`: NOT NULL.
- `envelopeName`: optional.
- `year`: NOT NULL, integer, `≥ 1970`, FINAL.
- `month`: NOT NULL, `0–11`, FINAL.
- `cashFlowCents`: NOT NULL, whole cents.
- `totalIncomeCents`: NOT NULL, whole cents, `≥ 0`.
- `totalExpenseCents`: NOT NULL, whole cents, `≥ 0`.
- `avgExpenseCents`: NOT NULL, whole cents, `≥ 0`.
- `avgIncomeCents`: NOT NULL, whole cents, `≥ 0`.
- `avgMovementAmountCents`: NOT NULL, whole cents, `≥ 0`.
- `movementCount`: NOT NULL, integer, `≥ 0`.
- `incomeCount`: NOT NULL, integer, between 0 and `movementCount`: the positive ones.
- `endingBalanceCents`: NOT NULL, whole cents.
- `netTransfersCents`: NOT NULL, whole cents.
- `transfersInCents`, `transfersOutCents`, `avgTransferInCents`, `avgTransferOutCents`,
  `avgTransferAmountCents`: NOT NULL, whole cents, `≥ 0`.
- `transferCount`: NOT NULL, integer, `≥ 0`.
- `transferInCount`: NOT NULL, integer, between 0 and `transferCount`: the incoming ones.
- `budgetCents`: optional, whole cents, (new) `≥ 0`.
- `maxSavingsCents`: optional, whole cents, (new) `≥ 0`.
- `notes`: optional. The only field the user edits.
- `dirtyState`: NOT NULL, one of `CLEAN`, `MODIFIED`, `DIRTY`.
- `tentative`: NOT NULL, boolean.
- `summaryWithoutAnomalies`, `summaryCompoundAdjusted`, `summaryCompoundAdjustedWithoutAnomalies`
  (the statistics mirrors): optional; each holds the eight values from `cashFlowCents` to
  `incomeCount`, with the same rules.

**General:**

- `UNIQUE(accountId, envelopeId, year, month)` (a null `envelopeId` counts as a value).
- (new) `FIELDS_INCOMPLETE(envelopeId, envelopeName)`.
- (new) `FIELDS_INCOMPLETE` for each mirror: stored as eight columns, all set or all null.
- (new) `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID(envelopeId, netTransfersCents, budgetCents,
maxSavingsCents)`.
- (proposed) Every account and envelope has a summary for every month from its creation date to the
  current month. Not a rule on a write (it depends on today's date): a duty at startup and creation.
- Its values follow from the movements and transfers: [period-summaries.md](period-summaries.md), _Derived values_.
- This whole section depends on the period summaries rework, which may stop storing summaries
  (`period-summaries.md`, _Rework ideas_, _Rules to settle_).

## Rules inventory

**Tag** is how the rule appears in _Rules by entity_; where it's just the code, the code is written
there, with the fields it involves in brackets when it spans several.

**Fault** is who the error blames (decided 2026-12-06; moved from `logging.md`, which keeps what each
fault means and how it's shown and logged, _Fault_): `user` (a valid request the data refuses; the
user can fix it), `frontend` (a request the frontend shouldn't have sent: it had what it needed to
prevent it) or `backend` (the backend failed, or found its data in a state it shouldn't be in). When
in doubt, `frontend`. **\*** Accepted as that fault, but it depends on how the frontend is built
(what a screen has loaded, where an action is offered).

### Generic rules

| Tag                                                                                                            | Code                      | Rule                                                                                                                              | Fault      |
| -------------------------------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| NOT NULL, NOT EMPTY                                                                                            | `FIELD_REQUIRED`          | A NOT NULL field must be set. A NOT EMPTY one must also hold something: text other than spaces, a list with at least one item.    | `frontend` |
| A type or range: whole cents, integer, boolean, a valid date, `> 0`, `≥ 0`, `0–11`, `1–31`, `≥ 1970`, one of … | `FIELD_INVALID`           | A value must be of its field's type and within its range.                                                                         | `frontend` |
| `FIELDS_INCOMPLETE(a, b)`                                                                                      | `FIELDS_INCOMPLETE`       | Fields that go together must be all set or all null.                                                                              | `frontend` |
| → Entity                                                                                                       | `REFERENCE_INVALID`       | A reference must name an existing entity.                                                                                         | `frontend` |
| → Entity in its account                                                                                        | `REFERENCE_CROSS_ACCOUNT` | A reference must name an entity of the same account.                                                                              | `frontend` |
| UNIQUE, `UNIQUE(a, b)`                                                                                         | `DUPLICATE`               | No two rows may share the value (or the combination). The scope is given when it's narrower than the app.                         | `user`     |
| FINAL                                                                                                          | `FIELD_FINAL`             | Set at creation, never changed. `id` is FINAL everywhere and isn't listed.                                                        | `frontend` |
| `DEFAULT_MISSING`                                                                                              | `DEFAULT_MISSING`         | Where there must be a default (one account, one category, one envelope per account), there must be exactly one.                   | `backend`  |
| `DEFAULT_DELETE`                                                                                               | `DEFAULT_DELETE`          | A default can't be deleted (another one has to become the default first).                                                         | `frontend` |
| `SPLIT_SUM_MISMATCH(parts, total)`                                                                             | `SPLIT_SUM_MISMATCH`      | Something split in parts: the parts must add up to the total.                                                                     | `frontend` |
| `DATE_BEFORE_START`                                                                                            | `DATE_BEFORE_START`       | Nothing may be dated before the creation date of the account or envelope it belongs to (a periodic movement: its first instance). | `frontend` |
| (none: every request)                                                                                          | `NOT_FOUND`               | The entity a request acts on (its id argument) must exist.                                                                        | `frontend` |

### Entity rules

| Code                                                                    | Rule                                                                                                                             | Fault                           |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `ENVELOPE_STARTING_BALANCE_NOT_ZERO`                                    | An envelope created on its own (not with its account) must start at 0.                                                           | `frontend`                      |
| `ENVELOPE_OVERFLOWS_TO_SELF`                                            | An envelope must not overflow into itself.                                                                                       | `frontend`                      |
| `ENVELOPE_DEFAULT_CAN_OVERFLOW`                                         | A default envelope must not have a savings cap or an overflow target (it never overflows).                                       | `frontend`                      |
| `ENVELOPE_IN_USE`                                                       | An envelope must not be deleted while a movement, periodic movement or transfer links to it (merge it instead).                  | `user`                          |
| `ENVELOPE_MERGE_INTO_SELF`                                              | An envelope must not be merged into itself.                                                                                      | `frontend`                      |
| `MOVEMENT_NOT_TENTATIVE`                                                | `isTentative` may only go from true to false: only a tentative movement can be confirmed, and a confirmed one never goes back.   | `frontend`                      |
| `MOVEMENT_TENTATIVE_NOT_LAST` (was `MOVEMENT_PREVIOUS_MONTH_TENTATIVE`) | Tentative movements must form a suffix per account: no confirmed movement may come after a month that still has a tentative one. | `user`\*                        |
| `COMPOUND_CHILD_ALREADY_PARENTED`                                       | A movement's compound may only change from none to one or back, never straight from one compound to another.                     | `frontend`                      |
| `COMPOUND_CHILD_SPLIT`                                                  | A movement in a compound must have exactly one allocation.                                                                       | `frontend`                      |
| `COMPOUND_CHILD_PERIODIC`                                               | A movement in a compound must not be a periodic instance.                                                                        | `frontend`                      |
| `COMPOUND_CHILD_TENTATIVE`                                              | A movement in a compound must not be tentative.                                                                                  | `frontend`                      |
| `COMPOUND_TOO_FEW_CHILDREN`                                             | A compound must have at least two children.                                                                                      | `frontend`                      |
| `COMPOUND_CANCELABLE_MULTI_ENVELOPE`                                    | A cancelable compound's children must all share one envelope.                                                                    | `frontend`                      |
| `COMPOUND_ANOMALY_CHILD_CONFLICT`                                       | Every child of an anomalous compound must be anomalous.                                                                          | `frontend`                      |
| `PERIODIC_DELETE_HAS_INSTANCES`                                         | A periodic movement with existing instances must not be deleted.                                                                 | `user`\*                        |
| `PERIODIC_ALREADY_INSTANTIATED`                                         | This month's instance must not be created early, or skipped, once it already exists.                                             | `frontend`                      |
| `PERIODIC_DATE_FUTURE`                                                  | An instance created by hand must not be dated after the current month.                                                           | `frontend`. Switched 2026-12-07 |
| `TRANSFER_SAME_ENVELOPE`                                                | A transfer's two envelopes must be different.                                                                                    | `frontend`                      |
| (new) `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`                             | An account-level summary (no envelope) must have net transfers of 0 and no budget or savings cap.                                | `backend`                       |

### Codes that aren't rules on the stored data

| Code                           | Meaning                                                                                                                      | Fault      |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `COMPOUND_CHILD_NOT_MEMBER`    | Removing a movement from a compound it isn't in. Nothing to store: it would change nothing.                                  | `frontend` |
| `ID_INVALID`                   | A request got an id that isn't a positive integer (`null` is the only "no id"). A bug in the caller: the shape of a request. | `frontend` |
| `EXPORT_CONTAINS_TENTATIVE`    | An export can't hold tentative movements.                                                                                    | `user`     |
| `IMPORT_ACCOUNT_HAS_TENTATIVE` | An import can't go into an account with tentative movements.                                                                 | `user`     |
| `IMPORT_MISSING_COLUMNS`       | An imported CSV must have every required column.                                                                             | `user`     |
| `RESTORE_INVALID_FILE`         | A restore file must be one of our databases.                                                                                 | `user`     |
| `BACKUP_FAILED`                | The backup couldn't be written.                                                                                              | `backend`  |
| `INTEGRITY_CHECK_FAILED`       | A computation found data it shouldn't have (the movements a summary is built from). A check on code.                         | `backend`  |
| `CONSTRAINT_VIOLATION`         | SQLite refused a write and we couldn't map it to a code.                                                                     | `backend`  |
| `UNKNOWN`                      | Anything unexpected.                                                                                                         | `backend`  |

### Deprecated

| Code                                                                               | Why                                                                                                   |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| ~~`DATE_IN_FUTURE`~~ (`MOVEMENT_DATE_FUTURE`, the cursor's "not after this year")  | Intent, not integrity: nothing compares dates with today (2026-11-25).                                |
| ~~`COMPOUND_OWNER_MONTH_INVALID`~~                                                 | The owner month on a month with none of its children breaks nothing (2026-11-24).                     |
| ~~`PERIODSUMMARY_PERIOD_EMPTY`~~                                                   | Replaced by the period summaries rework (a summary for every month).                                  |
| ~~`ENVELOPE_UPDATE_DEFAULT`~~                                                      | What's left of it is covered by `FIELD_FINAL`, the default rules and `ENVELOPE_DEFAULT_CAN_OVERFLOW`. |
| ~~`ENVELOPE_DEFAULT_HAS_SAVINGS_CAP`~~, ~~`ENVELOPE_DEFAULT_HAS_OVERFLOW_TARGET`~~ | Merged into `ENVELOPE_DEFAULT_CAN_OVERFLOW` (2026-11-28).                                             |
| ~~`ACCOUNT_STARTING_BALANCE_MISMATCH`~~                                            | It's `SPLIT_SUM_MISMATCH` (2026-11-28).                                                               |
| ~~`MOVEMENT_ID_INVALID`~~                                                          | Becomes the generic `ID_INVALID` (decided 2026-12-06).                                                |

### From today's codes

Every code in `shared/error-codes.ts` before the switch and what it becomes (2026-11-28), for the
switch in the code (done 2026-12-07); _Switched_ marks the ones done, gone from
`error-codes.ts`. Where a code covers two cases, both are given ("missing" is no value; "names none" is a value
that matches no row).

| Today's code                        | v3 code (entity.field)                                                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MOVEMENT_NAME_REQUIRED`            | `FIELD_REQUIRED` (Movement.name). Switched 2026-12-07                                                                                                         |
| `MOVEMENT_AMOUNT_INVALID`           | `FIELD_INVALID` (Movement.quantityCents). Switched 2026-12-07                                                                                                 |
| `MOVEMENT_DATE_INVALID`             | `FIELD_INVALID` (Movement.date; also thrown for compound children and periodic instances). Switched 2026-12-07                                                |
| `MOVEMENT_CATEGORY_REQUIRED`        | missing: `FIELD_REQUIRED`; names none: `REFERENCE_INVALID` (Movement.categoryId). Switched 2026-12-07                                                         |
| `MOVEMENT_ENVELOPE_REQUIRED`        | `FIELD_REQUIRED` (Movement.envelopeIdMap, empty). Switched 2026-12-07                                                                                         |
| `MOVEMENT_SPLIT_AMOUNT_INVALID`     | `FIELD_INVALID` (Movement.envelopeIdMap, an amount). Switched 2026-12-07                                                                                      |
| `MOVEMENT_SPLIT_ENVELOPE_INVALID`   | names none: `REFERENCE_INVALID`; another account's: `REFERENCE_CROSS_ACCOUNT` (Movement.envelopeIdMap). Switched 2026-12-07                                   |
| `MOVEMENT_SPLIT_SUM_MISMATCH`       | `SPLIT_SUM_MISMATCH` (Movement). Switched 2026-12-07                                                                                                          |
| `MOVEMENT_ID_INVALID`               | `ID_INVALID`. Switched 2026-12-07                                                                                                                             |
| `MOVEMENT_PREVIOUS_MONTH_TENTATIVE` | `MOVEMENT_TENTATIVE_NOT_LAST` (checking the whole rule). Switched 2026-12-07                                                                                  |
| `MOVEMENT_NOT_FOUND`                | `NOT_FOUND` (Movement). Switched 2026-12-07                                                                                                                   |
| `PERIODIC_NAME_REQUIRED`            | `FIELD_REQUIRED` (PeriodicMovement.name). Switched 2026-12-07                                                                                                 |
| `PERIODIC_NAME_DUPLICATE`           | `DUPLICATE` (PeriodicMovement.name). Switched 2026-12-07                                                                                                      |
| `PERIODIC_AMOUNT_INVALID`           | `FIELD_INVALID` (PeriodicMovement.quantityCents). Switched 2026-12-07                                                                                         |
| `PERIODIC_DAY_INVALID`              | `FIELD_INVALID` (PeriodicMovement.dayOfMonth). Switched 2026-12-07                                                                                            |
| `PERIODIC_ACCOUNT_REQUIRED`         | missing: `FIELD_REQUIRED`; names none: `REFERENCE_INVALID` (PeriodicMovement.accountId). Switched 2026-12-07                                                  |
| `PERIODIC_CATEGORY_REQUIRED`        | missing: `FIELD_REQUIRED`; names none: `REFERENCE_INVALID` (PeriodicMovement.categoryId). Switched 2026-12-07                                                 |
| `PERIODIC_ENVELOPE_REQUIRED`        | empty: `FIELD_REQUIRED`; names none: `REFERENCE_INVALID`; another account's: `REFERENCE_CROSS_ACCOUNT` (PeriodicMovement.envelopeIdMap). Switched 2026-12-07  |
| `PERIODIC_NOT_FOUND`                | `NOT_FOUND` (PeriodicMovement). Switched 2026-12-07                                                                                                           |
| `PERIODIC_DATE_FUTURE`              | Same code; now "after the current month", not "after now"                                                                                                     |
| `COMPOUND_NAME_REQUIRED`            | `FIELD_REQUIRED` (CompoundMovement.name). Switched 2026-12-07                                                                                                 |
| `COMPOUND_NOT_FOUND`                | `NOT_FOUND` (CompoundMovement). Switched 2026-12-07                                                                                                           |
| `COMPOUND_CROSS_ACCOUNT`            | `REFERENCE_CROSS_ACCOUNT` (Movement.parentId). Switched 2026-12-07                                                                                            |
| `COMPOUND_OWNER_MONTH_INVALID`      | half set: `FIELDS_INCOMPLETE` until 2026-12-07, then impossible (`ownerMonth` is one `YearMonth`); not a child's month: no longer a rule. Switched 2026-12-07 |
| `CATEGORY_NAME_REQUIRED`            | `FIELD_REQUIRED` (Category.name). Switched 2026-12-07                                                                                                         |
| `CATEGORY_DELETE_DEFAULT`           | `DEFAULT_DELETE` (Category). Switched 2026-12-07                                                                                                              |
| `CATEGORY_NO_DEFAULT`               | `DEFAULT_MISSING` (Category). Switched 2026-12-07                                                                                                             |
| `CATEGORY_NOT_FOUND`                | `NOT_FOUND` (Category). Switched 2026-12-07                                                                                                                   |
| `ACCOUNT_NAME_REQUIRED`             | `FIELD_REQUIRED` (Account.name). Switched 2026-12-07                                                                                                          |
| `ACCOUNT_DELETE_DEFAULT`            | `DEFAULT_DELETE` (Account). Switched 2026-12-07                                                                                                               |
| `ACCOUNT_NOT_FOUND`                 | `NOT_FOUND` (Account). Switched 2026-12-07                                                                                                                    |
| `ENVELOPE_NAME_REQUIRED`            | `FIELD_REQUIRED` (Envelope.name). Switched 2026-12-07                                                                                                         |
| `ENVELOPE_ACCOUNT_REQUIRED`         | missing: `FIELD_REQUIRED`; names none: `REFERENCE_INVALID` (Envelope.accountId). Switched 2026-12-07                                                          |
| `ENVELOPE_UPDATE_DEFAULT`           | Split: `FIELD_FINAL` (Envelope.accountId, startingBalance) and `ENVELOPE_DEFAULT_CAN_OVERFLOW` (overflowsTo); the name is editable now. Switched 2026-12-07   |
| `ENVELOPE_DELETE_DEFAULT`           | `DEFAULT_DELETE` (Envelope). Switched 2026-12-07                                                                                                              |
| `ENVELOPE_ACCOUNT_NO_DEFAULT`       | `DEFAULT_MISSING` (Envelope, with the account). Switched 2026-12-07                                                                                           |
| `ENVELOPE_NOT_FOUND`                | `NOT_FOUND` (Envelope). Switched 2026-12-07                                                                                                                   |
| `ENVELOPE_BUDGET_NEGATIVE`          | `FIELD_INVALID` (Envelope.budgetCents). Switched 2026-12-07                                                                                                   |
| `ENVELOPE_MAXSAVINGS_NEGATIVE`      | `FIELD_INVALID` (Envelope.maxSavingsCents). Switched 2026-12-07                                                                                               |
| `TRANSFER_AMOUNT_INVALID`           | `FIELD_INVALID` (Transfer.quantityCents). Switched 2026-12-07                                                                                                 |
| `TRANSFER_CROSS_ACCOUNT`            | `REFERENCE_CROSS_ACCOUNT` (Transfer.fromEnvelopeId or toEnvelopeId). Switched 2026-12-07                                                                      |
| `TRANSFER_DATE_INVALID`             | `FIELD_INVALID` (Transfer.date). Switched 2026-12-07                                                                                                          |
| `TRANSFER_NOT_FOUND`                | `NOT_FOUND` (Transfer). Switched 2026-12-07                                                                                                                   |
| `PERIODSUMMARY_NOT_FOUND`           | `NOT_FOUND` (PeriodSummary)                                                                                                                                   |
| `PERIODSUMMARY_ALREADY_EXISTS`      | `DUPLICATE` (PeriodSummary: accountId, envelopeId, year, month)                                                                                               |
| `PERIODSUMMARY_PERIOD_EMPTY`        | Gone (_Deprecated_)                                                                                                                                           |
| `TAG_TYPE_REQUIRED`                 | `FIELD_REQUIRED` (Tag.type). Switched 2026-12-07                                                                                                              |
| `TAG_NAME_REQUIRED`                 | `FIELD_REQUIRED` (Tag.name). Switched 2026-12-07                                                                                                              |
| `TAG_NOT_FOUND`                     | `NOT_FOUND` (Tag). Switched 2026-12-07                                                                                                                        |

**Unchanged:** `MOVEMENT_NOT_TENTATIVE`, `PERIODIC_DELETE_HAS_INSTANCES`,
`PERIODIC_ALREADY_INSTANTIATED`, `COMPOUND_TOO_FEW_CHILDREN`, `COMPOUND_CHILD_SPLIT`,
`COMPOUND_CHILD_PERIODIC`, `COMPOUND_CHILD_TENTATIVE`, `COMPOUND_CHILD_ALREADY_PARENTED`,
`COMPOUND_CHILD_NOT_MEMBER`, `COMPOUND_CANCELABLE_MULTI_ENVELOPE`, `COMPOUND_ANOMALY_CHILD_CONFLICT`,
`ENVELOPE_OVERFLOWS_TO_SELF`, `TRANSFER_SAME_ENVELOPE`, `EXPORT_CONTAINS_TENTATIVE`,
`IMPORT_ACCOUNT_HAS_TENTATIVE`, `IMPORT_MISSING_COLUMNS`, `BACKUP_FAILED`, `RESTORE_INVALID_FILE`,
`CONSTRAINT_VIOLATION`, `INTEGRITY_CHECK_FAILED`, `UNKNOWN`.

**New in v3** (no code before): `FIELD_FINAL`, `FIELDS_INCOMPLETE`, `REFERENCE_INVALID` and
`REFERENCE_CROSS_ACCOUNT` beyond the cases above, `DATE_BEFORE_START` (added 2026-12-07),
`ENVELOPE_STARTING_BALANCE_NOT_ZERO`, `ENVELOPE_DEFAULT_CAN_OVERFLOW`, `ENVELOPE_IN_USE`,
`ENVELOPE_MERGE_INTO_SELF`,
`PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`.

## Open

- **Error details** (codes: generic families plus specific ones, agreed 2026-11-28): decided
  2026-12-06; each code's details and message are in `error-handling.md`, _Error details_.
- **`MOVEMENT_PREVIOUS_MONTH_TENTATIVE`** named the check done then (only the month right before).
  The check should cover the whole rule (no confirmed movement after any month with a tentative),
  and the code be renamed after it (e.g. `MOVEMENT_TENTATIVE_NOT_LAST`). Agreed 2026-11-28; done
  2026-12-07.
- **A `YearMonth` type** (agreed 2026-11-28, done 2026-12-07): the owner month, the start month and
  the cursor are one field each (`{ year, month }`), so their `FIELDS_INCOMPLETE` went. The database
  keeps two columns per field, with a named `CHECK` (`FIELD_INVALID`) that they're null together.
- **`ID_INVALID`** is kept, checked once where ids enter, in the IPC handlers (`DEC-39`).
- **The (new) rules:** the rest were approved 2026-12-06; the ones left are the period summary's,
  settled with the rework.
- **Period summary rules:** settled with the rework (`period-summaries.md`, _Rework ideas_, _Rules
  to settle_).

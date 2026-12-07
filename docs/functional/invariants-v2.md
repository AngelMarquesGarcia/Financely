# Rules by entity (v2, draft)

> Superseded (2026-12-03) by [rules.md](./rules.md) and [rules-enforcement.md](./rules-enforcement.md),
> which hold everything still relevant from here. Kept until the other docs are closed, then deleted.

A draft of the rules, one entity at a time: each field with its rules, then the entity's general rules
(those spanning fields or entities). It lists every rule, including the ones not checked anywhere
yet. Built 2026-11-24 from `electron/repository/schema.ts`, the types in `shared/domain.ts` and
[v1](./invariants-v1.md). Under review: the plan is to check that every rule in v1
maps onto one here ([what doesn't](#from-v1-what-doesnt-map-onto-fields)), then decide which
to keep and how, and which [grouped codes](#grouped-codes) to adopt. No codes here on purpose.

## Rules enforce syntactic structure, not semantic meaning

The test for whether something is a rule. A rule guards the data's **structure**: what would break
the app or make the data inconsistent (a name that's empty, allocations that don't add up to the
amount, an envelope pointing at another account's envelope, a chain of balances that doesn't
connect). It doesn't guard **meaning**: whether the data makes sense to a person. If the user wants
something odd that breaks nothing, it's allowed, with at most a warning in the frontend.

- A compound's owner month on a month with none of its children: odd, breaks nothing. Allowed.
- An account with a negative starting balance: an indebted account. Allowed.

Weigh it hardest when the check would be expensive: an expensive check for something that breaks
nothing is a cost with no benefit. (Agreed 2026-11-24. "Syntactic" is used loosely: well-formed and
consistent, as opposed to sensible.)

## Notation

- **NOT NULL:** always set. **NOT EMPTY:** a string with something other than spaces.
- **UNIQUE:** no two rows share it (the scope is given when it's narrower than the whole app).
- **FINAL:** set at creation, never changed afterwards. `id` is FINAL everywhere and isn't listed.
- **→ Entity:** must name an existing one.
- **Whole cents:** an integer number of cents. **Boolean:** 0 or 1 in the database.
- **(new):** not in v1: noticed while writing this, to review.
- **(proposed):** from the period summaries rework (creation dates, `period-summaries.md`).
- **(deprecated)**, struck out: kept for the record, with the reason.

## Account

- `name`: NOT NULL, NOT EMPTY, UNIQUE.
- `description`: optional.
- `isDefault`: boolean. Changes only through `setDefault`, which swaps it from the old default to
  the new.
- `startingBalance`: NOT NULL, whole cents, any sign (an indebted account is negative).
- `creationDate` (proposed): NOT NULL, a valid date. Can't move past the account's earliest movement
  or transfer.

**General:**

- Exactly one account is the default. It can't be deleted.
- Every account has exactly one default envelope.
- (proposed) The starting balances of the envelopes created with the account (same creation date)
  add up to the account's starting balance.
- Deleting an account deletes everything it owns. (Today its movements block the delete:
  `known-issues.md`.)

## Envelope

- `name`: NOT NULL, NOT EMPTY, UNIQUE across all accounts.
- `accountId`: NOT NULL, → Account, FINAL.
- `isDefault`: boolean. Changes only through `setDefault` (a swap within the account).
- `startingBalance`: NOT NULL, whole cents. (proposed) 0 unless the envelope was created with its
  account (same creation date).
- `budgetCents`: optional; whole cents, at least 0.
- `maxSavingsCents`: optional; whole cents, at least 0. Null on the default envelope.
- `overflowsTo`: optional; → Envelope in the same account, not itself. Null on the default envelope.
- `creationDate` (proposed): NOT NULL, a valid date, not before its account's. Can't move past the
  envelope's earliest movement or transfer.

**General:**

- One default per account; it can't be deleted.
- Deleting an envelope moves its allocations (movement and periodic) to the account's default
  envelope, merging amounts where a movement already has one there.

## Category

- `name`: NOT NULL, NOT EMPTY, UNIQUE.
- `color`: optional.
- `emoji`: optional.
- `envelopeId`: optional; → Envelope. Cleared if the envelope is deleted. (Open: what it's for. Only
  `angular_old`'s envelope form uses it, to group categories under an envelope; the backend never
  reads it.)
- `isDefault`: boolean. Changes only through `setDefault`.
- `movementCount`: not stored. Counted when categories are listed (`getAllCategories`).

**General:**

- Exactly one category is the default. It can't be deleted.
- Deleting a category moves its movements to the default category.

## Tag

- `type`: NOT NULL, NOT EMPTY.
- `name`: NOT NULL, NOT EMPTY.
- `color`: NOT NULL. (new) NOT EMPTY.
- `(type, name)`: UNIQUE.

**General:**

- Linked to movements and periodic movements, many to many. Deleting a tag deletes its links.

## Movement

- `accountId`: NOT NULL, → Account, FINAL.
- `name`: NOT NULL, NOT EMPTY.
- `concept`: optional.
- `quantityCents`: NOT NULL, whole cents, more than 0.
- `isPositive`: NOT NULL, boolean.
- `date`: NOT NULL, a valid date. (proposed) Not before its account's or its envelopes' creation
  date. (proposed) Not after the current month.
- `categoryId`: NOT NULL, → Category.
- `envelopeIdMap` (its allocations): at least one. Each → Envelope of the movement's account, at most
  one per envelope, whole cents more than 0. They add up to `quantityCents`.
- `additionalNotes`: optional.
- `templateId`: optional; → PeriodicMovement. FINAL.
- `isTentative`: boolean. Only changes from true to false (confirming).
- `isAnomalous`: boolean. True while its compound is anomalous.
- `parentId`: optional; → CompoundMovement in the same account. Changes only by adding it to a
  compound or removing it from one: never straight from one compound to another.
- Tags: any number of → Tag.

**General:**

- Tentative movements form a suffix per account: no confirmed movement comes after a month that
  still has a tentative one.
- A movement in a compound (`parentId` set) has exactly one allocation, no `templateId`, and isn't
  tentative.

## Compound movement

- `accountId`: NOT NULL, → Account, FINAL.
- `name`: NOT NULL, NOT EMPTY.
- `isCancelable`: boolean. If true, its children all share one envelope.
- `ownerYear`, `ownerMonth`: optional, set or unset together. `ownerMonth` 0–11; (new) `ownerYear` at
  least 1970. ~~One of its children's months~~ (deprecated: syntactic structure, not semantic
  meaning).
- `isAnomalous`: boolean. If true, every child is anomalous.
- `notes`: optional.

**General:**

- At least two children, all in its account. Dropping below two dissolves it.

## Periodic movement

- `accountId`: NOT NULL, → Account, FINAL.
- `name`: NOT NULL, NOT EMPTY, UNIQUE.
- `concept`: optional.
- `quantityCents`: NOT NULL, whole cents, more than 0.
- `isPositive`: NOT NULL, boolean.
- `dayOfMonth`: NOT NULL, 1–31.
- `categoryId`: NOT NULL, → Category.
- `envelopeIdMap`: as for a movement: at least one, each → Envelope of its account, whole cents more
  than 0, adding up to `quantityCents`.
- `additionalNotes`: optional.
- `active`: boolean.
- `startYear`: NOT NULL; (new) at least 1970. `startMonth`: NOT NULL, 0–11.
- `lastCreatedYear`, `lastCreatedMonth` (the cursor): optional, set or unset together. Month 0–11;
  year at least 1970 and not after the current year.
- Tags: any number of → Tag.

**General:**

- Can't be deleted while it has existing instances.
- This month's instance can't be created early or skipped if it already exists.
- An instance created by hand isn't dated in the future.

## Transfer

Never edited, only created and deleted: every field is FINAL.

- `fromEnvelopeId`, `toEnvelopeId`: NOT NULL, → Envelope in the transfer's account. Different from
  each other.
- `accountId`: NOT NULL, → Account.
- `quantityCents`: NOT NULL, whole cents, more than 0.
- `date`: NOT NULL, a valid date. (proposed) Not before either envelope's creation date.
- `isAuto`: boolean (created by an overflow redirect).
- `notes`: optional.

## Period summary

- `accountId`: NOT NULL, → Account, FINAL.
- `envelopeId`: optional (null: the account-level summary); → Envelope in its account. FINAL.
- `accountName`: NOT NULL. `envelopeName`: (new) set exactly when `envelopeId` is.
- `year`: NOT NULL, at least 1970, FINAL. `month`: NOT NULL, 0–11, FINAL.
- `(accountId, envelopeId, year, month)`: UNIQUE.
- `cashFlowCents`, `endingBalanceCents`: NOT NULL, whole cents, any sign.
- `totalIncomeCents`, `totalExpenseCents`, the three averages, `movementCount`: NOT NULL, at least 0.
- `netTransfersCents`: NOT NULL, any sign. (new) 0 on an account-level summary (transfers never touch
  an account's totals).
- `budgetCents`, `maxSavingsCents`: optional snapshots of the envelope's; (new) at least 0, null on an
  account-level summary.
- `notes`: optional. The only field the user edits.
- `dirtyState`: NOT NULL, one of `CLEAN`, `MODIFIED`, `DIRTY`.
- `tentative`: boolean.
- The three statistics mirrors (without anomalies, compound-adjusted, both): (new) each all set or all
  null, with the same rules as the main totals.

**General:**

- (proposed) Every account and envelope has a summary for every month from its creation date to the
  current month.
- ~~Exists only for a month with movements or transfers~~ (deprecated: replaced by the rework).
- Its values follow from the movements and transfers: `period-summaries.md`, _Derived
  values_.

## Grouped codes

Proposed 2026-11-24: broader codes, each covering a family of rules, with the field in the error
instead of in the code. "A code names a rule" becomes "a code and its field name a rule".

| Grouped code              | Meaning                                                                     | Details       | Replaces (examples)                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `FIELD_REQUIRED`          | A required field (NOT NULL, NOT EMPTY) is null or empty                     | field         | every `*_NAME_REQUIRED`, `TAG_TYPE_REQUIRED`; a `NOT NULL` failure                                                        |
| `FIELD_INVALID`           | A value is out of range or breaks a rule of its own field                   | field, reason | `*_AMOUNT_INVALID`, `*_DATE_INVALID`, `PERIODIC_DAY_INVALID`, `ENVELOPE_BUDGET_NEGATIVE`, the summary and cursor ranges   |
| `FIELDS_INCOMPLETE`       | Fields that go together have one set and the other null                     | fields        | `COMPOUND_OWNER_DATE_INVALID`, `PERIODIC_CURSOR_INCOMPLETE` (a pair set or unset together)                                |
| `REFERENCE_INVALID`       | A field points at an entity that doesn't exist (A.bId, no such B)           | field         | `*_ACCOUNT_REQUIRED`, `*_CATEGORY_REQUIRED`, `TRANSFER_INVALID_ENVELOPE`, `MOVEMENT_SPLIT_ENVELOPE_INVALID`               |
| `REFERENCE_CROSS_ACCOUNT` | A field points at an entity of another account (A.account ≠ B.account)      | field         | `MOVEMENT_ENVELOPE_CROSS_ACCOUNT`, `COMPOUND_CROSS_ACCOUNT`, `TRANSFER_CROSS_ACCOUNT`, `ENVELOPE_OVERFLOWS_CROSS_ACCOUNT` |
| `DUPLICATE`               | A value that must be unique is already taken (a 409)                        | fields        | `*_NAME_DUPLICATE`, `TAG_DUPLICATE`, `PERIODSUMMARY_ALREADY_EXISTS`                                                       |
| `FIELD_FINAL`             | An update changes a FINAL field                                             | field         | `ACCOUNT_CHANGE_NOT_ALLOWED`, the template lock, `ENVELOPE_UPDATE_DEFAULT`'s `isDefault` part                             |
| `DEFAULT_DELETE`          | Deleting a default                                                          | entity        | `ACCOUNT_DELETE_DEFAULT`, `ENVELOPE_DELETE_DEFAULT`, `CATEGORY_DELETE_DEFAULT`                                            |
| `DEFAULT_MISSING`         | Something that needs a default has none                                     | entity        | `ACCOUNT_DEFAULT_MISSING`, `ENVELOPE_ACCOUNT_NO_DEFAULT`, `CATEGORY_NO_DEFAULT`                                           |
| `SPLIT_SUM_MISMATCH`      | A split's parts don't add up to its total (a code of its own, not a family) | entity        | the movement's and periodic movement's sum codes                                                                          |
| `DATE_BEFORE_START`       | A date before its account starts                                            | field         | `MOVEMENT_DATE_BEFORE_START`, `TRANSFER_DATE_BEFORE_START`                                                                |
| `DATE_IN_FUTURE`          | A date after today where only past dates make sense                         | field         | `MOVEMENT_DATE_FUTURE`, `PERIODIC_DATE_FUTURE`                                                                            |
| `NOT_FOUND`               | The entity a request acts on (its id argument) doesn't exist                | entity, id    | every `*_NOT_FOUND`                                                                                                       |

`REFERENCE_INVALID` is about a field of the data (a movement's `categoryId` points at nothing);
`NOT_FOUND` is about the request itself (update movement 5, and there's no movement 5).

`FIELDS_INCOMPLETE` exists because a few pairs are stored as two columns: a compound's owner
month and year, the periodic cursor, the statistics mirrors. A `YearMonth` type (`{ year, month } |
null` in TypeScript, one column in SQLite such as `year * 12 + month`) would make a half-set pair
impossible and remove the rule. Open.

The field is written `Entity.field` (`PeriodicMovement.dayOfMonth`), the domain class and its
property: unambiguous across entities, and the frontend can map it to a form control. The rules that
stay specific are the ones no family covers: the compound's children rules, the tentative suffix,
the periodic generation rules, import, export and restore.

**How, three options:**

1. **Generic codes with details.** `AppErrorOptions` gains `details?: { field?: string; fields?:
string[]; entity?: string; reason?: string }`, carried over IPC with the failure. `new
AppError(AppErrorCode.FIELD_INVALID, { details: { field: 'PeriodicMovement.dayOfMonth', reason:
'between 1 and 31' } })`. The frontend picks a message by code and field. The message (logged)
   is built from the details.
2. **Specific codes, grouped by a table.** The codes stay as they are; `ERROR_GROUP: Record<AppErrorCode,
ErrorGroup>` maps each to its family, like `ERROR_SEVERITY` maps it to a severity. The frontend
   can handle a whole family at once, and a code still names one rule. No fewer codes, though.
3. **Both:** generic codes for the families SQLite reports by itself (below), specific codes for
   the rest.

**Why it fits the database:** SQLite's own errors already name the field, so `toFailure` could turn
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

The column names in the messages are the table's (`movements.quantity_cents`); a small map turns
them into `Movement.quantityCents`. Foreign keys are the weak spot: the service keeps its existence
checks where the user should see which reference failed.

## From v1: what doesn't map onto fields

Rules in v1 that don't fit the field-by-field shape above, to decide what to do with:

- **Derived values** (`D-CHAIN`, `D-AGGREGATES`, `D-REAL-MONEY`, `D-TRANSFERS`): how the summary
  engine computes the summary's values, not rules on a write. Linked from _Period summary_ above.
  Candidates to move into `period-summaries.md`.
- **Operation rules that aren't a FINAL field or a general rule above:** confirming only a tentative
  movement (here, `isTentative` only goes from true to false: the same rule from the data's side);
  a movement already in a compound can't join another (here, under `parentId`); only a member can be
  removed from a compound (nothing to store: removing a non-member changes nothing).
- **Not rules on stored data:** an export holds no tentative movements; an import goes into an
  account with no tentative movements; an imported CSV has every required column; a restore file is
  one of our databases. Preconditions of an operation: they stay as they are.
- **The not-found convention:** an update naming a movement that doesn't exist. Not a rule on the
  data but the general `*_NOT_FOUND` convention for a stale id (`error-handling.md`).
- **`INTEGRITY_CHECK_FAILED`** on the movements a summary is built from: a check on a computation.

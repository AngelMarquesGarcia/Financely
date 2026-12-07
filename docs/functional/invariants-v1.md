# Rules and invariants (v1)

> Superseded (2026-12-03) by [rules.md](./rules.md) and [rules-enforcement.md](./rules-enforcement.md),
> which hold everything still relevant from here. Kept until the other docs are closed, then deleted.

Every rule the stored data must keep, what code a broken rule throws, which entities it involves,
which writes can break it, where it's enforced today, whether the database could enforce it, and
where the rule comes from. Gathered 2026-11-22 from the code (`electron/services/`,
`electron/repository/schema.ts` and the indexes in `database.service.ts`) and the docs; revised
2026-11-24.

Which rules to have at all follows [_Rules enforce syntactic structure, not semantic
meaning_](./invariants-v2.md#rules-enforce-syntactic-structure-not-semantic-meaning). It's meant to drive how the rules are enforced ([below](#enforcing-them-open)): the checks are built
from this list, not the other way round. Each rule's code is the `AppErrorCode` thrown when it's
broken: a code names a rule (`logging.md`, _Error kinds_).

**Columns:**

- **Code:** the code thrown when the rule is broken.
- **Rule:** how the data must be.
- **Broken by:** the writes that could break it, so the ones that must check it.
- **Enforced in:** where it's checked today. _Schema_ is SQLite itself (`NOT NULL`, `CHECK`,
  `UNIQUE`, foreign keys, the partial unique indexes); a service name means a check in that
  service's method; _Behaviour_ means the code keeps it true by how it works, with no check.
- **In DB:** whether SQLite could enforce it ([how](#enforcing-them-open)). **Now**: the schema
  already does. **Yes**: a `CHECK`, foreign key, index or trigger could (which one is given).
  **Awkward**: only with a workaround (why is given). **No**: it isn't a rule on stored rows.
- **Source:** where the rule is stated. `overview` (`functional-overview.md`), `API`
  (`API_CONTRACT.md`, which lists every code each method throws), `tech-ref`
  (`technical-reference.md`, _Key invariants_), `summaries` (`period-summaries.md`), `schema` (only
  in the schema), `code` (only in a service, no doc), `chat` (agreed in conversation, written down
  first here, with the date), `gap` (noticed while building this list, not decided yet).

**Markers, to review:**

- **⚑** no code of its own: generic (`CONSTRAINT_VIOLATION`), shared with another entity's rule, or
  none at all. A suggested code is given in italics.
- **⚠** a gap: some write in _Broken by_ doesn't check it.
- **(proposed)** not a rule yet: from the period summaries rework (`period-summaries.md`).
- **✎** a code agreed 2026-11-24 that isn't in `error-codes.ts` yet (docs only).
- ~~Struck out~~: deprecated, with the reason.

Rules about a single field's shape (a name that's empty, an amount that isn't a positive integer) are
listed too: they're rules about the stored row as much as about the request.

## Rules on the stored state

### Account

| Code                          | Rule                                                                            | Entities          | Broken by                     | Enforced in                                                                                                                                 | In DB                                                                                                                                                                        | Source           |
| ----------------------------- | ------------------------------------------------------------------------------- | ----------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `ACCOUNT_NAME_REQUIRED`       | An account must have a non-empty name                                           | account           | account save                  | `AccountService` create, update. Schema `NOT NULL` lets `''` through                                                                        | Yes: `CHECK(trim(name) <> '')`                                                                                                                                               | API              |
| ✎ `ACCOUNT_NAME_DUPLICATE`    | Account names must be unique.                                                   | account           | account save                  | Schema `UNIQUE`                                                                                                                             | Now                                                                                                                                                                          | overview, schema |
| ✎ `ACCOUNT_DEFAULT_MISSING`   | Exactly one account must be the default.                                        | account           | account save, account delete  | At most one: schema (`uq_account_default`). At least one: _Behaviour_ (`setDefault` swaps in one transaction; deleting the default refused) | At most one: now. At least one: awkward, needs the default stored as a pointer ([below](#defaults))                                                                          | overview         |
| `ENVELOPE_ACCOUNT_NO_DEFAULT` | Every account must have exactly one default envelope                            | account, envelope | account create, envelope save | At most one: schema (`uq_envelope_default`). At least one: _Behaviour_ (created with the account); `EnvelopeService.delete` throws if gone  | At most one: now. At least one: yes, a deferred foreign key from the account's id to the envelopes' computed `default_for`; no new field on the account ([below](#defaults)) | overview, API    |
| (proposed)                    | An account must have a creation date, picked by the user; its chain starts then | account           | account save                  |                                                                                                                                             | Yes: `NOT NULL` + a date-format `CHECK`                                                                                                                                      | summaries        |

### Envelope

| Code                                   | Rule                                                                                                                                                                        | Entities          | Broken by                   | Enforced in                                                                                                                                                                       | In DB                                                                         | Source                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------- |
| `ENVELOPE_NAME_REQUIRED`               | An envelope must have a non-empty name                                                                                                                                      | envelope          | envelope save               | `EnvelopeService` create, update                                                                                                                                                  | Yes: `CHECK(trim(name) <> '')`                                                | API                       |
| ✎ `ENVELOPE_NAME_DUPLICATE`            | Envelope names must be unique, across all accounts.                                                                                                                         | envelope          | envelope save               | Schema `UNIQUE`                                                                                                                                                                   | Now                                                                           | overview, schema          |
| `ENVELOPE_ACCOUNT_REQUIRED`            | An envelope must belong to an existing account                                                                                                                              | envelope, account | envelope save               | Schema `NOT NULL` + foreign key; `EnvelopeService.create`                                                                                                                         | Now                                                                           | API, schema               |
| `ENVELOPE_BUDGET_NEGATIVE`             | An envelope's budget, if set, must be at least 0                                                                                                                            | envelope          | envelope save               | `EnvelopeService` create, update. No schema `CHECK`                                                                                                                               | Yes: `CHECK`                                                                  | API                       |
| `ENVELOPE_MAXSAVINGS_NEGATIVE`         | An envelope's savings cap, if set, must be at least 0                                                                                                                       | envelope          | envelope save               | `EnvelopeService` create, update. No schema `CHECK`                                                                                                                               | Yes: `CHECK`                                                                  | API                       |
| `ENVELOPE_OVERFLOWS_TO_SELF`           | An envelope must not overflow into itself                                                                                                                                   | envelope          | envelope save               | `EnvelopeService.update` (at create it has no id yet)                                                                                                                             | Yes: trigger on update (a `CHECK` can't see the id an insert is about to get) | API                       |
| ⚠ ✎ `ENVELOPE_OVERFLOWS_CROSS_ACCOUNT` | An envelope must overflow only into an envelope of its own account.                                                                                                         | envelope          | envelope save               | Not checked. A cross-account target makes the overflow redirect's transfer fail (`TRANSFER_CROSS_ACCOUNT`) inside the movement create that triggered it                           | Yes: trigger on insert and update                                             | gap                       |
| ⚠ ✎ `ENVELOPE_DEFAULT_HAS_SAVINGS_CAP` | A default envelope must have no savings cap, so it never overflows.                                                                                                         | envelope          | envelope save, `setDefault` | Not checked. Today a capped default's overflow would target itself and is skipped. Decided: `setDefault` also clears the new default's cap; `update` refuses a cap on the default | Yes: `CHECK(is_default = 0 OR max_savings_cents IS NULL)`                     | chat 2026-11-24           |
| ⚑ (none)                               | A default envelope must have no overflow target. _`ENVELOPE_DEFAULT_HAS_OVERFLOW_TARGET`_                                                                                   | envelope          | envelope save, `setDefault` | Created without one; `ENVELOPE_UPDATE_DEFAULT` locks it. `setDefault` doesn't clear it on the new default                                                                         | Yes: `CHECK(is_default = 0 OR overflows_to IS NULL)`                          | overview, chat 2026-11-24 |
| (proposed) ⚑ (none)                    | The starting balances of the envelopes created with their account (same creation date) must add up to the account's starting balance. _`ACCOUNT_STARTING_BALANCE_MISMATCH`_ | envelope, account | envelope save, account save | Not a rule yet: today the default envelope starts at 0 and the account holds the starting balance                                                                                 | Awkward: a set rule (a sum)                                                   | chat 2026-11-24           |
| (proposed) ⚑ (none)                    | An envelope created after its account must have a starting balance of 0. _`ENVELOPE_STARTING_BALANCE_NOT_ZERO`_                                                             | envelope, account | envelope save, account save |                                                                                                                                                                                   | Yes: trigger (a `CHECK` can't read the account's date)                        | chat 2026-11-24           |
| (proposed)                             | An envelope must have a creation date, picked by the user, not before its account's; its chain starts then                                                                  | envelope, account | envelope save, account save |                                                                                                                                                                                   | Yes: triggers on envelope insert/update and account update                    | summaries                 |

The default envelope used to be described as mirroring its account (same name, account and starting
balance, no overflow target: `overview`, `API`). Decided 2026-11-24: its `isDefault` and account
can't change (`isDefault` only through `setDefault`; the account by the general rule in _Rules on
operations_); it has no overflow target and no savings cap; its name and starting balance may change
(the starting balance within the rules above). `ENVELOPE_UPDATE_DEFAULT` changes accordingly.

### Category

| Code                        | Rule                                     | Entities | Broken by                      | Enforced in                                                                                                                                              | In DB                                         | Source           |
| --------------------------- | ---------------------------------------- | -------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------- |
| `CATEGORY_NAME_REQUIRED`    | A category must have a non-empty name    | category | category save                  | `CategoryService` create, update                                                                                                                         | Yes: `CHECK(trim(name) <> '')`                | API              |
| ✎ `CATEGORY_NAME_DUPLICATE` | Category names must be unique.           | category | category save                  | Schema `UNIQUE`                                                                                                                                          | Now                                           | overview, schema |
| `CATEGORY_NO_DEFAULT`       | Exactly one category must be the default | category | category save, category delete | At most one: schema (`uq_category_default`). At least one: _Behaviour_ (bootstrap default; deleting it refused); `CategoryService.delete` throws if gone | Like the default account ([below](#defaults)) | overview, API    |

### Tag

| Code                | Rule                                           | Entities | Broken by | Enforced in                 | In DB                          | Source           |
| ------------------- | ---------------------------------------------- | -------- | --------- | --------------------------- | ------------------------------ | ---------------- |
| `TAG_TYPE_REQUIRED` | A tag must have a non-empty type               | tag      | tag save  | `TagService` create, update | Yes: `CHECK(trim(type) <> '')` | API              |
| `TAG_NAME_REQUIRED` | A tag must have a non-empty name               | tag      | tag save  | `TagService` create, update | Yes: `CHECK(trim(name) <> '')` | API              |
| ✎ `TAG_DUPLICATE`   | A tag's type and name together must be unique. | tag      | tag save  | Schema `UNIQUE(type, name)` | Now                            | overview, schema |

### Movement

| Code                                      | Rule                                                                                                                            | Entities                                | Broken by                                                       | Enforced in                                                                                                                                                                                           | In DB                                                                                                                  | Source                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| ✎ `MOVEMENT_ACCOUNT_REQUIRED`             | A movement must belong to an existing account                                                                                   | movement, account                       | movement save, account delete                                   | Schema `NOT NULL` + foreign key (`CONSTRAINT_VIOLATION`). No cascade: deleting an account that has movements fails                                                                                    | Now                                                                                                                    | schema                  |
| `MOVEMENT_NAME_REQUIRED`                  | A movement must have a non-empty name                                                                                           | movement                                | movement save                                                   | `MovementService` create, update                                                                                                                                                                      | Yes: `CHECK(trim(name) <> '')`                                                                                         | API                     |
| `MOVEMENT_AMOUNT_INVALID`                 | A movement's amount must be a positive whole number of cents                                                                    | movement                                | movement save                                                   | `MovementService` create, update. No schema `CHECK`                                                                                                                                                   | Yes: `CHECK(typeof(quantity_cents) = 'integer' AND quantity_cents > 0)`                                                | overview, API           |
| `MOVEMENT_DATE_INVALID`                   | A movement's date must be a real date (a `Date` that isn't `Invalid Date`)                                                      | movement                                | movement save                                                   | `MovementService` create, update; `CompoundMovementService` (new children)                                                                                                                            | Yes: `CHECK(date(date) IS NOT NULL)`                                                                                   | API                     |
| `MOVEMENT_CATEGORY_REQUIRED`              | A movement must have an existing category                                                                                       | movement, category                      | movement save, category delete                                  | ⚠ `MovementService.create` only (a positive id); update doesn't check. Schema `NOT NULL` + foreign key catch a missing one (`CONSTRAINT_VIOLATION`). Category delete reassigns to the default         | Now (as `CONSTRAINT_VIOLATION`)                                                                                        | API, schema             |
| `MOVEMENT_ENVELOPE_REQUIRED`              | A movement must have at least one envelope allocation                                                                           | movement, allocation                    | movement save, envelope delete                                  | `MovementService` create, update. Envelope delete reassigns to the default (merging with an existing allocation)                                                                                      | Awkward: the movement row is written before its allocations, and SQLite has no check that waits for the last one       | overview, API           |
| `MOVEMENT_SPLIT_ENVELOPE_INVALID`         | Each allocation must name an existing envelope                                                                                  | allocation, envelope                    | movement save                                                   | `MovementService` create, update (a positive id); schema foreign key for existence                                                                                                                    | Now                                                                                                                    | API, schema             |
| `MOVEMENT_SPLIT_AMOUNT_INVALID`           | Each allocation's amount must be a positive whole number of cents                                                               | allocation                              | movement save                                                   | `MovementService` create, update; schema `CHECK(amount_cents > 0)`                                                                                                                                    | Now (add the integer check)                                                                                            | API, schema             |
| `MOVEMENT_SPLIT_SUM_MISMATCH`             | A movement's allocations must add up to its amount                                                                              | movement, allocation                    | movement save, envelope delete                                  | `MovementService` create, update. Envelope delete keeps the sum (it merges amounts)                                                                                                                   | Awkward: a row trigger sees one allocation at a time; the sum is only right once all are in                            | overview, tech-ref, API |
| ⚠ ✎ `MOVEMENT_ENVELOPE_CROSS_ACCOUNT`     | A movement's envelopes must belong to the movement's account.                                                                   | movement, allocation, envelope          | movement save                                                   | Not checked (`known-issues.md`)                                                                                                                                                                       | Yes: trigger on allocation insert/update (accounts can't change, below)                                                | gap (known-issues)      |
| `MOVEMENT_PREVIOUS_MONTH_TENTATIVE` ⚠     | Tentative movements must form a suffix per account: no confirmed movement may come after a month that still has a tentative one | movement                                | movement save (create, confirm, a date change), movement delete | Weaker than the rule: `MovementService` create and confirm check only the previous month (`known-issues.md`, the reconcile-first gap). An update that moves a confirmed movement's date isn't checked | Yes: triggers on movement insert/update/delete, each querying the account's movements                                  | overview, known-issues  |
| (proposed) ✎ `MOVEMENT_DATE_BEFORE_START` | A movement must not be dated before its account's or its envelopes' creation date                                               | movement, allocation, envelope, account | movement save, envelope save, account save                      |                                                                                                                                                                                                       | Yes: triggers on movement, allocation, envelope and account writes                                                     | summaries               |
| (proposed) ✎ `MOVEMENT_DATE_FUTURE`       | A movement must not be dated after the current month                                                                            | movement                                | movement save                                                   | Today only periodic instances refuse future dates (`PERIODIC_DATE_FUTURE`)                                                                                                                            | Yes: trigger with `date('now', 'localtime')` (a `CHECK` can't use `now`). Checked at write only, which is what's meant | summaries               |

### Compound movement

Rules on a compound and on the movements in it (its children, by `parentId`). A compound can span
several months: a child's date isn't tied to the owner month.

| Code                                 | Rule                                                                                | Entities               | Broken by                                       | Enforced in                                                                                                                                                                                                                                                            | In DB                                                                                                                   | Source                 |
| ------------------------------------ | ----------------------------------------------------------------------------------- | ---------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `COMPOUND_NAME_REQUIRED`             | A compound must have a non-empty name                                               | compound               | compound save                                   | `CompoundMovementService` create, update                                                                                                                                                                                                                               | Yes: `CHECK(trim(name) <> '')`                                                                                          | API                    |
| `COMPOUND_TOO_FEW_CHILDREN`          | A compound must have at least two children                                          | compound, movement     | compound create, child removal, child delete    | `CompoundMovementService.create`; _Behaviour_ (dropping below two dissolves it)                                                                                                                                                                                        | Awkward: the compound is written before its children are attached                                                       | overview, tech-ref     |
| `COMPOUND_CROSS_ACCOUNT`             | A compound's children must all be in the compound's account                         | compound, movement     | adding a child                                  | Checked when a child is added                                                                                                                                                                                                                                          | Yes: trigger on `movements.parent_id` (accounts can't change, below)                                                    | overview, tech-ref     |
| `COMPOUND_CHILD_SPLIT`               | A child must have exactly one envelope allocation                                   | movement, compound     | adding a child, movement save                   | `CompoundMovementService` (adding); `MovementService.update` (`assertCompoundChildStillValid`)                                                                                                                                                                         | At most one: yes, trigger on allocation insert. At least one: awkward, as for every movement                            | overview               |
| `COMPOUND_CHILD_PERIODIC`            | A child must not be a periodic instance                                             | movement, compound     | adding a child                                  | `CompoundMovementService` (adding). `templateId` can't change afterwards (update doesn't write it)                                                                                                                                                                     | Yes: `CHECK(parent_id IS NULL OR template_id IS NULL)`                                                                  | overview               |
| `COMPOUND_CHILD_TENTATIVE`           | A child must not be tentative                                                       | movement, compound     | adding a child                                  | `CompoundMovementService` (adding). A confirmed movement can't become tentative again                                                                                                                                                                                  | Yes: `CHECK(parent_id IS NULL OR is_tentative = 0)`                                                                     | overview               |
| `COMPOUND_ANOMALY_CHILD_CONFLICT`    | Every child of an anomalous compound must be anomalous                              | movement, compound     | movement save, compound save                    | `MovementService.update`; _Behaviour_ (marking a compound anomalous forces its children)                                                                                                                                                                               | Yes: triggers on both tables. Order matters: children first, then the compound                                          | overview               |
| `COMPOUND_CANCELABLE_MULTI_ENVELOPE` | A cancelable compound's children must all share one envelope                        | compound, movement     | compound save, adding a child, movement save    | `CompoundMovementService` create, update, adding; `MovementService.update`                                                                                                                                                                                             | Yes: triggers on allocations, `parent_id` and the compound's flag                                                       | overview, tech-ref     |
| ✎ `COMPOUND_OWNER_DATE_INVALID`      | A compound's owner month must be set or unset as a whole (year and month together). | compound               | compound save                                   | `CompoundMovementService` create, update. Schema `CHECK` on the month's range only                                                                                                                                                                                     | Yes: `CHECK((owner_year IS NULL) = (owner_month IS NULL))`                                                              | code                   |
| ~~`COMPOUND_OWNER_MONTH_INVALID` ⚠~~ | ~~A compound's owner month, if set, must be one of its children's months~~          | ~~compound, movement~~ | ~~compound save, child removal, movement save~~ | **Deprecated 2026-11-24** ([_syntactic structure, not semantic meaning_](./invariants-v2.md#rules-enforce-syntactic-structure-not-semantic-meaning)): an owner month with no child in it breaks nothing; at most a warning in the frontend. The code still enforces it | ~~Awkward: the compound is written before its children; then yes, triggers on child date, removal and compound update~~ | ~~overview, tech-ref~~ |
| ⚑ (none)                             | A compound must belong to an existing account                                       | compound, account      | compound save, account delete                   | Schema `NOT NULL` + foreign key; account delete cascades                                                                                                                                                                                                               | Now                                                                                                                     | schema                 |

### Periodic movement

| Code                              | Rule                                                                                                 | Entities                       | Broken by                      | Enforced in                                                                                                                                             | In DB                                                                                      | Source          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------- |
| `PERIODIC_NAME_REQUIRED`          | A periodic movement must have a non-empty name                                                       | periodic                       | periodic save                  | `PeriodicMovementService` create, update                                                                                                                | Yes: `CHECK(trim(name) <> '')`                                                             | API             |
| `PERIODIC_NAME_DUPLICATE`         | Periodic movement names must be unique                                                               | periodic                       | periodic save                  | `PeriodicMovementService` create, update; schema `UNIQUE`                                                                                               | Now                                                                                        | API, schema     |
| `PERIODIC_AMOUNT_INVALID`         | Its amount must be a positive whole number of cents                                                  | periodic                       | periodic save                  | `PeriodicMovementService` create, update                                                                                                                | Yes: `CHECK`                                                                               | API             |
| `PERIODIC_DAY_INVALID`            | Its day of the month must be between 1 and 31                                                        | periodic                       | periodic save                  | `PeriodicMovementService` create, update; schema `CHECK`                                                                                                | Now                                                                                        | API, schema     |
| `PERIODIC_ACCOUNT_REQUIRED`       | It must belong to an existing account                                                                | periodic, account              | periodic save                  | `PeriodicMovementService` create, update (exists); schema foreign key                                                                                   | Now                                                                                        | API, schema     |
| `PERIODIC_CATEGORY_REQUIRED`      | It must have an existing category                                                                    | periodic, category             | periodic save                  | `PeriodicMovementService` create, update (exists); schema foreign key                                                                                   | Now                                                                                        | API, schema     |
| `PERIODIC_ENVELOPE_REQUIRED` ⚠    | It must have at least one allocation, each to an existing envelope of its account                    | periodic, allocation, envelope | periodic save, envelope delete | `PeriodicMovementService` create, update: non-empty and existing, **not** the account (`logging.md`'s code table says it is). Envelope delete reassigns | Existing: now. Its account: yes, trigger. At least one: awkward                            | API, logging    |
| ⚑ `MOVEMENT_SPLIT_AMOUNT_INVALID` | Each allocation's amount must be a positive whole number of cents. _`PERIODIC_SPLIT_AMOUNT_INVALID`_ | allocation                     | periodic save                  | `PeriodicMovementService` create, update; schema `CHECK`. Shares the movement's code                                                                    | Now                                                                                        | API, schema     |
| ⚑ `MOVEMENT_SPLIT_SUM_MISMATCH`   | Its allocations must add up to its amount. _`PERIODIC_SPLIT_SUM_MISMATCH`_                           | periodic, allocation           | periodic save                  | `PeriodicMovementService` create, update. Shares the movement's code                                                                                    | Awkward, as for movements                                                                  | API             |
| ✎ `PERIODIC_CURSOR_INCOMPLETE`    | Its generation cursor (last created year and month) must be set or unset as a whole                  | periodic                       | periodic save                  | Not checked                                                                                                                                             | Yes: `CHECK((last_created_year IS NULL) = (last_created_month IS NULL))`                   | schema          |
| ✎ `PERIODIC_CURSOR_MONTH_INVALID` | Its cursor's month, if set, must be 0–11                                                             | periodic                       | periodic save                  | Schema `CHECK`                                                                                                                                          | Now                                                                                        | schema          |
| ✎ `PERIODIC_CURSOR_YEAR_INVALID`  | Its cursor's year, if set, must be at least 1970 and not after the current year                      | periodic                       | periodic save                  | Not checked                                                                                                                                             | At least 1970: yes, `CHECK`. Not after this year: yes, trigger (a `CHECK` can't use `now`) | chat 2026-11-24 |

### Transfer

| Code                                      | Rule                                                        | Entities           | Broken by                      | Enforced in                                                                                                           | In DB                                            | Source                  |
| ----------------------------------------- | ----------------------------------------------------------- | ------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------- |
| `TRANSFER_SAME_ENVELOPE`                  | A transfer's envelopes must be different                    | transfer           | transfer save                  | `TransferService.create`                                                                                              | Yes: `CHECK(from_envelope_id <> to_envelope_id)` | overview, API           |
| `TRANSFER_AMOUNT_INVALID`                 | Its amount must be a positive whole number of cents         | transfer           | transfer save                  | `TransferService.create`; schema `CHECK`                                                                              | Now (add the integer check)                      | overview, API           |
| `TRANSFER_DATE_INVALID`                   | Its date must be a real date                                | transfer           | transfer save                  | `TransferService.create`                                                                                              | Yes: `CHECK`                                     | API                     |
| `TRANSFER_CROSS_ACCOUNT`                  | Both its envelopes must be in its account                   | transfer, envelope | transfer save                  | `TransferService.create` (the account is taken from the envelopes)                                                    | Yes: trigger on insert                           | overview, API           |
| ✎ `TRANSFER_INVALID_ENVELOPE`             | Both its envelopes must exist                               | transfer, envelope | transfer save, envelope delete | `TransferService.create`; schema foreign keys (envelope delete cascades)                                              | Now                                              | API, schema             |
| ✎ `TRANSFER_ACCOUNT_REQUIRED`             | Its account must exist                                      | transfer, account  | transfer save                  | Schema `NOT NULL` + foreign key (`CONSTRAINT_VIOLATION`); `TransferService.create` takes it from an existing envelope | Now                                              | schema, chat 2026-11-24 |
| (proposed) ✎ `TRANSFER_DATE_BEFORE_START` | It must not be dated before either envelope's creation date | transfer, envelope | transfer save, envelope save   |                                                                                                                       | Yes: triggers                                    | summaries               |

Transfers can't be edited, only created and deleted.

### Period summary

| Code                                 | Rule                                                                                                       | Entities                        | Broken by                                          | Enforced in                                                                                             | In DB                                                                                         | Source                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------- |
| ✎ `PERIODSUMMARY_ACCOUNT_REQUIRED`   | A summary's account must exist                                                                             | summary, account                | summary save                                       | Schema `NOT NULL` + foreign key (`CONSTRAINT_VIOLATION`)                                                | Now                                                                                           | schema, chat 2026-11-24 |
| ⚑ (none)                             | A summary's envelope, if set, must exist and be in its account. _`PERIODSUMMARY_ENVELOPE_INVALID`_         | summary, envelope               | summary save                                       | Existing: schema foreign key. Its account: _Behaviour_ (the engine builds the period from the envelope) | Existing: now. Its account: yes, trigger                                                      | schema                  |
| `PERIODSUMMARY_ALREADY_EXISTS`       | There must be at most one summary per account, envelope and month                                          | summary                         | summary save                                       | `PeriodSummaryService.create`; schema unique index (`uq_period_summary_key`)                            | Now                                                                                           | API, schema             |
| ~~`PERIODSUMMARY_PERIOD_EMPTY`~~     | ~~A summary must exist only for a month with movements or transfers~~                                      | ~~summary, movement, transfer~~ | ~~summary save, movement delete, transfer delete~~ | **Deprecated:** replaced by the rework (below). The code still enforces it                              | ~~Not worth it: replaced by the rework~~                                                      | ~~API, summaries~~      |
| `INTEGRITY_CHECK_FAILED`             | The movements a summary is built from must be in its account and envelope                                  | summary, movement               | summary computation                                | `PeriodSummaryService.buildSummary`, `computeBasicSummary` (the queries already guarantee it)           | No: a check on a computation, not on stored rows                                              | code                    |
| ✎ `PERIODSUMMARY_AGGREGATE_NEGATIVE` | A summary's totals, averages and count must be at least 0                                                  | summary                         | summary save                                       | Schema `CHECK`s                                                                                         | Now                                                                                           | schema                  |
| ✎ `PERIODSUMMARY_MONTH_INVALID`      | A summary's month must be 0–11                                                                             | summary                         | summary save                                       | Schema `CHECK`s                                                                                         | Now                                                                                           | schema                  |
| ✎ `PERIODSUMMARY_YEAR_INVALID`       | A summary's year must be at least 1970                                                                     | summary                         | summary save                                       | Schema `CHECK`s                                                                                         | Now                                                                                           | schema                  |
| (proposed)                           | Every account and envelope must have a summary for every month from its creation date to the current month | summary, account, envelope      | account and envelope create, startup               | Replaces `PERIODSUMMARY_PERIOD_EMPTY` (`period-summaries.md`, _Rework ideas_)                           | No: it depends on today's date, so it's a duty at startup and creation, not a rule on a write | summaries               |

### Derived values

Moved to `period-summaries.md`, _Derived values_ (2026-12-03).

## Rules on operations

Rules about a change, not about the state it leaves: they depend on what the row was before, or on
the operation. A check on the resulting row (a `save`) can't see them; a trigger can, since it sees
the row before (`OLD`) and after (`NEW`).

| Code                              | Rule                                                                                                                                                    | Operation                       | Enforced in                                                                                                                                                                   | In DB                                                                                                                              | Source          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `ACCOUNT_DELETE_DEFAULT`          | The default account can't be deleted                                                                                                                    | account delete                  | `AccountService.delete`                                                                                                                                                       | Yes: `BEFORE DELETE` trigger (or a foreign key, if the default becomes a pointer)                                                  | overview, API   |
| `ENVELOPE_DELETE_DEFAULT`         | A default envelope can't be deleted                                                                                                                     | envelope delete                 | `EnvelopeService.delete`                                                                                                                                                      | Yes: the deferred foreign key ([below](#defaults)) refuses it, and still lets an account delete cascade                            | overview, API   |
| `ENVELOPE_UPDATE_DEFAULT`         | A default envelope's name, account, starting balance and overflow target can't change, and `isDefault` only changes through `setDefault`                | envelope update                 | `EnvelopeService.update`. To change (2026-11-24): name and starting balance become editable; see _Envelope_ above                                                             | The `isDefault` part: the default rules make any other path fail on their own ([below](#defaults))                                 | overview, API   |
| `CATEGORY_DELETE_DEFAULT`         | The default category can't be deleted                                                                                                                   | category delete                 | `CategoryService.delete`                                                                                                                                                      | Yes, as for the account                                                                                                            | overview, API   |
| `MOVEMENT_NOT_TENTATIVE`          | Only a tentative movement can be confirmed                                                                                                              | movement confirm                | `MovementService.confirm`                                                                                                                                                     | Awkward: confirming a confirmed movement writes nothing new, so the database sees no change. It can refuse going back to tentative | API             |
| ⚑ ⚠ (none)                        | An update names a movement that exists. _`MOVEMENT_NOT_FOUND`_                                                                                          | movement update                 | Not checked: allocations for a missing id fail on the foreign key (`CONSTRAINT_VIOLATION`)                                                                                    | No: an update of a missing row changes nothing and fires no trigger. The repository checks `changes`                               | gap             |
| ⚑ (none)                          | A movement's template, tentative flag and compound don't change through an update                                                                       | movement update                 | _Behaviour_ (the update doesn't write those columns)                                                                                                                          | Template: yes, trigger. The others: no, the database can't tell an update from `confirm` or `setParent`                            | code            |
| ⚠ ✎ `ACCOUNT_CHANGE_NOT_ALLOWED`  | Anything owned by an account (movement, envelope, compound, periodic movement, transfer) can't move to another account; delete and recreate it instead. | the owner's update              | Compound: _Behaviour_ (`update` keeps the stored account). Envelope: only the default (`ENVELOPE_UPDATE_DEFAULT`). ⚠ Movement and periodic updates write `accountId` as given | Yes: `BEFORE UPDATE OF account_id` trigger per table                                                                               | chat 2026-11-24 |
| `COMPOUND_CHILD_ALREADY_PARENTED` | A movement already in a compound can't be added to another                                                                                              | adding a child                  | `CompoundMovementService`                                                                                                                                                     | Yes: trigger on `parent_id` going from one compound to another                                                                     | overview        |
| `COMPOUND_CHILD_NOT_MEMBER`       | Only a member can be removed from a compound                                                                                                            | child removal                   | `CompoundMovementService`                                                                                                                                                     | No: removing a non-member changes nothing                                                                                          | API             |
| `PERIODIC_DELETE_HAS_INSTANCES`   | A periodic movement that has existing instances can't be deleted                                                                                        | periodic delete                 | `PeriodicMovementService.delete`                                                                                                                                              | Yes: `BEFORE DELETE` trigger (today the foreign key would just unlink them, `ON DELETE SET NULL`)                                  | overview, API   |
| `PERIODIC_DATE_FUTURE`            | An instance created by hand isn't dated in the future                                                                                                   | early or additional instance    | `PeriodicMovementService`                                                                                                                                                     | Yes, for every instance (generation never dates one in the future): trigger                                                        | overview, API   |
| `PERIODIC_ALREADY_INSTANTIATED`   | This month's instance can't be created early or skipped if it already exists                                                                            | early instance, skip            | `PeriodicMovementService`                                                                                                                                                     | Awkward: a trigger on the cursor could refuse moving it onto a month that has an instance                                          | overview, API   |
| `EXPORT_CONTAINS_TENTATIVE`       | An export must hold no tentative movements                                                                                                              | export                          | `ImportExportService`                                                                                                                                                         | No: not a write                                                                                                                    | API             |
| `IMPORT_ACCOUNT_HAS_TENTATIVE`    | An import must go into an account with no tentative movements                                                                                           | import                          | `ImportExportService`                                                                                                                                                         | No: a precondition of the whole import, not of one row                                                                             | API             |
| `IMPORT_MISSING_COLUMNS`          | An imported CSV must have every required column                                                                                                         | import                          | `ImportExportService`                                                                                                                                                         | No: about the file                                                                                                                 | API             |
| `RESTORE_INVALID_FILE`            | A restore file must be one of our databases                                                                                                             | restore                         | `DatabaseService.restore`                                                                                                                                                     | No: about the file                                                                                                                 | API             |
| (proposed)                        | An account's or envelope's creation date can't move past its earliest movement or transfer                                                              | account update, envelope update |                                                                                                                                                                               | Yes: the same triggers as the movement's date rule                                                                                 | summaries       |

## Gaps found

From the ⚠ rows above (2026-11-22, revised 2026-11-24):

- **Movement envelopes from another account** aren't refused. (Already in `known-issues.md`.)
- **Movements and periodic movements can change account** through an update; envelopes other than
  the default can too.
- **Envelope overflow into another account's envelope** isn't refused; the redirect then fails inside
  the movement create that triggered it.
- **A default envelope can have a savings cap.** Its overflow would target itself, and is skipped.
- **Periodic movement envelopes** aren't checked against the template's account, though `logging.md`'s
  code table says they are.
- **Movement update** doesn't check the category, doesn't check that the movement exists, and doesn't
  re-check the tentative suffix when the date changes.
- **The tentative suffix** is only checked against the previous month (`known-issues.md`).

## Write paths

Every method that writes to the database, to decide per method what checks it (2026-11-24). Foreign
key cascades are writes too, listed after.

| Where                        | Method                                               | Writes                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `AccountRepository`          | `insertAccount`, `updateAccount`, `deleteAccount`    | One account (delete skips the default in its SQL)                                                                                         |
|                              | `setDefault`                                         | Two accounts: unsets the old default, sets the new (one transaction)                                                                      |
| `CategoryRepository`         | `insertCategory`, `updateCategory`, `deleteCategory` | One category                                                                                                                              |
|                              | `setDefault`                                         | Two categories, as for accounts                                                                                                           |
|                              | `reassignMovements`                                  | Every movement in a category: its `category_id` (bulk)                                                                                    |
| `EnvelopeRepository`         | `insertEnvelope`, `updateEnvelope`, `deleteEnvelope` | One envelope                                                                                                                              |
|                              | `setDefault`                                         | Two envelopes of one account, as for accounts                                                                                             |
|                              | `reassignMovements`                                  | Every allocation of an envelope, movement and periodic: merges amounts into an existing one, deletes the merged, repoints the rest (bulk) |
| `MovementRepository`         | `insertMovement`, `updateMovement`                   | One movement and its allocations (update deletes and rewrites them; one transaction)                                                      |
|                              | `confirm`                                            | One movement's `is_tentative`                                                                                                             |
|                              | `setParent`                                          | One movement's `parent_id`                                                                                                                |
|                              | `deleteMovement`, `deleteManyMovements`              | Movements and their allocations                                                                                                           |
| `CompoundMovementRepository` | `insert`, `update`, `delete`                         | One compound (delete unlinks children, `ON DELETE SET NULL`)                                                                              |
| `PeriodicMovementRepository` | `insert`, `update`                                   | One periodic movement and its allocations (update deletes and rewrites them)                                                              |
|                              | `setActive`, `setCursor`                             | One column or pair of one periodic movement                                                                                               |
|                              | `setTags`                                            | Its tag links: deletes and rewrites them                                                                                                  |
|                              | `delete`                                             | Its tag links, allocations and row                                                                                                        |
| `TagRepository`              | `insertTag`, `updateTag`, `deleteTag`                | One tag                                                                                                                                   |
|                              | `addTagToMovement`, `removeTagFromMovement`          | One movement–tag link                                                                                                                     |
| `TransferRepository`         | `insert`, `delete`                                   | One transfer                                                                                                                              |
| `PeriodSummaryRepository`    | `insert`, `update`, `delete`                         | One summary (`PeriodSummaryService.upsert` picks insert or update)                                                                        |
|                              | `markLaterDirty`                                     | Every later summary of an account or envelope: `dirty_state` (bulk)                                                                       |
|                              | `stampEnvelopeSnapshot`                              | One envelope's summary for one month: budget and savings cap                                                                              |
|                              | `deleteAllForEnvelope`                               | Every summary of an envelope (bulk)                                                                                                       |
| `DatabaseService`            | `ensureSchema` (every start)                         | The bootstrap rows: default account, its `Unassigned` envelope, `Uncategorized` category; schema version                                  |
|                              | `seedExampleData` (via `createExampleData`)          | The demo data, raw SQL into every table (bypasses the services)                                                                           |
|                              | `restore`                                            | Every table: deletes all rows, copies the backup's in                                                                                     |
|                              | `dropAllTables`                                      | Drops every table                                                                                                                         |

**Cascades:** deleting an account deletes its envelopes, compounds, periodic movements, transfers
and summaries (its movements have no cascade, so the delete fails while it has any). Deleting an
envelope deletes its allocations, transfers and summaries, and clears `overflows_to` and categories'
`envelope_id` pointing at it. Deleting a movement deletes its allocations and tag links; a periodic
movement or compound clears `template_id` / `parent_id` on its movements; a tag deletes its links.

## Enforcing them (open)

Today the rules are checked by the service methods that write, each its own subset (the _Enforced in_
column), plus what the schema enforces. A write path that forgets a check breaks a rule silently.

**Leaning (2026-11-24): the database (B).** Most rules can be checked by SQLite (the _In DB_
column), which no write path can skip, so the [write paths](#write-paths) don't each need their own
checks. The rules marked _Awkward_ (sums, at-least-one sets, a compound's children) are checked by
the repository method that writes the set: once the rows are in, it reads the set back (sums the
allocations, counts them) and throws the rule's code if it's broken, inside the same transaction. Still to do before deciding: write one rule as a trigger end to end.

**A. One `save` per repository, which checks the resulting row.** Mostly dropped (2026-11-24).

- Each repository would expose only `save(entity)` (and `delete`), which runs the entity's checks and
  writes. The write paths above show why it doesn't fit: bulk writes (reassigning, marking dirty),
  two-row writes (`setDefault`) and targeted ones (`stampEnvelopeSnapshot`) would each become read,
  modify, check, rewrite. And a second write path can't be made impossible, only caught by a test
  that reads the source as text.
- What survives: merging each repository's `insert` and `update` into one `save` (an
  `INSERT … ON CONFLICT(id) DO UPDATE`) may still be tidier, but it's no longer about enforcement.
  Narrow writes stay as their own methods when they touch several rows; single-field changes like
  confirm become a service-level `save` of the changed entity.
- **Decided: new entities carry `id: null`** (the type is `id: number | null`), not `-1` and not an
  optional field. Today every insert takes `Omit<T, 'id'>`.

**B. SQLite.** `CHECK`s for single-row rules, foreign keys and unique indexes where they fit,
triggers for the rest:

```sql
-- A trigger: refuses the write, the message is the code.
CREATE TRIGGER movement_account_locked
BEFORE UPDATE OF account_id ON movements
WHEN NEW.account_id IS NOT OLD.account_id
BEGIN SELECT RAISE(ABORT, 'ACCOUNT_CHANGE_NOT_ALLOWED'); END;

-- A CHECK, in the table definition.
CHECK (is_default = 0 OR max_savings_cents IS NULL)
```

How SQLite runs them (tried on better-sqlite3 2026-11-24):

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
  created, so a seed row breaking a rule fails `createExampleData`, and with it every integration
  test (`resetTestDb`). Today it bypasses the services, so only the schema checks it. Restoring an
  old backup also goes through them.
- **Existing code** keeps working: the service checks stay (they throw first, with their codes).
  What changes: `toFailure` maps trigger messages; writes that are order-dependent keep the order the
  rule needs (children before an anomalous compound); the bootstrap rows go in one transaction (the
  deferred foreign key below).

### Defaults

Implemented today, **at most one** default:

```sql
CREATE UNIQUE INDEX uq_envelope_default ON envelopes(account_id) WHERE is_default = 1;
CREATE UNIQUE INDEX uq_account_default  ON accounts(is_default)   WHERE is_default = 1;
CREATE UNIQUE INDEX uq_category_default ON categories(is_default) WHERE is_default = 1;
```

Because it's checked row by row, `setDefault` must unset the old default before setting the new.

**Decided 2026-11-25 (not implemented): the default envelope is guaranteed by a deferred foreign
key.** The envelope gets a computed column holding its account's id only while it's the default,
and the account's id must point at one:

```sql
-- envelopes
default_for INTEGER GENERATED ALWAYS AS (CASE WHEN is_default = 1 THEN account_id END) STORED,
CREATE UNIQUE INDEX uq_envelope_default ON envelopes(default_for);  -- at most one, replaces today's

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
| At most one default per account   | The unique index on `default_for` (non-defaults are NULL, and NULLs don't clash).                                            |
| At least one default per account  | The foreign key: the account's id (never NULL) must match a default envelope's `default_for`.                                |
| Creating an account               | The account and its default envelope go in one transaction: the foreign key waits for the `COMMIT`.                          |
| Can't delete or unset the default | Either leaves the account with nothing to point at, so the `COMMIT` fails.                                                   |
| `setDefault`                      | Unset the old default, then set the new, in one transaction: the index checks each row, the foreign key only the end result. |
| Deleting the account              | Allowed: its envelopes cascade with it.                                                                                      |

Tried on better-sqlite3 (2026-11-24): every row of the table behaves as described.

**The errors are unhelpful.** A foreign key can be given a name (`CONSTRAINT "Account.defaultEnvelope"
FOREIGN KEY …`), but SQLite never reports it: immediate and deferred failures both read `FOREIGN KEY
constraint failed` (code `SQLITE_CONSTRAINT_FOREIGNKEY`; tried 2026-11-25). A deferred check only
counts violations, so it can't say which one. So the service still checks first (account create,
`setDefault`, envelope delete), with its codes, and the foreign key is the fallback. The same holds for
the `defaults` table below.

**Decided 2026-11-25 (not implemented): the default account and category live in a `defaults`
table.** They have no parent to point from, so the default is stored as a pointer in a table with
one row and one column per default. It replaces the `is_default` columns of both; the repository
fills `isDefault` with a subquery in the same `SELECT`
(`id = (SELECT account_id FROM defaults) AS is_default`). Not tried yet.

```sql
CREATE TABLE defaults (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  account_id  INTEGER NOT NULL REFERENCES accounts(id),
  category_id INTEGER NOT NULL REFERENCES categories(id)
);
```

| Guarantee                        | How                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| Only one row                     | A second row would also need `id = 1`: the primary key refuses the duplicate.               |
| The row can't be deleted         | A `BEFORE DELETE` trigger that raises (or the code never deletes it).                       |
| Exactly one default account      | One column holds one value; `NOT NULL` means it's never empty.                              |
| The default exists               | The foreign key: `account_id` must be a real account.                                       |
| Can't delete the default account | The same foreign key: with no `ON DELETE`, SQLite refuses deleting a referenced account.    |
| `setDefault`                     | One statement, `UPDATE defaults SET account_id = ?`; the foreign key refuses an unknown id. |

Categories work the same through `category_id`. At startup the default account and category are
created before the row (today `database.service.ts`, the bootstrap rows). The service still checks
`setDefault` and deletes, with their codes; the table is the fallback.

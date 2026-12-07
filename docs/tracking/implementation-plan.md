# Implementation plan: enforcing the rules

Written 2026-12-06 from the order in `next-steps.md` (_Order_). What to build, in which order, and
what each step touches. The rules are in `functional/rules.md`, how they're enforced in
`functional/rules-enforcement.md`, the error details in `functional/error-handling.md`. Tick steps
off as they're done; delete this file when the plan is finished (record what's left in
`next-steps.md`).

## Decisions

The step that needs each is in brackets.

All agreed 2026-12-06:

1. **Which handlers skip the transaction** [1.1]. Async ones can't be inside one (`db:backup`,
   `dev:fail`), and `db:restore` can't either (`ATTACH` refuses to run in a transaction).
   `handle(channel, fn)` wraps in a transaction by default; an option (`{ transaction: false }`)
   opts out, used by those three.
2. **The movement's account** [1.5, Movement]. Today create books every movement on the default
   account, so refusing a cross-account envelope (`REFERENCE_CROSS_ACCOUNT`) would break every
   movement on another account. Create takes `accountId` from the request (required); the frontend
   fills it from the selected account. The `getStats` tests that rely on the bug get the right
   account.
3. **The existing database** [every schema change]. `ensureSchema` uses `CREATE TABLE IF NOT
EXISTS`, so a changed table (a named `CHECK`, `NO ACTION`, a new column) never reaches an
   existing database. New triggers and indexes do. After a step that changes a table, wipe and
   reseed (`db:dropAll` + `db:seedExample`); re-import personal data if needed. No migrations
   (`SCHEMA_VERSION` stays 1).
4. **`ENVELOPE_IN_USE` is implemented with the merge** [2.3]. Delete stays and refuses an envelope
   in use; until then, today's delete (allocations moved to the default) stays as it is.
5. **`PERIODIC_DATE_FUTURE`** [1.5, Periodic movement]: kept as in `rules.md`.
6. **Detail values in the log** [1.2]: logged as they are, after the code; the logger builds no
   message (`logging.md`, _Design_).
7. **Set rules** [1.5]: the service checks the input, and the repository method re-checks what it
   wrote (one `SUM` or `COUNT`), as in `rules-enforcement.md`.

## Phase 1: enforcement for today's data ✔ (2026-12-07)

One commit per step. Every step: tests, `change_history.md` (Spanish, append-only), and the docs it
changes (`rules-enforcement.md` _Per code_ and _Write paths_, `API_CONTRACT.md` errors,
`rules.md` _Rules inventory_ (each new code's fault), `known-issues.md` for each gap closed).

### 1.1 Transactions ✔ (2026-12-06)

- `DatabaseService.transaction(fn)`, wrapping better-sqlite3's (nested calls become savepoints, so
  the repositories' own transactions keep working).
- `handle` (`electron/ipc/ipc-utils.ts`) runs each handler inside it; the opt-out from decision 1.
- Tests (`ipc-utils.test.ts`): a handler that writes and then throws leaves nothing written; an
  opted-out async handler still works.
- Closes `known-issues.md`: _The create path isn't one transaction_.

### 1.2 Error details and mapping ✔ (2026-12-06)

- `shared/error-codes.ts`: `AppError` gains `details?: ErrorDetail[]` (`{ entity?, field?, value? }`)
  and `reason?: string`. Add the generic codes (`FIELD_REQUIRED`, `FIELD_INVALID`, `FIELD_FINAL`,
  `FIELDS_INCOMPLETE`, `REFERENCE_INVALID`, `REFERENCE_CROSS_ACCOUNT`, `DUPLICATE`, `NOT_FOUND`,
  `ID_INVALID`, `DEFAULT_DELETE`, `DEFAULT_MISSING`…) with their severities. Today's codes stay
  until 1.5 replaces them.
- `shared/ipc-result.ts`: `IpcFailure` carries `details` and `reason`.
- `toFailure`: an `AppError` passes its details; a SQLite error is mapped
  (`rules-enforcement.md`, _Mapping its errors to codes_): a trigger's or a named `CHECK`'s
  `CODE:Entity.field`, `NOT NULL` → `FIELD_REQUIRED`, `UNIQUE` → `DUPLICATE`, foreign key →
  `REFERENCE_INVALID`. A column → field map (`movements.quantity_cents` → `Movement.quantityCents`).
  Anything unmapped stays `CONSTRAINT_VIOLATION`.
- Logging: `describeError` (`electron/log-format.ts`) prints the details after the code (decision 6).
- Faults (renamed 2026-12-06 from kinds, `logging.md` _Fault_): update the comments in
  `shared/error-codes.ts` that point to `logging.md`; `CONSTRAINT_VIOLATION` becomes severity
  `error` (fault `backend`: duplicates now map to `DUPLICATE`).
- Frontend: `ElectronService` rebuilds the `AppError` with its details; `error-text.service.ts`
  builds the message from the code's template (`error-handling.md`, _Error details_).
- `ID_INVALID`: one helper the handlers call on every incoming id (a positive integer).
- Tests: `toFailure` for each SQLite error kind; the frontend message for a code with details.

### 1.3 Vertical slice: `FIELD_FINAL` on `Movement.accountId` ✔ (2026-12-06)

One rule through every layer, before the rest:

1. Trigger in `ensureSchema` (`database.service.ts`): `BEFORE UPDATE OF account_id ON movements`
   raising `FIELD_FINAL:Movement.accountId`.
2. Service: movement update compares with the stored row and throws `FIELD_FINAL` with the details
   (it's a gap today: `known-issues.md`).
3. Tests: the service refuses it; a raw `UPDATE` (bypassing the service) arrives as the same code and
   field through `toFailure`; the IPC result carries the details.
4. Frontend: the message shows (checked in the running app with a dev trigger, `dev:fail` style).

Stop here and review with the user: adjust the format before repeating it.

**Done 2026-12-06 (1.1–1.3), as built:**

- `DatabaseService.transaction`; `handle(channel, fn, { transaction })`, opted out by `db:backup`,
  `db:restore` and `dev:fail`.
- `AppError` `details` and `reason`, folded into its message after the code (so the log has them
  without a second formatter); `IpcFailure` carries them; `unwrap` rebuilds them.
- `electron/repository/sqlite-errors.ts` maps SQLite's errors; the wrapper logs the mapped
  `AppError` with the SQLite error as its cause. `CONSTRAINT_VIOLATION` is severity `error` now.
- Generic codes added (`FIELD_REQUIRED` … `SPLIT_SUM_MISMATCH`; `DATE_BEFORE_START` waits for 2.1);
  `MOVEMENT_ID_INVALID` replaced by `ID_INVALID`. Frontend templates for the generic codes.
- `validId` / `validIds` on every handler's id arguments (ids inside entities: 1.5).
- The trigger `final_movement_account_id`; movement update throws `FIELD_FINAL` first.
- Tests: `handle-db.test.ts` (real database: rollback, nested savepoints, the trigger through IPC,
  the service check), `sqlite-errors.test.ts`, `ipc-utils.test.ts`, the frontend specs. Tried in the
  app: `/test/logging-and-errors`, _Database rule (a real trigger)_, shows "Attempted to modify
  Movement.accountId." and logs `AppError: FIELD_FINAL Movement.accountId ← SqliteError: …`.

### 1.4 Defaults ✔ (2026-12-07)

- The `defaults` table (default account and category) replaces their `is_default` columns; the
  repositories fill `isDefault` with the subquery. The default envelope: the computed `default_for`
  column and the deferred foreign key from `accounts.id` (`rules-enforcement.md`, _Defaults_).
- Bootstrap rows in one transaction, in order (account and envelope, category, then `defaults`).
- `setDefault` and the deletes keep their service checks, with the new codes (`DEFAULT_DELETE`,
  `DEFAULT_MISSING`).
- Tests: every row of the two _Guarantee_ tables, including a raw write that breaks each one.

**Done 2026-12-07, as built:** as above, plus triggers that give the deletes their code
(`guard_delete_*`: the default account, category and envelope, and the `defaults` row); the
foreign keys stay behind them. `setDefault` checks the id (`NOT_FOUND`). `dropAllTables` runs in one
transaction and `restore` drops the guards while it replaces the rows. A table from an older schema
stops the start with a message to delete the database (`checkTablesMatchSchema`): existing databases
must be deleted once (decision 3). Tests: `defaults.test.ts`.

### 1.5 Per entity ✔ (2026-12-07)

Each entity in one commit: switch its codes (`rules.md`, _From today's codes_), the service checks
for every rule in its _Rules by entity_ section, the database checks (named `CHECK`s, triggers,
`NOT NULL`, booleans `NOT NULL DEFAULT 0`), the indexes it needs, and the gaps it closes. Frontend:
the templates for its codes. Order, simplest first:

- [x] **Account** (2026-12-07): name NOT EMPTY (a named `CHECK`), unique (the service checks
      first: `DUPLICATE` with the value); `startingBalance` whole cents (`FIELD_INVALID`, a named
      `CHECK`); `NOT_FOUND` on get, update, delete and `setDefault`; index
      `envelopes(account_id)`. Field checks shared by every entity: `electron/services/checks.ts`.
      `startingBalance` FINAL waits for 2.2 (starting balances FINAL, with the envelopes'): nothing
      else on an account is FINAL.
- [x] **Category** (2026-12-07): name NOT EMPTY (a named `CHECK`) and unique (`DUPLICATE` from the
      service); `envelopeId`, while it's stored, must name an envelope (`REFERENCE_INVALID`);
      `NOT_FOUND` on get, update and delete; index `movements(category_id)`. The colour has no rule
      (`rules.md`: optional, any text).
- [x] **Tag** (2026-12-07): `type`, `name` and `color` NOT EMPTY (named `CHECK`s); unique
      `(type, name)` (`DUPLICATE` from the service, with both values); `NOT_FOUND` on get, update,
      delete, and for the tag and the movement when linking; indexes `movement_tags(tag_id)` and
      `periodic_movement_tags(tag_id)`.
- [x] **Envelope** (2026-12-07): name NOT EMPTY, unique per account (`UNIQUE(account_id, name)`;
      import now matches names within the target account); `ENVELOPE_DEFAULT_CAN_OVERFLOW` (a named
      `CHECK`; `setDefault` clears both first); `ENVELOPE_OVERFLOWS_TO_SELF` (service and trigger);
      `overflowsTo` in the same account (`REFERENCE_CROSS_ACCOUNT`, service and triggers); account
      FINAL (service and trigger); `isDefault` only through `setDefault` (`FIELD_FINAL` in update);
      amounts `FIELD_INVALID` (named `CHECK`s); `NOT_FOUND`; index `envelopes(overflows_to)`.
      `ENVELOPE_NOT_FOUND` stays until Transfer (its last user). `ENVELOPE_IN_USE` waits for 2.3.
- [x] **Transfer** (2026-12-07): `TRANSFER_SAME_ENVELOPE` as a named `CHECK`; both envelopes in its
      account (`REFERENCE_CROSS_ACCOUNT`, service and triggers); a missing envelope is
      `REFERENCE_INVALID`; amount (≥ 1 cent), date (`date(x) IS x`) and `isAuto` named `CHECK`s;
      every column FINAL (a trigger per column: transfers are never updated; the merge will need its
      flag for the envelope columns); `NOT_FOUND` on delete; indexes `transfers(from_envelope_id)`
      and `transfers(to_envelope_id)` (both used, as a MULTI-INDEX OR, by `getForEnvelope` and the
      summaries' net transfers). `ENVELOPE_NOT_FOUND` and the other `TRANSFER_*` codes are gone.
- [x] **Movement** (2026-12-07): create takes `accountId` first, required (decision 2; the
      `getStats` tests book on the envelope's account); allocations in its account
      (`REFERENCE_CROSS_ACCOUNT`, service and triggers on `movement_envelope`); update checks that
      it exists, the category, `templateId` FINAL (service; its trigger waits for the Periodic step)
      and `isTentative` (only `confirm` clears it, `MOVEMENT_NOT_TENTATIVE` going back, also a
      trigger); `MOVEMENT_TENTATIVE_NOT_LAST` over every earlier month (service and triggers, for
      confirmed rows; a tentative written before a confirmed month isn't refused: `known-issues.md`);
      `SPLIT_SUM_MISMATCH` and at least one allocation, re-checked by the repository (decision 7);
      named `CHECK`s on the fields and the allocation amounts; index `movements(account_id, date)`.
      The compound and periodic services' `MOVEMENT_*` codes switched with them.
- [x] **Compound movement** (2026-12-07): generic codes (`FIELD_REQUIRED`, `NOT_FOUND`,
      `REFERENCE_CROSS_ACCOUNT` on `Movement.parentId`, `FIELDS_INCOMPLETE` for a half-set owner
      month; an owner month outside the children's months is allowed now); `ownerYear` ≥ 1970 (new);
      account FINAL (service and trigger); named `CHECK`s on the compound's fields, and
      `COMPOUND_CHILD_PERIODIC` / `COMPOUND_CHILD_TENTATIVE` as `CHECK`s on movements; triggers for
      `COMPOUND_CHILD_ALREADY_PARENTED`, `COMPOUND_CHILD_SPLIT`, `COMPOUND_CANCELABLE_MULTI_ENVELOPE`,
      `COMPOUND_ANOMALY_CHILD_CONFLICT` and the compound's account; children marked anomalous before
      they join or before the compound is (writing order); `COMPOUND_TOO_FEW_CHILDREN` re-counted at
      the end of `create`; with only new children, the account is their envelope's (it was the
      default account). No new index (`idx_movements_parent` serves the triggers).
- [x] **Periodic movement** (2026-12-07): generic codes for every `PERIODIC_*` code but
      `PERIODIC_DELETE_HAS_INSTANCES`, `PERIODIC_ALREADY_INSTANTIATED` and `PERIODIC_DATE_FUTURE`
      (which got details and templates); envelopes in its account (`REFERENCE_CROSS_ACCOUNT`,
      service and triggers); account FINAL (service and trigger); `startYear` ≥ 1970 and the cursor
      (named `CHECK`s; update checks the managed fields too); `SPLIT_SUM_MISMATCH` and at least one
      allocation re-checked by the repository; `movements.template_id` `NO ACTION`, with the
      `Movement.templateId` FINAL trigger and `guard_delete_periodic_with_instances` (the code);
      `PERIODIC_DATE_FUTURE` after the current month (decision 5; service and an insert trigger);
      index `movements(template_id)` (the count, the list and the delete's foreign key check).
      Then `found()` went from `ipc-utils.ts` (every get-by-id handler uses `existing()`). The
      `PERIODSUMMARY_*` codes wait for the period summaries rework.

**Indexes**, added in the entity step that needs them (today there are only
`idx_movement_envelopes_envelope`, `idx_periodic_movement_envelopes_envelope`, `idx_movements_parent`
and the unique ones):

| Index                                                      | For                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------ |
| `movements(account_id, date)`                              | The tentative suffix check; the earliest movement (`DATE_BEFORE_START`)  |
| `movements(template_id)`                                   | The foreign key check on periodic delete; finding a template's instances |
| `movements(category_id)`                                   | The foreign key check on category delete; reassigning a category         |
| `transfers(from_envelope_id)`, `transfers(to_envelope_id)` | The foreign key checks on envelope delete; an envelope's transfers       |
| `envelopes(account_id)`                                    | An account's envelopes; the cascade on account delete                    |
| `envelopes(overflows_to)`                                  | The foreign key on envelope delete                                       |
| `movement_tags(tag_id)`, `periodic_movement_tags(tag_id)`  | The cascades on tag delete                                               |

Each checked with `EXPLAIN QUERY PLAN` on the query it's for; dropped if SQLite doesn't use it.

## Phase 2: changes to the data's shape

Each with its own enforcement, one commit each. No period summary changes beyond what's listed
(the rest is recorded for the rework in `period-summaries.md`).

### 2.1 Creation dates ✔ (2026-12-07)

- `creation_date` on accounts and envelopes (NOT NULL, a valid date); an envelope's not before its
  account's. Types, `from()`, repositories, API (create and update take it), seed.
- `DATE_BEFORE_START`: service checks and triggers on movements, transfers, and on the creation
  date moving past the earliest dated row (`rules.md`, Account and Envelope).

**Done 2026-12-07, as built** (decisions of 2026-12-07): `creationDate` required on account and
envelope create, editable on update (earlier always; later only up to what's dated in it). A new
rule: a periodic movement's first instance isn't before its account's or envelopes' creation dates
(`PeriodicMovement.startMonth`). Import moves the account and the envelopes it uses back to their
earliest imported movement, in its transaction. The bootstrap rows are dated today; the seed moves
them to 2026-04-01 (its first day); the tests' `resetTestDb` moves everything to 2000-01-01, and
`helpers/create.ts` creates accounts and envelopes dated then. An account is only checked against its
envelopes (they bound the rest). Movement and periodic updates now delete the allocations before
writing the row. The overflow redirect is dated no earlier than either envelope (`known-issues.md`).
No new index (`rules-enforcement.md`, _Creation dates_).

### 2.2 Starting balances on the envelopes ✔ (2026-12-07)

- Account create takes its envelopes (name and starting balance pairs); the starting balances add up
  to the account's (`SPLIT_SUM_MISMATCH`, a set rule); envelopes created later start at 0
  (`ENVELOPE_STARTING_BALANCE_NOT_ZERO`); starting balances FINAL (triggers). API and frontend
  types change.
- The summary chain's first value already reads the envelope's starting balance
  (`startingBalanceFor`): on a fresh database nothing else changes (decision 3).

**Done 2026-12-07, as built:** `account.create(name, creationDate, startingBalance, envelopes,
description?)`, `envelopes` a list of `NewEnvelopeT` (`{ name, startingBalance }`); **the first is the
default**. The service checks the list (not empty, names, whole cents, no duplicate names, the sum);
`AccountRepository.insertWithEnvelopes` writes the account and its envelopes in one transaction and
re-sums them (`recheckStartingBalances`). `final_account_starting_balance` and
`final_envelope_starting_balance` triggers (the merge's exception comes in 2.3). The tests'
`createAccount` passes one envelope with the account's starting balance.

### 2.3 Envelope merge ✔ (2026-12-07)

- `merge(fromId, intoId)`, the steps in `technical-reference.md` (_Envelope merge_), the
  `write_flags` table for the starting balance, summaries marked `MODIFIED`.
- In the same step (decision 4): delete refuses an envelope in use (`ENVELOPE_IN_USE`); the foreign
  keys from allocations and transfers become `NO ACTION`. Closes `known-issues.md`: _Deleting an
  envelope deletes its transfers_.
- Docs: remove "pending implementation" from `functional-overview.md`, `API_CONTRACT.md` and
  `technical-reference.md`.

**Done 2026-12-07, as built:** `envelopeService.merge` checks (`NOT_FOUND`,
`ENVELOPE_MERGE_INTO_SELF`, `DEFAULT_DELETE`, `REFERENCE_CROSS_ACCOUNT`, `DATE_BEFORE_START`), then
`EnvelopeRepository.merge` writes it under the `merge` write flag and re-sums the owners with a B
allocation (`recheckMergedSums`). Summaries: B gets one for each month A had one (`periodTouched`),
then B's from A's creation month are marked `MODIFIED` (`markModifiedFrom`); the current one takes
the summed budget and cap. The flag also lets through the transfers' envelope FINAL triggers and
`compound_cancelable_allocation_update`; `compound_child_split_allocation_update` is new too (phase
1's gap on an allocation's update closed). Delete counts the uses (`ENVELOPE_IN_USE`, reason: the
counts); `guard_delete_envelope_in_use` gives the code, except while the account is going. IPC
`envelope:merge`. No new index: the two summary queries by envelope scan, as `deleteAllForEnvelope`
already does (rare, and the summaries are due for the rework).

### Maybe in this phase

Other shape changes already decided, if they fit: remove `Category.envelopeId` (`next-steps.md`,
_Work queued_); the `YearMonth` type.

**Done 2026-12-07:** `Category.envelopeId` removed (schema, types, domain, repository, service,
IPC, preload, interfaces, tests, the `angular/` fixtures; `angular_old/` left as it is). The
`YearMonth` type is left for later (`next-steps.md`).

## Then

Reassess (`next-steps.md`, _Order_ step 3).

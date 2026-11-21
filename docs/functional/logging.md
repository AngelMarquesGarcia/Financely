# Logging

How the app logs (built 2026-11-19): the outputs, the format, what each level is for, which errors
get recorded and the logger in each process. How errors travel and are shown is in
`error-handling.md`.

## Overview

**One log, written by the main process** with electron-log, wrapped by `electron/logging.ts` (the
only file that imports it). The renderer has its own `Logger` (`core/logging/logger.ts`): it prints
to DevTools and sends some entries to the main log, labelled `[renderer]`.

- **Outputs:** the terminal console, always; a file when the app is packaged or launched with
  `--log-file` (thresholds and paths below). Past 1 MB the file is rotated to `main.old.log`.
- **Stacks** (`electron/log-format.ts`): the console shows one line per error (the message and its
  first frame from our own code, skipping Node, Electron, zone.js and library frames), the file
  every frame; paths are shortened in both (URLs to the file name, local paths relative to the
  project). An error's causes follow it (_The cause and message of an `AppError`_).
- **Main-process stacks point at the `.ts` sources.** The bundle is `dist/main/app.js`. `main.js` is
  a loader, written by `electron/esbuild.config.mjs`, that turns on source maps first: Node only maps
  files loaded after that call.
- **Renderer stacks point at the bundled chunks** (`chunk-6MB4YTU5.js:123:19`). DevTools shows them
  mapped to the `.ts` sources.
- **Also logged by electron-log:** main-process errors outside a request
  (`errorHandler.startCatching()`, no dialog) and Electron's own events (`eventLogger`, scope
  `electron`: a crashed renderer, an unresponsive window…).
- **From the renderer:** `window.__electronLog.sendToMain()`. That bridge comes from electron-log's
  preload script, which our preload imports (`import 'electron-log/preload'`); it sends one-way over
  IPC (`ipcRenderer.send`). We only type it (`global.d.ts`). The opposite direction (electron-log's
  `ipc` transport, main entries to the renderer's console) is off.
- **Not `electron-log/renderer`:** its logger is a Proxy that answers any property with a log
  function, `then` included, so anything that awaits it (Vitest loading the module) hangs.

## Design

- **Format:** the process, then the level, both padded outside the brackets to their longest value
  (`renderer`, `error`), so every column lines up. The widths are fixed, not measured at run time.
  Then the scope, if any:

  ```
  [2026-11-18 08:19:23.055] [renderer] [error] (AccountPage) Could not load the accounts
  [2026-11-18 08:19:23.060] [main]     [info]  Financely 0.0.53 starting
  ```

- **Renderer: our own logger** (`core/logging/logger.ts`): `error`, `warn`, `info`, `debug`. It
  always prints to the DevTools console; whether an entry also goes to the main log is decided per
  call. It may become an Angular service if it needs state or injection.
- **Main: electron-log.** It logs Electron's own events (renderer crashes, unresponsive windows:
  `eventLogger`), whatever the main process calls it with, and the entries the renderer sends. It
  owns what each output shows and how: level per output, format, file size and rotation.
- **Levels:** `error`, `warn`, `info`, `debug`. No `silly`, and no `verbose` level (see the detail
  switch). What goes in each: the guide below. One event is one entry: more detail about it goes in
  that entry (the detail switch), not in extra entries at lower levels.
- **Thresholds** (the lowest level each output writes), overridable with startup flags. An entry's
  level never changes; only what each output lets through.

  | Output           | Dev                        | Packaged                                       |
  | ---------------- | -------------------------- | ---------------------------------------------- |
  | DevTools console | `debug`                    | `debug`                                        |
  | Terminal console | `debug`                    | `info` (only seen if launched from a terminal) |
  | File             | `info` (with `--log-file`) | `info`                                         |

  The file records what happens in the app, not only problems. (How DevTools works, not a rule of
  ours: it hides `console.debug` until its _Verbose_ level is ticked once; it remembers the choice.)

- **Flags:** `--log-console=<level>`, `--log-file[=<level>]` (no level: the default), `--log-detail`
  (console detailed).

- **Detail switch:** an entry is one line (message and first own frame), or detailed (full stack,
  extra data). The console is one-line by default, the file detailed. A startup flag makes the
  console detailed; a single call can ask for detail too. (Not to be confused with electron-log's
  `verbose` level, which we don't use.)
- **File in dev:** only with `--log-file`, written to a gitignored `logs/` at the
  project root, not in `userData` (`dist/` is build output). The packaged app keeps `userData/logs/`.
- **Retention:** 1 MB per file, plus one archived file (electron-log's default). At ~150 bytes a
  line, 1 MB is ~7,000 lines: months of use at `info`.
- **Scopes** on both sides, as ATRA's `(ActivityComponent) …` prefixes or Spring's
  `LoggerFactory.getLogger(X.class)`: each class or module creates its own scoped logger once
  (`new Logger('AccountPage')`), a small object holding the name and sharing the one set of outputs
  and settings; every entry from it is prefixed `(AccountPage)`. Named by hand: class names are
  minified in production builds.
- **No personal data in the log** (movement names, amounts, notes): ids and counts only.
  electron-log's hooks can filter or rewrite any entry before it's written.
- **Source maps without the source:** `sourcesContent: false` in
  `electron/esbuild.config.mjs`. Stacks still map to the `.ts` files and lines; the installed app
  doesn't ship the TypeScript text, and the maps are a third of the size (`app.js.map` 568 → 185 KB).

### Error kinds

**A code names a rule.** Each `AppErrorCode` says which domain rule was broken
(`MOVEMENT_NAME_REQUIRED`: a movement has a name; `TRANSFER_CROSS_ACCOUNT`: a transfer stays within
one account), so the code alone tells the frontend what to show and whoever reads the log what to
check. A new rule gets a new code. A generic code (`INTEGRITY_CHECK_FAILED`, `UNKNOWN`) names no rule,
so it carries what the rule would have said: a message saying which check failed, or the original
error as its cause.

**Severity stays in the code; the kind stays in the docs.** `ERROR_SEVERITY` (shared) keeps each
code's default severity, and a throw can still override it. The kind isn't in the code: it groups the
codes here, says whose problem each one is, and decides its severity. The frontend only needs the
severity (how to show it), and the backend logs by it.

| Kind      | Meaning                                                                        | Severity  | Logged at | Examples                                                                                       |
| --------- | ------------------------------------------------------------------------------ | --------- | --------- | ---------------------------------------------------------------------------------------------- |
| `content` | A valid request the data refuses: the user's doing, expected                   | `warning` | `info`    | `PERIODIC_NAME_DUPLICATE`, `CONSTRAINT_VIOLATION`, `RESTORE_INVALID_FILE`                      |
| `shape`   | A malformed request: the frontend should never send it, so it's a frontend bug | `error`   | `error`   | `*_NAME_REQUIRED`, `*_AMOUNT_INVALID`, `MOVEMENT_SPLIT_SUM_MISMATCH`, `TRANSFER_SAME_ENVELOPE` |
| `failure` | The backend failed (the 500s)                                                  | `error`   | `error`   | `UNKNOWN`, `BACKUP_FAILED`, `INTEGRITY_CHECK_FAILED`                                           |

`content` means nothing failed, the user just has to change something: a warning. `shape` and
`failure` both mean the code is wrong and should be looked at; they differ only in which side, which
the user doesn't care about: an error. The log level follows the severity the error ends up with
(`warning` → `info`, `error` → `error`), so an overridden severity is logged at its own level.

Until 2026-11-19 every code was `warning` except `UNKNOWN` and `BACKUP_FAILED`; applying the table,
every `shape` and `failure` code is now `error` (a red toast instead of a yellow one).

**The test:** Two criteria help inform the decision:

1.  _is the error the user's fault?_ If the user made the mistake -> content -> warning. If not, then the code is wrong. If the frontend code is wrong -> shape -> error. If the backend code is wrong -> failure -> error.
2.  _could the frontend have prevented it?_ Required fields, formats, ranges, sums within
    the request, and anything the screen has the data to rule out (e.g. `COMPOUND_CROSS_ACCOUNT`: the
    frontend shouldn't let you try): `shape`. What only the database can tell at that moment (duplicates,
    not found, in use) or a file the user picked: `content`. **When in doubt, `shape`:** a false `warn`
    costs a look; a missed frontend bug costs more.

- It commits the frontend to validating every `shape` rule before sending. Until a form does, its
  `shape` errors show up as `error` entries (and error toasts): that's the signal.
- A `shape` error could also come from someone tampering with the renderer. Possible, not expected:
  a false positive to keep in mind, not a case to design for.
- Thrown errors that aren't `AppError`s become `UNKNOWN` and are logged at `error`. A constraint
  error becomes `CONSTRAINT_VIOLATION` (`content`), logged at `info` with SQLite's message (table and
  column, no values).

### Kind of each code (reviewed 2026-11-18)

Applying the test above, leaning `shape` when in doubt. `failure` also covers the backend's own
invariants: a state the database should never be in.

**\*** Reviewed and accepted as that kind, but it depends on how the frontend is built (what a screen
has loaded, where an action is offered): it may change, or be read another way.

**HTTP** is the status code it would be in a web API: a label that groups codes by theme, nothing
sends it.

| HTTP  | Theme                                                                                                                 |
| ----- | --------------------------------------------------------------------------------------------------------------------- |
| `400` | Bad request: a field is missing or malformed, on its own                                                              |
| `403` | Forbidden: never allowed on this item (the default account, envelope, category)                                       |
| `404` | Not found: the item (or the membership) the request names doesn't exist                                               |
| `409` | Conflict: allowed in general, but the current state blocks it (a duplicate, already done, pending tentatives, in use) |
| `422` | Unprocessable: each field is fine, but together, or against the data they point to, they break a rule                 |
| `500` | The backend failed, or found itself in a state it shouldn't be in                                                     |

| Code                                 | Kind        | HTTP | When it's thrown                                                                                                                                                                                                          |
| ------------------------------------ | ----------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MOVEMENT_NAME_REQUIRED`             | `shape`     | 400  | Empty name                                                                                                                                                                                                                |
| `MOVEMENT_AMOUNT_INVALID`            | `shape`     | 400  | Amount isn't a valid number of cents                                                                                                                                                                                      |
| `MOVEMENT_DATE_INVALID`              | `shape`     | 400  | Not a valid date (also for compound children and periodic instances)                                                                                                                                                      |
| `MOVEMENT_CATEGORY_REQUIRED`         | `shape`     | 400  | No category                                                                                                                                                                                                               |
| `MOVEMENT_ENVELOPE_REQUIRED`         | `shape`     | 400  | Empty envelope allocation                                                                                                                                                                                                 |
| `MOVEMENT_ID_INVALID`                | `shape`     | 400  | Bulk delete given ids that aren't positive integers                                                                                                                                                                       |
| `MOVEMENT_PREVIOUS_MONTH_TENTATIVE`  | `content`\* | 409  | Creating a confirmed movement, or confirming one, while the account's previous month still has a tentative. The frontend can prevent it: the previous month's summary has a `tentative` flag (later months aren't marked) |
| `MOVEMENT_NOT_TENTATIVE`             | `shape`     | 409  | Confirming a movement that isn't tentative: only tentatives may be sent                                                                                                                                                   |
| `MOVEMENT_SPLIT_SUM_MISMATCH`        | `shape`     | 422  | Split shares don't add up to the total                                                                                                                                                                                    |
| `MOVEMENT_SPLIT_AMOUNT_INVALID`      | `shape`     | 400  | A split share isn't a positive amount                                                                                                                                                                                     |
| `MOVEMENT_SPLIT_ENVELOPE_INVALID`    | `shape`     | 400  | A split share's envelope id isn't valid                                                                                                                                                                                   |
| `MOVEMENT_NOT_FOUND`                 | `shape`     | 404  | A request names a movement that doesn't exist (see _Not found_ below)                                                                                                                                                     |
| `PERIODIC_NAME_REQUIRED`             | `shape`     | 400  | Empty name                                                                                                                                                                                                                |
| `PERIODIC_NAME_DUPLICATE`            | `content`   | 409  | Another periodic movement has that name                                                                                                                                                                                   |
| `PERIODIC_AMOUNT_INVALID`            | `shape`     | 400  | Amount isn't a valid number of cents                                                                                                                                                                                      |
| `PERIODIC_DAY_INVALID`               | `shape`     | 400  | Day of the month out of range                                                                                                                                                                                             |
| `PERIODIC_ACCOUNT_REQUIRED`          | `shape`     | 400  | No account                                                                                                                                                                                                                |
| `PERIODIC_CATEGORY_REQUIRED`         | `shape`     | 400  | No category                                                                                                                                                                                                               |
| `PERIODIC_ENVELOPE_REQUIRED`         | `shape`     | 400  | No envelope, or an envelope from another account                                                                                                                                                                          |
| `PERIODIC_NOT_FOUND`                 | `shape`     | 404  | A request names a periodic movement that doesn't exist                                                                                                                                                                    |
| `PERIODIC_DELETE_HAS_INSTANCES`      | `content`\* | 409  | Deleting one that already created movements. A periodic movement doesn't hold its instances, so a screen that offers delete without its detail can't know                                                                 |
| `PERIODIC_DATE_FUTURE`               | `shape`     | 422  | Creating an instance for a future date: the screen shouldn't offer it                                                                                                                                                     |
| `PERIODIC_ALREADY_INSTANTIATED`      | `shape`     | 409  | "Create now" when this month's instance exists: the button belongs to that periodic movement, so the screen has its last month created                                                                                    |
| `COMPOUND_NAME_REQUIRED`             | `shape`     | 400  | Empty name                                                                                                                                                                                                                |
| `COMPOUND_NOT_FOUND`                 | `shape`     | 404  | A request names a compound that doesn't exist                                                                                                                                                                             |
| `COMPOUND_TOO_FEW_CHILDREN`          | `shape`     | 422  | Fewer than two movements                                                                                                                                                                                                  |
| `COMPOUND_CROSS_ACCOUNT`             | `shape`     | 422  | Movements from different accounts                                                                                                                                                                                         |
| `COMPOUND_CHILD_SPLIT`               | `shape`     | 422  | A split movement as a child                                                                                                                                                                                               |
| `COMPOUND_CHILD_PERIODIC`            | `shape`     | 422  | A periodic instance as a child                                                                                                                                                                                            |
| `COMPOUND_CHILD_TENTATIVE`           | `shape`     | 422  | A tentative movement as a child                                                                                                                                                                                           |
| `COMPOUND_CHILD_ALREADY_PARENTED`    | `shape`     | 409  | A movement already in another compound                                                                                                                                                                                    |
| `COMPOUND_CHILD_NOT_MEMBER`          | `shape`     | 404  | Removing a movement that isn't in the compound                                                                                                                                                                            |
| `COMPOUND_CANCELABLE_MULTI_ENVELOPE` | `shape`     | 422  | A cancelable compound's movements in more than one envelope                                                                                                                                                               |
| `COMPOUND_OWNER_MONTH_INVALID`       | `shape`     | 422  | Owner month half set, or not one of the children's months                                                                                                                                                                 |
| `COMPOUND_ANOMALY_CHILD_CONFLICT`    | `shape`     | 409  | Un-marking a child as anomalous while its compound is anomalous                                                                                                                                                           |
| `CATEGORY_NAME_REQUIRED`             | `shape`     | 400  | Empty name                                                                                                                                                                                                                |
| `CATEGORY_DELETE_DEFAULT`            | `shape`     | 403  | Deleting the default category: the screen shouldn't offer it                                                                                                                                                              |
| `CATEGORY_NO_DEFAULT`                | `failure`   | 500  | No default category exists to move movements to: the database is in a state it shouldn't be                                                                                                                               |
| `CATEGORY_NOT_FOUND` (new)           | `shape`     | 404  | A request names a category that doesn't exist (`category:getById`)                                                                                                                                                        |
| `ACCOUNT_NAME_REQUIRED`              | `shape`     | 400  | Empty name                                                                                                                                                                                                                |
| `ACCOUNT_DELETE_DEFAULT`             | `shape`     | 403  | Deleting the default account: the screen shouldn't offer it                                                                                                                                                               |
| `ACCOUNT_NOT_FOUND`                  | `shape`     | 404  | A request names an account that doesn't exist                                                                                                                                                                             |
| `ENVELOPE_NAME_REQUIRED`             | `shape`     | 400  | Empty name                                                                                                                                                                                                                |
| `ENVELOPE_ACCOUNT_REQUIRED`          | `shape`     | 400  | No account                                                                                                                                                                                                                |
| `ENVELOPE_UPDATE_DEFAULT`            | `shape`     | 403  | Changing a locked field of a default envelope                                                                                                                                                                             |
| `ENVELOPE_DELETE_DEFAULT`            | `shape`     | 403  | Deleting a default envelope: the screen shouldn't offer it                                                                                                                                                                |
| `ENVELOPE_NO_ACCOUNT`                | (removed)   |      | Goes away with `envelopes.account_id NOT NULL` (below). Its other case, an envelope that doesn't exist, becomes `ENVELOPE_NOT_FOUND`                                                                                      |
| `ENVELOPE_ACCOUNT_NO_DEFAULT`        | `failure`   | 500  | The envelope's account has no default envelope: the database is in a state it shouldn't be                                                                                                                                |
| `ENVELOPE_ORPHAN_DEFAULT`            | (removed)   |      | Goes away with `envelopes.account_id NOT NULL` (below)                                                                                                                                                                    |
| `ENVELOPE_NOT_FOUND`                 | `shape`     | 404  | A request names an envelope that doesn't exist                                                                                                                                                                            |
| `ENVELOPE_BUDGET_NEGATIVE`           | `shape`     | 400  | Negative budget                                                                                                                                                                                                           |
| `ENVELOPE_MAXSAVINGS_NEGATIVE`       | `shape`     | 400  | Negative savings cap                                                                                                                                                                                                      |
| `ENVELOPE_OVERFLOWS_TO_SELF`         | `shape`     | 422  | An envelope set to overflow into itself                                                                                                                                                                                   |
| `TRANSFER_SAME_ENVELOPE`             | `shape`     | 422  | From and to are the same envelope                                                                                                                                                                                         |
| `TRANSFER_AMOUNT_INVALID`            | `shape`     | 400  | Amount isn't a valid number of cents                                                                                                                                                                                      |
| `TRANSFER_CROSS_ACCOUNT`             | `shape`     | 422  | Envelopes from different accounts                                                                                                                                                                                         |
| `TRANSFER_DATE_INVALID`              | `shape`     | 400  | Not a valid date                                                                                                                                                                                                          |
| `TRANSFER_NOT_FOUND`                 | `shape`     | 404  | A request names a transfer that doesn't exist                                                                                                                                                                             |
| `PERIODSUMMARY_NOT_FOUND`            | `shape`     | 404  | Editing the notes of a month that has no summary. (The getter returns `null` instead, below)                                                                                                                              |
| `TAG_TYPE_REQUIRED`                  | `shape`     | 400  | Empty tag type                                                                                                                                                                                                            |
| `TAG_NAME_REQUIRED`                  | `shape`     | 400  | Empty tag name                                                                                                                                                                                                            |
| `TAG_NOT_FOUND` (new)                | `shape`     | 404  | A request names a tag that doesn't exist (`tag:getById`)                                                                                                                                                                  |
| `EXPORT_CONTAINS_TENTATIVE`          | `content`   | 409  | Exporting while there are tentative movements; the user must confirm them first                                                                                                                                           |
| `IMPORT_ACCOUNT_HAS_TENTATIVE`       | `content`   | 409  | Importing into an account with tentative movements; same                                                                                                                                                                  |
| `IMPORT_MISSING_COLUMNS`             | `content`   | 422  | The CSV the user picked lacks required columns                                                                                                                                                                            |
| `RESTORE_INVALID_FILE`               | `content`   | 422  | The file the user picked isn't a valid backup                                                                                                                                                                             |
| `CONSTRAINT_VIOLATION`               | `content`   | 409  | A SQLite constraint failed: in practice a duplicate name (accounts, envelopes, categories)                                                                                                                                |
| `INCORRECT_PARAMETERS`               | (removed)   |      | Split into the three codes below (_Integrity checks_)                                                                                                                                                                     |
| `PERIODSUMMARY_ALREADY_EXISTS` (new) | `shape`     | 409  | Creating a summary for a period that has one. A screen that offers it has tried to load that period's summary first                                                                                                       |
| `PERIODSUMMARY_PERIOD_EMPTY` (new)   | `shape`     | 422  | Creating a summary for a period with no movements and no transfers                                                                                                                                                        |
| `INTEGRITY_CHECK_FAILED` (new)       | `failure`   | 500  | One of the backend's own checks on its own data failed: a state its queries or the database should never produce. Always thrown with a message saying what was found (_Integrity checks_)                                 |
| `BACKUP_FAILED`                      | `failure`   | 500  | Writing the backup failed                                                                                                                                                                                                 |
| `UNKNOWN`                            | `failure`   | 500  | Anything unexpected                                                                                                                                                                                                       |

**Not found** (decided 2026-11-19). Neither side ever makes up an id: every id the frontend sends
came from an item the backend gave it, and every id the backend uses came from a request or from
another row. So an id that isn't found always means **someone's data is out of date**, never a typo.
Which code it gets depends on whose:

| The id came from…                                                                                                                | Whose data is stale                          | Code                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The caller: a parameter, or an object built from ids (a `Period`)                                                                | The caller's (for a request, the frontend's) | `*_NOT_FOUND` (`shape`, 404): "what you gave me doesn't exist"                                                                                                                 |
| The method itself: an id read from a stored row (a movement's envelope), or anything looked up after the parameters were checked | The backend's                                | `INTEGRITY_CHECK_FAILED`, with a message: "your request was fine, but something it needed is missing" (`'envelope 7 of movement 12 not found in PeriodSummaryService.create'`) |

The rule applies to every method, not only to requests. How the code follows it:

- **Getters return nothing** (`null` or `undefined`), never a not-found error: finding nothing is an
  answer, not a failure. `periodSummaryService.getByPeriod` used to throw `PERIODSUMMARY_NOT_FOUND`
  (also when the summary deleted itself while being cleaned); it returns `null` now.
- **Whoever needs the item turns that into an error.** The get-by-id handlers (`account:getById`,
  `movement:getById`…) wrap the getter in `found()` (`electron/ipc/ipc-utils.ts`), which throws the
  `*_NOT_FOUND` (`CATEGORY_NOT_FOUND` and `TAG_NOT_FOUND` were added for theirs). A mutation that
  names a missing id (delete, update, confirm, add to a compound, the envelopes of a transfer…)
  throws `*_NOT_FOUND`.
- **Parameters are checked on entry** (a public method's first lines); everything looked up after
  that is the method's own, so a missing one is `INTEGRITY_CHECK_FAILED`.
- **A month without a summary isn't stale data:** a `Period` names an account and an envelope, not a
  summary. `periodSummary:getByPeriod` returns `null` for it, after checking the period's account
  and envelope as parameters. To revisit with the rework, where every month has a row.
- **The two channels that take a period** (`periodSummary:create`, `periodSummary:getByPeriod`)
  check it in the handler (`periodSummaryService.checkPeriod`): the account exists
  (`ACCOUNT_NOT_FOUND`), and the envelope exists and belongs to that account (`ENVELOPE_NOT_FOUND`,
  a missing membership as in the 404 row). `create` used not to check (bug 4 in
  `period-summaries.md`). Internal callers don't: their periods come from stored movements.

**The grey zone:** one service calling another with an id it read from a row. The callee sees a
parameter and throws `*_NOT_FOUND`, though from the caller's side it's `INTEGRITY_CHECK_FAILED`. Where
it matters, the caller catches the `*_NOT_FOUND` and rethrows `INTEGRITY_CHECK_FAILED` with it as the
cause; elsewhere the label is left as is. Both are severity `error` and logged at `error`, so a wrong
label only costs a moment's confusion when reading the log, not a missed bug. Most such links are
foreign keys, which SQLite enforces (better-sqlite3 turns `foreign_keys` on by default), so a
dangling id in a stored row is already rare.

**Integrity checks.** `INCORRECT_PARAMETERS` covered four cases, all in the summary code, and is
gone:

| Case                                                                | Becomes                                                                                                                                 |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `create` for a period that already has a summary                    | `PERIODSUMMARY_ALREADY_EXISTS`                                                                                                          |
| `create` for a period with no movements and no transfers            | `PERIODSUMMARY_PERIOD_EMPTY`                                                                                                            |
| A movement in a summary isn't in its envelope (`amountForEnvelope`) | `amountForEnvelope` is a getter returning `number \| undefined` (like `Movement.amountFor`); its caller throws `INTEGRITY_CHECK_FAILED` |
| A movement in a summary is from another account (`buildSummary`)    | `INTEGRITY_CHECK_FAILED`                                                                                                                |

The last two can't come from the frontend: the movements come from the backend's own queries, which
filter by the period's account and envelope. `markDirty` finding no summary (every caller checks
first) is `INTEGRITY_CHECK_FAILED` too, and so are the summary code's own account and envelope
lookups (`buildSummary`, `startingBalanceFor`). Only the error codes changed: the summary engine's
behaviour is left for its rework (`functional/period-summaries.md`), including the empty-period
throw that cleaning catches to delete a summary.

`INTEGRITY_CHECK_FAILED` is for checks that guard against our own bugs. `CATEGORY_NO_DEFAULT` and
`ENVELOPE_ACCOUNT_NO_DEFAULT` are the same kind of thing but keep their own codes.

**`envelopes.account_id` is `NOT NULL`.** Every envelope belongs to an account: one can only be
created with one (`ENVELOPE_ACCOUNT_REQUIRED`), there's always a default account, and deleting an
account cascades to its envelopes. Nothing documented a reason for the column being nullable. The
`accountId` types are `number`, and `ENVELOPE_NO_ACCOUNT` and `ENVELOPE_ORPHAN_DEFAULT` were removed;
deleting an envelope that doesn't exist throws `ENVELOPE_NOT_FOUND` (`SCHEMA_VERSION` stays 1).

### Which errors the main log records

- **The `handle()` wrapper logs every failure,** since it's the one place every request passes (a
  rule at each call site can't be enforced): an `AppError` at its severity's level, a constraint
  error at `info` (with SQLite's message: table and column, no values), any other error at `error`;
  each with the channel, the time taken and the error itself (its stack and cause). Nothing thrown
  in a handler gets past it. The one thing that fails after it is a return value IPC can't clone:
  the renderer gets a plain `Error`, which is then a frontend error (below).
- **The renderer never forwards an `AppError`** (`instanceof AppError`): the backend already logged
  it. It prints it to DevTools and shows it (a toast, or however the caller decides).
- **The renderer forwards unhandled frontend errors** (anything that isn't an `AppError`), at `error`,
  except those matching an ignore list for known noise (`IGNORED_FRONTEND_ERRORS`, starts empty):
  opt-out, since the log file is the only record of a frontend bug in an installed app.
  `NOTIFIABLE_FRONTEND_ERRORS` decides which get a toast in production (both lists in
  `core/errors/app-error-handler.ts`).
- **Plus whatever a call sends explicitly** (a handled error the caller wants on record, a milestone).
- **Whether the frontend handled an `AppError` isn't recorded.** Handled cases are shown or logged in
  the frontend however the handler decides.

Relying on the global handler to show an `AppError` (catching only the ones a caller does something
with) is a normal pattern, not a problem: being unhandled never raises an `AppError`'s level. The
backend has already logged it at its severity's level.

### Level guide

The test: **who needs to act, and when?**

| Level   | Meaning                                                  | Examples                                                                                                                                                              |
| ------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `error` | Something failed that shouldn't have: a bug or a failure | `AppError`s of severity `error` (`shape`, `failure`), a startup failure, a renderer crash, unhandled frontend errors (not `AppError`s)                                |
| `warn`  | Something was off, but the app coped                     | A corrupt setting reset to its default, a fallback used, an import row that couldn't be read and was skipped                                                          |
| `info`  | Milestones and changes, a few lines per user action      | App started (version), database migrated, backup written, restore done, import committed (count), movement 123 deleted, `AppError`s of severity `warning` (`content`) |
| `debug` | Detail for hunting a bug: frequent and internal          | Every IPC call (channel, duration, outcome), every SQL statement, navigation                                                                                          |

**`debug` comes from three hooks, not hundreds of calls:**

- every IPC call: one line in the `handle()` wrapper (`account:getAll ok in 3 ms`; a failure is its
  own entry, above);
- every SQL statement, scope `sql`: better-sqlite3's `verbose` option calls
  `DatabaseService.onStatement` with each statement's SQL, which `main.ts` sets (on one line) only
  when some output writes `debug` (`logsAt('debug')`). Values are bound with `?`, so they aren't in
  it;
- navigation, scope `Router`: one subscription to Angular's router events
  (`core/logging/navigation-logging.ts`, an app initializer). DevTools only.

That's also why `debug` crowds a log: a single dashboard load is about ten IPC calls and dozens of
statements.

### The cause and message of an `AppError`

`new AppError(code, { severity?, cause?, message? })`. Two different situations, two options:

- **`cause`: an error we caught** and turn into a specific code (the standard `Error` option). The
  service only throws; the wrapper logs the code with the cause, as one entry. The backup handler
  (`electron/ipc/database.handler.ts`) throws `BACKUP_FAILED` with the copy's error as its cause.
- **`message`: what our own check found** (`'movement 12 is in account 2, the period is account 1'`).
  It goes in `Error.message` after the code (`INTEGRITY_CHECK_FAILED: movement 12…`), so it's in the
  stack's first line too; without it, the message is the code alone. Ids and counts only, no
  personal data.

**Both stay in the main process:** the envelope carries only code and severity, and the renderer's
copy is rebuilt from them. (`electron/tsconfig.json`'s `lib` includes `es2022.error` for the
`cause` option's types; Node supports it.)

**How the log writes them** (`describeError` in `electron/log-format.ts`): the error's
`name: message`, then where it was thrown, then its cause, recursively (up to five levels, since a
cause can form a cycle). One line, each cause after `←`:

```
[…] [main]     [error] (ipc) dev:fail failed in 0 ms · AppError: INTEGRITY_CHECK_FAILED: test: envelope 7 of movement 12 not found at <anonymous> (electron\ipc\dev.handler.ts:25:15)
[…] [main]     [error] (ipc) dev:fail failed in 0 ms · AppError: BACKUP_FAILED at <anonymous> (electron\ipc\dev.handler.ts:33:17) ← Error: Test: EACCES: permission denied at <anonymous> (electron\ipc\dev.handler.ts:31:17)
```

Detailed (the file, or `--log-detail`) prints every frame and each cause after `Caused by:`.

### Interface

**The contract, shared by both processes** (`shared/logging.ts`). The caller writes the message
(template strings for ids and counts); an error is passed as itself, so its stack can be printed.

```ts
export const LOG_LEVELS = ['error', 'warn', 'info', 'debug'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface LogOptions {
  /** Print the error's whole stack (and causes), not one line, whatever the output's setting. */
  detailed?: boolean;
}

export interface LoggerApi<O extends LogOptions = LogOptions> {
  error(error: unknown, options?: O): void;
  error(message: string, error?: unknown, options?: O): void;
  // warn, info and debug: the same two forms
  /** The same, at a level picked at run time (e.g. from an error's severity). */
  log(level: LogLevel, message: string, error?: unknown, options?: O): void;
}

/** The level an AppError is logged at, from its severity. */
export const SEVERITY_LOG_LEVEL: Record<ErrorSeverity, LogLevel> = {
  warning: 'info',
  error: 'error',
};
```

- **Every level takes the same arguments:** an error alone, or a message with the error behind it
  (if any). The first argument decides: a string is the message. (`info` and `debug` were first
  planned as message-only; the same form everywhere is simpler, and the wrapper logs `content`
  `AppError`s at `info` with the error.)
- The options object holds only the switches, rarely used; positional booleans
  (`log.error(e, true, false)`) wouldn't say what they mean.
- A message with options and no error: `log.info('Started', undefined, options)`. The error is
  `unknown` (that's what `catch` gives), so an options object in its place can't be told apart from
  an error.
- A caught string (`throw 'x'`) passed alone is taken as a message: harmless.

**Each process has a `Logger` class implementing it.** Each class or module creates its own, once,
with its scope; the constructor is the factory (no caching needed, so no static `Logger.for()`):

```ts
private readonly log = new Logger('AccountPage'); // a component or service
const log = new Logger('ipc'); // a module (ipc-utils.ts)
```

Scopes are named by hand (class names are minified in production builds). In use: `app` (startup),
`ipc`, `sql`, `logging`, `electron` (Electron's events) in the main process; `ErrorHandler`,
`Router`, `Startup` in the renderer.

**Renderer** (`angular/src/app/core/logging/logger.ts`):

```ts
export interface RendererLogOptions extends LogOptions {
  /**
   * Also write it to the main log. Default: true for error and warn, false for info and debug;
   * false whenever the error is an AppError (the backend logged it), unless set to true here.
   */
  send?: boolean;
}

export class Logger implements LoggerApi<RendererLogOptions> {
  constructor(readonly scope: string) {}
  // error, warn, info, debug, log: as LoggerApi

  /** Prints to DevTools, then forwards to the main log if it's to be sent. */
  private write(level: LogLevel, args: unknown[]): void;
}
```

- **Attributes:** `scope` only. Module constants: `DEFAULT_SEND: Record<LogLevel, boolean>`.
- **DevTools:** `console.error|warn|info|debug('(Scope) message', error)`, passing the `Error` itself,
  so DevTools shows its stack mapped to the `.ts` sources and clickable.
- **Main log** (when sent): over the `__electronLog` bridge, with the level, scope, message, the
  error as text (`toLoggable`: an `Error` as its stack, an `AppError` as just `AppError: CODE`, since
  its stack always points at `ElectronService`'s `unwrap`) and `detailed`; the main process formats it
  like its own entries.
- **The `AppError` rule lives here:** an entry whose error is an `AppError` isn't sent unless the call
  says `send: true`, so a caller that logs a handled `AppError` can't log it twice by accident.
- No settings: DevTools always gets every level; its own filter hides what you don't want. Outside
  Electron (no bridge) it only prints.

**Main** (`electron/logging.ts`), a thin layer over electron-log:

```ts
export interface LogConfig {
  console: { level: LogLevel; detailed: boolean };
  /** null: no file. The file is always detailed. */
  file: { level: LogLevel; path: string } | null;
  /** Flags that couldn't be read; warned about once logging is set up. */
  problems: string[];
}

/** From the flags and whether the app is packaged; the defaults are the thresholds table above. */
export function readLogConfig(
  argv: string[],
  isPackaged: boolean,
  dirs: { userData: string; projectRoot: string },
): LogConfig;

/** Once, at startup: outputs, format, rotation, startCatching(), eventLogger, renderer entries. */
export function initLogging(config: LogConfig): void;

/** True if some output writes `level` (e.g. to skip building debug text nobody sees). */
export function logsAt(level: LogLevel): boolean;

export class Logger implements LoggerApi {
  constructor(readonly scope: string);
  // error, warn, info, debug, log: as LoggerApi
}
```

- **`readLogConfig` is pure** (the directories are passed in), so it's unit-tested; `main.ts` calls
  it with `process.argv`, `app.isPackaged` and `app.getPath('userData')`. A flag with a level that
  doesn't exist keeps the default and is reported (`problems`), not silently ignored.
- **Attributes:** `scope` only. Each entry goes to electron-log's `processMessage` with the level,
  scope and `detailed`. A `Logger` can be created at module load, before `initLogging()`: the
  outputs are configured globally, not per logger.
- **The format** replaces electron-log's transforms on both outputs with one function
  (`formatLine`): `[time] [process] [level] (scope) text`, an error after `·`.
- **Fixed, not options:** the format and column widths, rotation (1 MB + 1 archive), the file always
  detailed.
- **Not exposed:** electron-log itself (transports, hooks, its `verbose` and `silly` levels). Only
  `logging.ts` imports it, so it could be swapped without touching callers.

**Examples:**

```ts
// ipc-utils.ts
const log = new Logger('ipc');
log.debug(`${channel} ok in ${ms}`);
log.log(SEVERITY_LOG_LEVEL[result.severity], `${channel} failed in ${ms}`, e);

// a component
this.log.info(`Account ${id} created`); // DevTools only
this.log.warn('Could not load the accounts', e); // DevTools and the main log (e isn't an AppError)

// the global handler
this.log.error('Unhandled', error, { send: !matches(IGNORED_FRONTEND_ERRORS, error) });
```

```
[…] [main]     [info]  (app) Financely 0.0.53 starting
[…] [main]     [debug] (ipc) account:getAll ok in 0 ms
[…] [main]     [error] (ipc) dev:fail failed in 0 ms · AppError: ACCOUNT_NAME_REQUIRED at <anonymous> (electron\ipc\dev.handler.ts:22:15)
[…] [renderer] [error] (ErrorHandler) Unhandled · Error: Test: frontend error in a click handler at Object.run (chunk-V2ABHBQ5.js:133:19)
```

**The global handler** uses it too: an `AppError` at its severity's level (not sent); any other error at
`error`, sent unless it matches `IGNORED_FRONTEND_ERRORS`.

**`AppError` stacks:** the backend didn't log an `AppError` before 2026-11-19, and the renderer's copy
is sent as just its code (its stack points at `unwrap`). With the wrapper logging the `AppError`
itself, the main log has where each one was thrown.

### Test page

`/test/logging-and-errors` (dev only; it was `/test/errors`): every error path (`dev:fail`'s cases:
each kind of `AppError`, with a message, with a cause, a constraint error, an unexpected error,
errors outside a request) and the renderer logger (each level, `send`, `detailed`, a handled
`AppError`, another scope), each saying what should appear where.

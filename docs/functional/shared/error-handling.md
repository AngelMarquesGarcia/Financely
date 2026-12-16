# Error handling

How errors travel from the backend to the user, and what gets logged. Agreed 2026-11-15, implemented
2026-11-17; logging reworked 2026-11-19 (`logging.md`). The successful request, step by step, is in
`communication-flow.md`.

## The flow

1. **Services throw.** `throw new AppError(code)`, or `new AppError(code, { severity, cause, message })`
   (`shared/error-codes.ts`): `severity` overrides the code's default for that case, `cause` is an
   error that was caught and turned into this code, `message` is what a check found (mostly ids and
   counts). `cause` and `message` are for the log; they never leave the main process.
2. **The backend wrapper catches.** Every handler is registered with `handle(channel, fn)`
   (`electron/ipc/ipc-utils.ts`), the only place that calls `ipcMain.handle`. `fn` gets
   `(event, ...args)`: `event` describes who sent the request (`event.sender` is the calling window),
   the rest are the renderer's arguments. It can be sync or async (async when it awaits something: a
   file dialog, a file read, the database backup). The wrapper turns the outcome into an envelope
   (`shared/ipc-result.ts`; why not a rejected call: `DEC-14`):

   ```ts
   type IpcResult<T> =
     | { ok: true; data: T } // IpcSuccess<T>
     | {
         ok: false;
         code: AppErrorCode;
         severity: ErrorSeverity;
         details?: ErrorDetail[];
         reason?: string;
       }; // IpcFailure
   ```

   - An `AppError` keeps its code, severity, details and reason (_Error details_ below).
   - A SQLite constraint error (its `code` starts with `SQLITE_CONSTRAINT`) becomes the code it maps
     to (`electron/repository/sqlite-errors.ts`; `rules-enforcement.md`, _Mapping its errors to
     codes_): a trigger's or named `CHECK`'s own code, `NOT NULL` → `FIELD_REQUIRED`, `UNIQUE` →
     `DUPLICATE`, a foreign key → `REFERENCE_INVALID`, anything else `CONSTRAINT_VIOLATION`. The
     mapped `AppError` is what gets logged, with the SQLite error as its cause.
   - **Each request runs in one transaction** (`handle`'s `transaction` option, on by default): a
     throw undoes every write the request made (`rules-enforcement.md`, _Transactions_).
   - Anything else becomes `UNKNOWN`. Internals (stack, SQL, paths) never reach the renderer.

   **Every failure is logged here**, in the main process, with the channel and the error itself (its
   stack and cause): at its severity's level (`warning` → `info`, `error` → `error`; `UNKNOWN` is
   `error`). A call that works gets a `debug` line. See `logging.md` (_Which errors the main log
   records_).

   The renderer never gets a rejected call from a handler: failures arrive as `ok: false`.

3. **`ElectronService` unwraps.** Every method goes through its private `call()`, which unwraps on the
   Promise itself (`request.then(unwrap)`): `ok: true` gives the data; `ok: false` rejects with an
   `AppError` rebuilt from the **code, severity, details and reason the backend sent**. So a call either returns a
   correct value or fails; it never returns an error as a value. Calls start right away, not on
   subscribe, and because the unwrapping is on the Promise, a failed call nobody subscribed to still
   reaches the global handler.
4. **The caller handles it** (an `error:` callback or `catchError`): an inline message, a toast, or
   explicitly nothing. `NotificationService.notifyError(error, options?)` shows a caught error the
   same way the global handler does: a toast by default, of the error's severity, titled with its
   text. Options: `as: 'popup'` (with `text` as the body), `type` and `title` to override. It only
   shows; it never logs or rethrows.
5. **The global `ErrorHandler` is the fallback**
   (`angular/src/app/core/errors/app-error-handler.ts`) for whatever no caller handled (`DEC-15`).
   `app.config.ts` swaps it in for Angular's default; Angular calls it by itself.
   `provideBrowserGlobalErrorListeners()` sends it errors thrown outside Angular's own code too
   (e.g. an observable subscribed without an `error:` callback). It **logs every error that reaches
   it** (errors a caller handled never do) with its `Logger` (scope `ErrorHandler`): an `AppError`
   at its severity's level, to DevTools only (the backend logged it); any other error at `error`,
   also sent to the main log unless an `IGNORED_FRONTEND_ERRORS` rule matches. Then:
   - **An `AppError` is always shown** (`notifyError`): it came from a call the user made.
   - **Any other error (a frontend error) is only logged**, unless a rule in
     `NOTIFIABLE_FRONTEND_ERRORS` (same file) matches; then it gets a generic "Something went wrong"
     error toast. Most frontend errors are noise the user can't act on (ATRA had plenty). The
     list starts empty and grows as relevant ones turn up.
   - **In dev builds**, every other frontend error is also toasted, prefixed `Dev:`, so bugs get
     noticed and either fixed or added to the list.

   It's a fallback: it tells the user, but it doesn't fix the screen's state (a spinner can stay
   stuck), so callers handle errors wherever state depends on them.

**Outside a request.** A main-process error that isn't part of a call never goes through the wrapper:
electron-log's `errorHandler.startCatching()` logs it (no dialog). A **startup failure** (e.g. the
database migration) is caught in `main.ts`: logged, shown in a native error box
(`dialog.showErrorBox`, since there's no window yet for a toast), and the app quits.

## The paths an error can take

The successful request, step by step, is in `communication-flow.md`. Every path below can be tried
by hand on the dev-only `/test/logging-and-errors` page, which says what each one should do and where to look;
its backend cases use the dev-only `dev:fail` call (`electron/ipc/dev.handler.ts`).

**A backend error during a request:**

1. The service throws.
2. The wrapper rolls back the request's transaction, turns the error into `{ ok: false, code,
severity, details?, reason? }` and logs it, with the channel, at its severity's level. Anything
   that isn't an `AppError` (or a SQLite constraint error, which is mapped to its code) is sent as
   `UNKNOWN`: the equivalent of
   an HTTP 500, something that went wrong and shouldn't have. (Anything that could be foreseen should
   be an `AppError` with its own code instead.)
3. `ElectronService` rebuilds the `AppError` and the call's Observable errors with it.
4. **Handled** by the caller: the caller decides what to show (often `notifyError`) and whether to
   log it in DevTools.
5. **Unhandled**: it reaches the global handler, which prints it to DevTools (not to the main log:
   the backend already logged it) and always shows it as a toast.

**A frontend error** (a bug, a failed render, anything that isn't an `AppError`):

1. **Handled** (caught in a `try/catch` or an `error:` callback): the code that caught it decides.
2. **Unhandled**: it reaches the global handler, which first logs it (DevTools, and sent to the main
   log unless an `IGNORED_FRONTEND_ERRORS` rule matches), then shows a toast only if a
   `NOTIFIABLE_FRONTEND_ERRORS` rule matches (or, in dev builds, always, prefixed `Dev:`).

The global handler logs **every error that reaches it**; an `AppError` only to DevTools, since the
backend logged it already. What it shows is a separate choice (above).

**Recommendation for handled errors:** code that handles an error itself should still log it with its
`Logger` (`this.log.error(…)`, or `warn` for an expected one) before dealing with it, unless there's a
reason not to. A frontend error then reaches the main log too; a handled `AppError` stays in DevTools
(the backend logged it). A recommendation, not a rule.

## What gets logged, when

| Error                              | Main log                                                     | DevTools                               | Shown                                      |
| ---------------------------------- | ------------------------------------------------------------ | -------------------------------------- | ------------------------------------------ |
| Any backend error during a request | The wrapper, at its severity's level (error, cause, channel) | If unhandled, or if the caller logs it | As an `AppError` (`UNKNOWN` if unexpected) |
| Frontend error, handled            | If the caller logs it (recommended)                          | If the caller logs it                  | However the caller decides                 |
| Frontend error, unhandled          | The global handler, at `error` (unless ignored)              | Yes                                    | If a rule matches; in dev always, `Dev:`   |
| Backend error outside a request    | `startCatching()`                                            | No                                     | No                                         |
| Electron's own events (crashes…)   | `eventLogger`                                                | No                                     | No                                         |
| Startup failure                    | `main.ts`                                                    | No                                     | Native error box, then the app quits       |

Every backend error is logged once, by the backend, where its stack and cause are. The renderer never
sends an `AppError` to the main log.

Where to read each side: **renderer errors in DevTools** (and, forwarded, in the main log); **main
process errors in the terminal that launched the app, or the log file.**

## What crosses IPC

- **Renderer → main:** the request's arguments (`invoke`, structured clone), and the log entries
  the renderer's `Logger` sends (electron-log's one-way `__ELECTRON_LOG__` channel; an `Error` as
  its stack text).
- **Main → renderer:** the `IpcResult` envelope. A failure carries only `code` and `severity`: never a
  message, stack, SQL or path. A handler never rejects the call. The main process's log lines aren't
  sent to DevTools (that needs `electron-log/renderer`, which isn't used): read them in the terminal
  or the log file.

## Logging

One log, written by the main process with **electron-log**; the renderer has its own `Logger` that
prints to DevTools and sends some entries there. Everything about it (outputs, flags, format, levels,
which errors get recorded, the interface) is in `logging.md`.

> **Gotcha: DevTools hides `console.debug`.** Chrome's DevTools (Electron's too) files
> `console.debug` under its _Verbose_ level, which is off by default: `debug` entries print but
> don't show. Tick _Verbose_ in the console's level dropdown once; DevTools remembers it.

## Severity

A shared table (`ERROR_SEVERITY`, `shared/error-codes.ts`) gives each `AppErrorCode` its default
severity. A failure is only ever a `warning` or an `error`; `info` and `success` aren't failures. The
test: **is it the user's doing, or the code's?** (revised 2026-11-19; each code's fault is in
`rules.md`, _Rules inventory_; the faults in `logging.md`, _Fault_).

| Severity  | When                                                                                                                                              | Examples                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `warning` | The user's doing (fault `user`): a valid request the data refuses; the user can fix it                                                            | `DUPLICATE`, `MOVEMENT_TENTATIVE_NOT_LAST`, `ENVELOPE_IN_USE` |
| `error`   | The code's: a request the frontend shouldn't have sent (fault `frontend`, e.g. not found, a missing field) or a backend failure (fault `backend`) | `FIELD_REQUIRED`, `NOT_FOUND`, `UNKNOWN`, `BACKUP_FAILED`     |

The severity is a guide: the frontend can show any error with a different one.

## Error details

Implemented 2026-12-06. The codes are generic for the families plus specific ones for the rest
(`rules.md`; why: `DEC-21`). An
error carries what it's about as an optional list of `(entity, field, value)` details, each part
optional, plus an optional `reason`; each code has one message template built from them, so the same
error always reads the same. The details cross IPC with the code and severity (`IpcFailure`), and
go into the error's message after the code, so the log has them too (`FIELD_FINAL
Movement.accountId=2`). A detail may carry more than its message uses (context for debugging), but
only what the message needs is required.

**In the code:** `AppError`'s `details` and `reason` (`shared/error-codes.ts`); the templates are
`TEMPLATES` in the frontend's `ErrorTextService`, so far for the generic codes. A template that
lacks the details it needs (a foreign key's error names nothing) falls back to the code's fixed
text. Every specific code has its template (added as each entity switched to the new codes,
2026-12-07).

| Code                                                                          | Details                                                            | Message                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FIELD_REQUIRED`                                                              | (entity, field)                                                    | `{entity}.{field}` is not set                                                                                                                                                   |
| `FIELD_INVALID`                                                               | (entity, field, value), reason                                     | `{entity}.{field}` = `{value}` needs to be `{reason}` (short form: invalid `{entity}.{field}`)                                                                                  |
| `FIELD_FINAL`                                                                 | (entity, field)                                                    | Attempted to modify `{entity}.{field}`                                                                                                                                          |
| `FIELDS_INCOMPLETE`                                                           | (entity, field1), (entity, field2)                                 | `{entity}.{field1}` is set while `{entity}.{field2}` is null                                                                                                                    |
| `REFERENCE_INVALID`                                                           | (entity, field, value), (other entity)                             | `{entity}.{field}` = `{value}` references no existing `{OtherEntity}`                                                                                                           |
| `REFERENCE_CROSS_ACCOUNT`                                                     | (entity, accountId, value), (other entity, accountId, value)       | `{entity}` from account `{a}` points to a `{OtherEntity}` from account `{b}`                                                                                                    |
| `DUPLICATE`                                                                   | (entity, field, value), one per field                              | `{entity}` with `{field}` = `{value}` already exists                                                                                                                            |
| `SPLIT_SUM_MISMATCH`                                                          | (entity, id), (entity, total field, value), reason: the parts' sum | `{entity}` `{id}` has `{field}` = `{value}`, but its parts add up to `{sum}`                                                                                                    |
| `DATE_BEFORE_START`                                                           | (entity, field, value), (parent entity, creationDate, value)       | `{entity}.{field}` (`{value}`) is before `{Parent}.creationDate` (`{value}`); dates `YYYY-MM-DD`. A creation date moved too late gives the dated row first, then the moved date |
| `NOT_FOUND`                                                                   | (entity, id or field, value)                                       | `{entity}` with `{field}` = `{value}` not found                                                                                                                                 |
| `ID_INVALID`                                                                  | (entity, id, value)                                                | `{entity}` got an invalid id `{value}`                                                                                                                                          |
| `DEFAULT_DELETE`                                                              | (entity, id)                                                       | Attempted to delete the default `{entity}`                                                                                                                                      |
| `DEFAULT_MISSING`                                                             | (entity), (Account, id) for an envelope                            | There is no default `{entity}` (should never happen)                                                                                                                            |
| `ENVELOPE_STARTING_BALANCE_NOT_ZERO`                                          | (Envelope, startingBalance, value)                                 | A new envelope must start at 0, got `{value}`                                                                                                                                   |
| `ENVELOPE_OVERFLOWS_TO_SELF`                                                  | (Envelope, id)                                                     | Envelope `{id}` can't overflow into itself                                                                                                                                      |
| `ENVELOPE_DEFAULT_CAN_OVERFLOW`                                               | (Envelope, id), (Envelope, maxSavingsCents or overflowsTo, value)  | Default envelope `{id}` can't have `{field}` set                                                                                                                                |
| `ENVELOPE_IN_USE`                                                             | (Envelope, id), reason: what links to it                           | Envelope `{id}` is used by `{reason}`. Merge it instead                                                                                                                         |
| `ENVELOPE_MERGE_INTO_SELF`                                                    | (Envelope, id)                                                     | Envelope `{id}` can't be merged into itself                                                                                                                                     |
| `MOVEMENT_NOT_TENTATIVE`                                                      | (Movement, id)                                                     | Movement `{id}` isn't tentative                                                                                                                                                 |
| `MOVEMENT_TENTATIVE_NOT_LAST`                                                 | (Movement, date, value), (Movement, id) of the earlier tentative   | Movement `{id}` on `{date}` is still tentative                                                                                                                                  |
| `COMPOUND_CHILD_ALREADY_PARENTED`                                             | (Movement, id), (Movement, parentId, value)                        | Movement `{id}` already belongs to compound `{parentId}`                                                                                                                        |
| `COMPOUND_CHILD_SPLIT`, `COMPOUND_CHILD_PERIODIC`, `COMPOUND_CHILD_TENTATIVE` | (Movement, id)                                                     | Movement `{id}` is split / a periodic instance / tentative                                                                                                                      |
| `COMPOUND_CHILD_NOT_MEMBER`                                                   | (Movement, id), (CompoundMovement, id)                             | Movement `{id}` isn't in compound `{id}`                                                                                                                                        |
| `COMPOUND_TOO_FEW_CHILDREN`                                                   | (CompoundMovement, id), reason: the count                          | Compound `{id}` would have `{n}` children                                                                                                                                       |
| `COMPOUND_CANCELABLE_MULTI_ENVELOPE`                                          | (CompoundMovement, id), the envelope ids                           | Cancelable compound `{id}` spans envelopes `{ids}`                                                                                                                              |
| `COMPOUND_ANOMALY_CHILD_CONFLICT`                                             | (CompoundMovement, id), (Movement, id)                             | Child `{id}` of anomalous compound `{id}` isn't anomalous                                                                                                                       |
| `PERIODIC_DELETE_HAS_INSTANCES`                                               | (PeriodicMovement, id), reason: the count                          | Periodic movement `{id}` has `{n}` instances                                                                                                                                    |
| `PERIODIC_ALREADY_INSTANTIATED`                                               | (PeriodicMovement, id), (Movement, id)                             | Periodic movement `{id}` already has this month's instance                                                                                                                      |
| `PERIODIC_DATE_FUTURE`                                                        | (PeriodicMovement, id), (Movement, date, value)                    | Periodic movement `{id}` can't be instantiated on `{date}`: it's after the current month                                                                                        |
| `TRANSFER_SAME_ENVELOPE`                                                      | (Transfer, fromEnvelopeId, value)                                  | A transfer can't go from envelope `{value}` to itself                                                                                                                           |
| `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`                                         | (PeriodSummary, field, value)                                      | An account-level summary can't have `{field}` = `{value}`                                                                                                                       |
| `EXPORT_CONTAINS_TENTATIVE`, `IMPORT_ACCOUNT_HAS_TENTATIVE`                   | (Account, id)                                                      | Account `{id}` has tentative movements                                                                                                                                          |
| `IMPORT_MISSING_COLUMNS`                                                      | (field), one per missing column                                    | The imported file is missing the columns `{fields}`                                                                                                                             |
| `CONSTRAINT_VIOLATION`                                                        | SQLite's `table.column`, when it gives one                         | The database refused the write                                                                                                                                                  |
| `RESTORE_INVALID_FILE`, `BACKUP_FAILED`, `INTEGRITY_CHECK_FAILED`, `UNKNOWN`  | None (the cause goes to the log)                                   | A fixed text per code ("Backup failed", "Something went wrong")                                                                                                                 |

## Possible expansion: notices

Not planned for now; today the returned data already carries this (e.g. `runDue` returns a count and
the caller writes "3 created"). Add notices when a case comes up that the data can't express.

Notices are things the user should know about a call that **succeeded**: "imported 40, skipped 3
duplicates". The success result would gain an optional list:

```ts
{ ok: true; data: T; notices?: Notice[] }

type Notice = {
  code: AppNoticeCode;
  severity: 'info' | 'success' | 'warning';
  params?: Record<string, string | number>;
};
```

`params` fills in values in the text. The backend never writes text: it sends a code and the values,
e.g. `{ code: 'IMPORT_ROWS_SKIPPED', params: { count: 3 } }`. The frontend's text catalogue holds the
template for that code, `'Imported, but {count} rows were skipped.'`, and replaces `{count}` with `3`.
That keeps all wording (and later, translations) in the frontend. Errors could use `params` too, e.g.
to say which CSV columns are missing.

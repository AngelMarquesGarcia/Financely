# Error handling

How errors travel from the backend to the user, and what gets logged. Agreed 2026-11-15, implemented
2026-11-17. The successful request, step by step, is in `communication-flow.md`.

## The flow

1. **Services throw.** `throw new AppError(code)`, or `new AppError(code, severity)` to override the
   code's default severity for that case (`shared/error-codes.ts`).
2. **The backend wrapper catches.** Every handler is registered with `handle(channel, fn)`
   (`electron/ipc/ipc-utils.ts`), the only place that calls `ipcMain.handle`. `fn` gets
   `(event, ...args)`: `event` describes who sent the request (`event.sender` is the calling window),
   the rest are the renderer's arguments. It can be sync or async (async when it awaits something: a
   file dialog, a file read, the database backup). The wrapper turns the outcome into an envelope
   (`shared/ipc-result.ts`):

   ```ts
   type IpcResult<T> =
     | { ok: true; data: T } // IpcSuccess<T>
     | { ok: false; code: AppErrorCode; severity: ErrorSeverity }; // IpcFailure
   ```

   - An `AppError` keeps its code and severity. Not logged: it's expected.
   - A SQLite constraint error (its `code` starts with `SQLITE_CONSTRAINT`: UNIQUE, NOT NULL, foreign
     key) becomes `CONSTRAINT_VIOLATION`. It's the normal path for duplicate names that have no code
     of their own (accounts, envelopes, categories).
   - Anything else is **logged in the main process with the original error and the channel**, then
     becomes `UNKNOWN`. Internals (stack, SQL, paths) never reach the renderer.

   The renderer never gets a rejected call from a handler: failures arrive as `ok: false`.

3. **`ElectronService` unwraps.** Every method goes through its private `call()`, which unwraps on the
   Promise itself (`request.then(unwrap)`): `ok: true` gives the data; `ok: false` rejects with an
   `AppError` rebuilt from the **code and severity the backend sent**. So a call either returns a
   correct value or fails; it never returns an error as a value. Calls start right away, not on
   subscribe, and because the unwrapping is on the Promise, a failed call nobody subscribed to still
   reaches the global handler.
4. **The caller handles it** (an `error:` callback or `catchError`): an inline message, a toast, or
   explicitly nothing. `NotificationService.notifyError(error, options?)` shows a caught error the
   same way the global handler does: a toast by default, of the error's severity, titled with its
   text. Options: `as: 'popup'` (with `text` as the body), `type` and `title` to override. It only
   shows; it never logs or rethrows.
5. **The global `ErrorHandler` is the fallback** (`angular/src/app/core/errors/app-error-handler.ts`)
   for whatever no caller handled. `app.config.ts` swaps it in for Angular's default; Angular calls it
   by itself. `provideBrowserGlobalErrorListeners()` sends it errors thrown outside Angular's own code
   too (e.g. an observable subscribed without an `error:` callback). It **logs every error that
   reaches it** (errors a caller handled never do), then:
   - **An `AppError` is always shown** (`notifyError`): it came from a call the user made.
   - **Any other error (a frontend error) is only logged**, unless a rule in
     `RELEVANT_FRONTEND_ERRORS` (same file) says it's relevant; then it gets a generic "Something went
     wrong" error toast. Most frontend errors are noise the user can't act on (ATRA had plenty). The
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
by hand on the dev-only `/test/errors` page, which says what each one should do and where to look;
its backend cases use the dev-only `dev:fail` call (`electron/ipc/dev.handler.ts`).

**A backend error during a request:**

1. The service throws.
2. The wrapper turns it into `{ ok: false, code, severity }`. An `AppError` (or a SQLite constraint
   error, which becomes `CONSTRAINT_VIOLATION`) isn't logged. Anything else is logged here, in the
   main process, with the original error and the channel, and is sent as `UNKNOWN`: the
   equivalent of an HTTP 500, something that went wrong and shouldn't have. (Anything that could be
   foreseen should be an `AppError` with its own code instead.)
3. `ElectronService` rebuilds the `AppError` and the call's Observable errors with it.
4. **Handled** by the caller: the caller decides what to show (often `notifyError`). Nothing is
   logged.
5. **Unhandled**: it reaches the global handler, which logs it (DevTools console, and forwarded to the
   main process's log) and always shows it as a toast. Except the codes in `LOGGED_BY_BACKEND`
   (`UNKNOWN`, `BACKUP_FAILED`): the backend already logged those with their cause, so the global
   handler only prints them to DevTools, without forwarding.

**A frontend error** (a bug, a failed render, anything that isn't an `AppError`):

1. **Handled** (caught in a `try/catch` or an `error:` callback): the code that caught it decides.
   Nothing is logged.
2. **Unhandled**: it reaches the global handler, which first logs it (DevTools console, and forwarded
   to the main process's log), then shows a toast only if a `RELEVANT_FRONTEND_ERRORS` rule matches
   (or, in dev builds, always, prefixed `Dev:`).

The global handler logs **every error that reaches it** and forwards all of them to the main process,
except the codes in `LOGGED_BY_BACKEND` (`shared/error-codes.ts`): those are backend-owned failures the
backend logged itself, with the cause, so forwarding them would only log them twice. What it shows is
a separate choice (above).

**Recommendation for handled errors:** code that handles an error itself should still print it to the
DevTools console (`console.error`, or `console.warn` for an expected one) before dealing with it,
unless there's a reason not to. Nothing else logs a handled error, so this is what lets you find it
later. A recommendation, not a rule.

## What gets logged, when

| Error                                       | Logged by                                  | Shown                                    |
| ------------------------------------------- | ------------------------------------------ | ---------------------------------------- |
| `AppError` (or constraint error), handled   | Nobody (console recommended)               | However the caller decides               |
| `AppError` (or constraint error), unhandled | Global handler (renderer, forwarded)       | Always, toast                            |
| `UNKNOWN` / `BACKUP_FAILED`, unhandled      | Global handler (DevTools only)             | Always, toast                            |
| Other backend error during a request        | Wrapper (main, original error and channel) | As `UNKNOWN`, by the caller or as above  |
| Frontend error, handled                     | Nobody (console recommended)               | However the caller decides               |
| Frontend error, unhandled                   | Global handler (renderer, forwarded)       | If a rule matches; in dev always, `Dev:` |
| Backend error outside a request             | `startCatching()` (main)                   | No                                       |
| Startup failure                             | `main.ts` (main)                           | Native error box, then the app quits     |
| Backup failure                              | The backup handler (main, the cause)       | As `BACKUP_FAILED`, like any `AppError`  |

`AppError`s are never logged by the backend: they're expected. They reach the log only when nobody
handled them, through the global handler. The two exceptions, `UNKNOWN` and `BACKUP_FAILED`, are the
opposite case: logged by the backend, never forwarded by the renderer. Every logged error is written at
level `error`.

Where to read each side: **renderer errors in DevTools** (and, forwarded, in the main log); **main
process errors in the terminal that launched the app, or the log file.**

## What crosses IPC

- **Renderer → main:** the request's arguments (`invoke`, structured clone), and the errors the
  global handler logs (electron-log's one-way `__ELECTRON_LOG__` channel; an `Error` as its stack
  text).
- **Main → renderer:** the `IpcResult` envelope. A failure carries only `code` and `severity`: never a
  message, stack, SQL or path. A handler never rejects the call. The main process's log lines aren't
  sent to DevTools (that needs `electron-log/renderer`, which isn't used): read them in the terminal
  or the log file.

## Logging

One log, written by the main process with **electron-log** (`electron/logging.ts`). Lines read
`[time] [main|renderer] [level] text`.

- **Where:** the terminal console always; also `<userData>/logs/main.log` when the app is packaged
  (an installed app has no terminal) or launched with `--log-file`. Rotated past 1 MB (to
  `main.old.log`). Being under `userData`, a test run with `--user-data-dir` keeps its log out of the
  real app's folder.
- **Stacks:** the file keeps them whole; the console shows one line per error, the message and its
  first frame from our own code (skipping Node, Electron, zone.js and library frames), so it stays
  readable. Paths are shortened in both: URLs to the file name (`chunk-6MB4YTU5.js:123:19`), local
  paths relative to the project. Renderer stacks point at the bundled chunks, not the `.ts` sources:
  for the mapped stack, use DevTools (`electron/log-format.ts`).
- **Main-process errors** are logged where they're caught: the wrapper, `startCatching()`, startup,
  and the database backup (whose `BACKUP_FAILED` doesn't carry the cause).
- **Renderer errors** that reach the global handler go through `log` (`core/errors/log.ts`): written
  to the DevTools console, then forwarded to the main process through `window.__electronLog`, the
  bridge our preload exposes (`import 'electron-log/preload'`; `log.initialize({ preload: false })`
  so electron-log doesn't inject a second preload). An `Error` is sent as its stack (IPC can't carry
  it intact), labelled `[renderer]`. An `AppError` is sent as just `AppError: CODE`: its stack always
  points at `ElectronService`'s `unwrap` (it could be included later, if a case needs it). Outside
  Electron (plain `ng serve`) there's no bridge, so it only prints.
- **Not `electron-log/renderer`:** its logger is a Proxy that answers any property with a log
  function, `then` included, so anything that awaits it (Vitest loading the module, for one) hangs.

## Severity

A shared table (`shared/`) gives each `AppErrorCode` its default severity. A failure is only ever a
`warning` or an `error`; `info` and `success` aren't failures. The test: **can the user fix it by
changing what they did?**

| Severity  | When                                                                                                                                                   | Examples                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `warning` | Yes: a field is missing or invalid, or a domain rule prevents it. Not found is also a warning: in a single-user app it means the screen is out of date | `MOVEMENT_NAME_REQUIRED`, `MOVEMENT_SPLIT_SUM_MISMATCH`, `PERIODIC_NAME_DUPLICATE`, `ENVELOPE_NOT_FOUND` |
| `error`   | No: the backend failed (the equivalent of an HTTP 500)                                                                                                 | `UNKNOWN`, `BACKUP_FAILED`                                                                               |

The severity is a guide: the frontend can show any error with a different one.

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

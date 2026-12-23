# Next steps

> **Purpose:** the next steps: tasks to be done once the current task is complete. With one session
> per task, what the next sessions will work on.
>
> - **_Order_ is the main section:** what to do after the current task, in order. Each item is
>   expanded below it: a brief explanation and a link when it has its own doc, in full when it
>   doesn't. Iterative, generic items need no detailed entry.
> - **Detached from the current task.** What's linked to it goes to `current-work.md`. A detached
>   task small enough not to need its own session: ask the user whether to take it up now (then it
>   goes to `current-work.md`), reminding them of this distinction (`docs-guide.md`, _Current work
>   or next steps?_).
> - **Optional metrics**, set by the user only (left out otherwise): _priority_ (how important),
>   _impact_ (how much it changes the app), _scale_ (a simple fix, a feature, a rework…).
> - **Not bugs, gaps or issues:** those go to `known-issues.md`. If the user asks for one to go here,
>   remind them of the purpose of `known-issues.md`, `next-steps.md` and `current-work.md`; if they
>   still want it here, do it.
> - Remove items once done or decided. _Decisions pending_ only holds open ones: once taken, the ones
>   worth explaining go to `decisions.md`.
>
> Full definitions: `docs-guide.md`.

## Order

1. **Review the methodology.** Short.
2. **Better example data.** Short; maybe (user).
3. **Component library.** The next big task.
4. **The rest of the dashboard.**
5. **Period summaries rework.**
6. **Reduce the backlog.** Iterative.
7. **Define and implement new pages.**

### 1. Review the methodology

What came out of the first task done with the new workflow and its skills (the dashboard, 2026-12-16 to
2026-12-23), to settle with the user in `methodology.md` and the skills:

- **Splitting a task** (user, 2026-12-23): the brief lists its parts (for the dashboard: stat cards, charts,
  lists…) and keeps track of them. The user chooses whether each one gets its own session or all are done one after
  the other in the same one; one session is often enough, and simpler to manage. A good split means the brief
  rarely changes later.
- **Usage docs and test pages are written with each component** (agreed, 2026-12-23), not at the end of the task.
- **Answers the user doesn't use:** no question buttons at the end; _What I need from you_ is enough. A fix applied
  from a review's _Fix_ button needs no answer unless something went wrong or was done differently: the answers push
  the review, which is still being discussed, out of sight. Maybe `/review-session` should say how fixes are asked for.
- **_Decisions_ in `current-work.md`** became a log, with discarded trials next to what holds: replace a trial with
  its outcome.
- **A stand-in backend,** to try pages with made-up data in a plain browser: whether the project should have one. Both
  the work session and the review wrote their own, because checking with real data needs port 4200, often in use. It
  could also solve `KI-21`.
- **What the component library needs** (below, _Workflow changes_).
- What worked: trying variants side by side on a test page, then deleting the discarded ones; `/close` reading back
  every message of the user, which found six points left only in the chat.

### 2. Better example data

`database.seedExampleData()`: more varied and up to date, so every kind of movement, mark and figure can be seen.

### 3. Component library

Decided by the user on 2026-12-17: before any new page, build the components they already designed,
each with its variants. The pages, and the modals many of these components will open in, are then put
together from them. Pages are still built one at a time, with the _New screen_ workflow.

Needed first: the user's drawings. They aren't in the repo. `claude_design/` has a gallery of 18
components made from sketches, but it's only a reference (`DEC-11`), and whether it's the same set is
to be confirmed.

Proposed, to agree when its brief is written:

- **Start with a list:** each component, its variants, where it would be used (page or modal), and
  what already exists from the dashboard. A variant with no use in sight waits.
- **In parts, by area** (e.g. movements, periodic, compound, selectors and filters), listed in the brief. The user
  chooses whether each part gets its own session.
- **Components only receive data and emit events;** the calls to the backend belong to the page or
  modal that uses them. Each is tried with made-up data on its `/test/<area>` page, as the stat card
  is.
- **The navbar, selectors and filters** may be in the drawings: _The rest of the dashboard_ needs them.
- **Charts:** whether working out the TanStack Charts integration more fully is part of this or its own task. Starting
  point: `DEC-44`, `charts.md`, its two wrappers and `/test/charts`.
- **`app-movement-compact-list` isn't used yet:** give it a use or delete it.
- **Workflow changes:** `methodology.md` gets a short _New component_ workflow (sketch, variants,
  inputs and events, test page, usage doc), and its spartan rule ("only when a screen needs them")
  also allows a library component. `/next` gets that kind of task, and `/screen` says what its logic
  gate means for a component on its own.

### 4. The rest of the dashboard

The new look is done (2026-12-22). Left:

- Navbar: replaces the temporary month stepper; account and filter selectors. Needs the navigation
  layout decided (_Style guide open questions_ below).
- Theme setting, to switch between Café and Neon. Needs _Where preferences live_ (below). The dashboard's temporary
  theme selector stays until the navbar is done, which decides what to do with it.
- Dev-only data buttons (e.g. on a `/test` page): "seed example data" and "delete all data"
  (`window.database.seedExampleData()` / `dropAllTables()`). Only `angular_old`'s settings page had
  them, and it no longer works against the backend. Meanwhile, from the app's DevTools console, then
  reload: `await database.seedExampleData()` to seed, `await database.dropAllTables()` to wipe (drops
  and recreates the tables, empty).

### 5. Period summaries rework

Fix the engine's known bugs and maybe simplify it. The bugs, the ideas and what else goes with it
(codes, IPC surface) are in `functional/backend/period-summaries.md`: _Known bugs_, _Rework ideas_,
_Also part of the rework_. The user will review first how the summaries work and which movements each
figure counts, which also decides `KI-25`.

### 6. Reduce the backlog

Iterative: fix entries from `known-issues.md` and the small items under _Work queued_.

### 7. Define and implement new pages

Define which pages the app has and what each holds, and put them together from the component library;
a component that turns out to be missing is built with its page. Known needs:

- Envelope editing, so the default envelope's budget (editable in the backend) can be set.
- Account and envelope UI for what the backend gained on 2026-12-07: create an account with its
  envelopes (name and starting balance pairs, the first is the default), the creation dates, the
  envelope merge, and delete only for an envelope nothing uses (`ENVELOPE_IN_USE` otherwise).
- The movement edit form. The movement detail's Edit and its links (to the periodic movement and the group) only say
  "Not implemented yet". An upcoming movement's edit (date, amount and envelopes, in the frontend only) comes with it.

## Decisions pending

### Where preferences live

Leaning: local view preferences (visible columns) in localStorage; app behaviour settings (default
date, colour palette) in the backend settings. The notification corner is listed as "saved in app
settings" in `overlays.md`; settle which one it is when the settings page is designed.

### Style guide open questions

See the end of `style-guide.md`: navigation layout. Two looks may still change: the stat cards joined, as in the
style guide's page, and the movement detail's modal look (9, "for now").

### How split movements show in the lists

Today, one row with the whole amount. A row per envelope would have some value. Settle it with the envelope
filter, at the latest.

### Enforcing the rules

Done 2026-12-07 (how: `functional/backend/rules-enforcement.md`). Left over:

- The `PERIODSUMMARY_*` codes, the summaries' named `CHECK`s and
  `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`: with the period summaries rework (above).
- Possible later upgrade: the transaction wrapper runs the set-rule checks just before committing,
  limited to the rows that changed (triggers record them in a temporary table).
- Dates in the future aren't a rule (2026-11-25: intent, not integrity); `PERIODIC_DATE_FUTURE` is
  the exception. Open: stored summaries "up to the current month" would make them one
  (`period-summaries.md`, _Rework ideas_, _Rules to settle_).
- The merge marks B's summaries `MODIFIED` and its two summary queries by envelope scan (no index):
  revisit with the rework.

### Splitting `ElectronService`

Today one service wraps every backend call. Proposal: one thin service per backend area, mirroring
`shared/interfaces.ts` (movements, periodic movements, envelopes, accounts, categories, tags, period
summaries…), e.g. under `core/api/`.

### Editing mode (a consideration for later)

Not planned yet. A mode where the user enters a batch of changes (many movements, edits) and the app
applies them together, maybe through a few bulk create/update endpoints. It would affect when period
summaries are created or recalculated: today every movement write creates or dirties its summary;
in a batch that could wait until the end, or until the period is viewed (the frontend loading a
period's summary, getting none, and asking for it to be created). Settle with the period summary
rework (`functional/backend/period-summaries.md`).

### Overlay details still open

- Loading overlay (ATRA's `loading()` / `loaded()`): adopt or not.

## Work queued

Smaller tasks, not in _Order_ (its backlog step takes them up).

- **Transactions review.** Review the services' and repositories' own transactions (now savepoints
  inside the request's), and whether some belong in the service layer.
- **Domain classes in the backend.** The renderer half is done (2026-12-08): `ElectronService`
  rebuilds the domain classes from the `*T` wire objects (README, _Dual-representation pattern_).
  The backend still has the gap: handlers rebuild their inputs (`Period.from(period)`), but the
  repositories return plain `*T` rows, so services work on `MovementT` and helpers re-implement
  class methods (`basic-summary.ts`'s `amountForEnvelope` duplicates `Movement.amountFor`).
  Proposal: the repositories return the classes.
- Style-guide page (dev-only route `/style-guide`, not started): the in-app version of the design
  HTML, i.e. foundations from `style-guide.md`, then the generic components. Scope: generic building
  blocks only, no domain components.
- Optional, only if the fixed text proves confusing (2026-12-08: adequate for now):
  `SPLIT_SUM_MISMATCH` on a create (account with its envelopes, a new movement) has no id, so the
  frontend falls back to the fixed text; give its template a variant without the id ("The starting
  balances add up to 50, not 100.").
- **Compound movements in the lists:** `CompoundMovement-spec.md`, §6. The dashboard greys out the ones that count in
  another month and the detail shows their group; the single row in the owner month is still to do. After `KI-25`.
- Import the user's Excel data (CSVs in the July stash on `main`; never imported).
- Low priority, a side goal rather than a step: once the logging has been used for a while, review
  the error classification in `functional/shared/logging.md`: each code's kind, and whether `content`
  errors (severity `warning`) should be logged at `warn` instead of `info`. A single throw can
  override the severity in the meantime.

## Ideas

Not planned; recorded so they aren't lost. Moved from `known-issues.md` on 2026-12-08.

- **Instantiate periodic movements from the create-movement window.** Something like an
  "Instantiate periodic movement" button, so catching the app up at the start of the month can all
  be done from one window.
- **"Undo" on the toasts** of the dashboard's tentative and upcoming actions. Low priority. It needs `DEC-31` reopened
  (toasts have no buttons). A confirmed movement can't go back to tentative (`MOVEMENT_NOT_TENTATIVE`), so the user's
  idea is to call the backend only when the toast goes away; the catch is that closing the app before then loses the
  action.
- **i18n.** The backend already reports errors as `AppErrorCode`s, not text, so the frontend decides
  every user-facing string. Missing: a translation library (e.g. `ngx-translate` or `transloco`), the
  text catalogues, and routing every user-facing string (error texts included) through it.
- **Confirm account deletion by typing its name.** Important to avoid accidental destructive deletes
  (cascades to envelopes, movements and tags).
- **Bulk editing of "this month's movements", excluding budgets from the total, keyboard
  shortcuts:** parking lot.

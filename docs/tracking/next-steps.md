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

1. **Component library.** The next big task.
2. **Decide the pages and the navigation, and build the navbar.**
3. **The rest of the dashboard.**
4. **Period summaries rework.**
5. **Reduce the backlog.** Iterative.
6. **Build the new pages.**

### 1. Component library

Decided by the user on 2026-12-17: before any new page, build the components they already designed,
each with its variants. The pages, and the modals many of these components will open in, are then put
together from them. Pages are still built one at a time, with the _New screen_ workflow.

Brief written (2026-12-28): `docs/temp/handoff-component-library.md`, in five parts: selectors and filters,
movements, periodic movements, groups, summaries. The user's drawings are in `resources/designs/` (local only).

Left out of it: the navbar, whose design will change, and the line chart. With the line chart comes working out the
TanStack Charts integration more fully (`DEC-44`, `charts.md`), and choosing what the charts are "over" (months, years).

### 2. Decide the pages and the navigation, and build the navbar

Joined by the user on 2026-12-28.

- Which pages the app has and what each holds.
- How to move between them: sidebar or top navbar (_Style guide open questions_ below).
- The navbar, which replaces the dashboard's temporary month stepper. The user's drawing (`navbar-header.png`) will
  most likely change, but its selectors and filters are good, and come from the component library.

### 3. The rest of the dashboard

The new look is done (2026-12-22). Left:

- Theme setting, to switch between Café and Neon. Needs _Where preferences live_ (below). The dashboard's temporary
  theme selector stays until the navbar is done, which decides what to do with it.
- Dev-only data buttons (e.g. on a `/test` page): "seed example data" and "delete all data"
  (`window.database.seedExampleData()` / `dropAllTables()`). Only `angular_old`'s settings page had
  them, and it no longer works against the backend. Meanwhile, from the app's DevTools console, then
  reload: `await database.seedExampleData()` to seed, `await database.dropAllTables()` to wipe (drops
  and recreates the tables, empty). Seeding is refused over existing data (`DUPLICATE`), so the button should wipe first,
  asking, or be disabled when there's data.

### 4. Period summaries rework

Fix the engine's known bugs and maybe simplify it. The bugs, the ideas and what else goes with it
(codes, IPC surface) are in `functional/backend/period-summaries.md`: _Known bugs_, _Rework ideas_,
_Also part of the rework_. The user will review first how the summaries work and which movements each
figure counts, which also decides `KI-25`.

### 5. Reduce the backlog

Iterative: fix entries from `known-issues.md` and the small items under _Work queued_.

### 6. Build the new pages

The ones decided in 2, one at a time, put together from the component library; a component that turns
out to be missing is built with its page. Known needs:

- Envelope editing, so the default envelope's budget (editable in the backend) can be set.
- Account and envelope UI for what the backend gained on 2026-12-07: create an account with its
  envelopes (name and starting balance pairs, the first is the default), the creation dates, the
  envelope merge, and delete only for an envelope nothing uses (`ENVELOPE_IN_USE` otherwise).
- Connecting the movement form (built with the component library). The movement detail's Edit and its links (to the periodic movement and the group) only say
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
- **Yearly summaries** (user, 2026-12-29). A summary of a whole year, which doesn't exist yet. It's where a yearly group
  counts: for now it's only left out of the monthly ones (`CompoundMovement-spec.md`, §6). With or after the period
  summaries rework (_Order_, 4).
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

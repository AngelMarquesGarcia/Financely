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

1. **Period summaries rework.**
2. **Groups with one movement: money owed.**
3. **Decide the pages and the navigation, and build the navbar.**
4. **The rest of the dashboard.**
5. **Reduce the backlog.** Iterative.
6. **Build the new pages.**

### 1. Period summaries rework

Put first by the user on 2026-12-31. Fix the engine's known bugs and maybe simplify it. The bugs, the ideas and
what else goes with it (codes, IPC surface) are in `functional/backend/period-summaries.md`: _Known bugs_, _Rework
ideas_, _From the component library_ (the user's latest notes, some verbatim), _Also part of the rework_. The user
will review first how the summaries work and which movements each figure counts, which also decides `KI-25`.

### 2. Groups with one movement: money owed

From the user, 2026-12-31. Not part of the summaries rework, but sooner rather than later. Needs a spec.

- **The need:** a cancelable group whose other half hasn't happened yet, almost a new type of group. For example, the
  user paid more than 300 € for something a relative asked them to buy; it will be paid back at some point, but hasn't
  been yet. Other movements work as small loans in the same way.
- **What it should do:** let the user create them, and highlight them in some way: "hey, you're owed this money, don't
  forget!".
- **What's in the way:** a group needs two movements, and dissolves when it's left with one
  (`COMPOUND_TOO_FEW_CHILDREN`, `CompoundMovement-spec.md`).
- **To settle:** whether it's a kind of group or a mark on the movement; whether it also covers money the user owes; what
  it's owed (all of it or a part, paid back in one go or several); how it counts in the figures until it's paid back;
  where it's highlighted; what happens when the other half arrives, and if it never does.

### 3. Decide the pages and the navigation, and build the navbar

Joined by the user on 2026-12-28.

- Which pages the app has and what each holds.
- How to move between them: sidebar or top navbar (_Style guide open questions_ below).
- The navbar, which replaces the dashboard's temporary month stepper. The user's drawing (`navbar-header.png`) will
  most likely change, but its selectors and filters are good, and come from the component library.

### 4. The rest of the dashboard

The new look is done (2026-12-22). Left:

- Theme setting, to switch between Café and Neon. Needs _Where preferences live_ (below). The dashboard's temporary
  theme selector stays until the navbar is done, which decides what to do with it.
- Dev-only data buttons (e.g. on a `/test` page): "seed example data" and "delete all data"
  (`window.database.seedExampleData()` / `dropAllTables()`). Only `angular_old`'s settings page had
  them, and it no longer works against the backend. Meanwhile, from the app's DevTools console, then
  reload: `await database.seedExampleData()` to seed, `await database.dropAllTables()` to wipe (drops
  and recreates the tables, empty). Seeding is refused over existing data (`DUPLICATE`), so the button should wipe first,
  asking, or be disabled when there's data.

### 5. Reduce the backlog

Iterative: fix entries from `known-issues.md` and the small items under _Work queued_.

### 6. Build the new pages

The ones decided in 3, one at a time, put together from the component library; a component that turns
out to be missing is built with its page. Known needs:

- Envelope editing, so the default envelope's budget (editable in the backend) can be set.
- Account and envelope UI for what the backend gained on 2026-12-07: create an account with its
  envelopes (name and starting balance pairs, the first is the default), the creation dates, the
  envelope merge, and delete only for an envelope nothing uses (`ENVELOPE_IN_USE` otherwise).
- **Connecting what the component library built.** Each one's usage doc says how. The movement detail's Edit and its links
  only say "Not implemented yet".
  - **Movement form** (`movements.md`): the page loads the tags, looks the names up, saves, reloads and closes. Saving an
    upcoming movement's edit creates it; a date in a later month is only refused by the backend, after the user said yes.
  - **Lists about one or some envelopes:** pass them `onlyEnvelopes`. Nobody does yet.
  - **Groups** (`groups.md`). Decide once they're connected whether "Create group" and "Add to existing group" stay in the
    movement's detail (user: "I'm not too big a fan but let's leave them in and see").
  - **Periodic movements** (`periodic-movements.md`), with their full list, which isn't built. `ElectronService` needs
    `periodic:getTags`, `update`, `setActive` and `delete`; `update` without `tagIds` removes the tags.
  - **Summaries** (`summaries.md`): the starting balance comes from the summary before, and the basic one needs about 390px
    for big amounts with decimals. Look again at the colour of the period summary's last column, which "may change" (user).
- **The month's movements beside its period summary** (user's idea). The component alone would still have its place, MAYBE
  with a button that opens the list in a modal.
- **A page with 12 period summaries or more, one per month** (user). Both views should be compressible, since there may be
  more on the page. Measured with amounts of three figures: `columns` fits from 295px wide and `list` from 180px, both about
  240px high (160px without the averages and the checkbox), so 4 × 3 fit in 1920×1080. One checkbox for all of them, which
  needs an input to say whether anomalous movements count.
- **Delete the stat card looks nobody uses,** once the pages are designed (user).
- **The line chart,** left out of the component library. With it comes working out the TanStack Charts integration more
  fully (`DEC-44`, `charts.md`), and choosing what the charts are "over" (months, years).

## Decisions pending

### Where preferences live

Leaning: local view preferences (visible columns) in localStorage; app behaviour settings (default
date, colour palette) in the backend settings. The notification corner is listed as "saved in app
settings" in `overlays.md`; settle which one it is when the settings page is designed.

Preferences waiting for it: the theme, showing decimals (the summaries take it as an input), and how many options a
typeable selector lists (a constant, `SEARCH_OPTIONS_SHOWN`).

### Style guide open questions

See the end of `style-guide.md`: navigation layout. Two looks may still change: the stat cards joined, as in the
style guide's page, and the movement detail's modal look (9, "for now").

### Does a periodic movement's instance stay in its month?

Accepted as it is for now (user, 2026-12-29: "there's a point to be made"). Moving June's to 1 July leaves June without one
in the calendar and July with two. Either forbid it, or store which month each one is for. Settle it before the page that
uses the calendar.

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
  class methods.
  Proposal: the repositories return the classes.
- Style-guide page (dev-only route `/style-guide`, not started): the in-app version of the design
  HTML, i.e. foundations from `style-guide.md`, then the generic components. Scope: generic building
  blocks only, no domain components.
- Optional, only if the fixed text proves confusing (2026-12-08: adequate for now):
  `SPLIT_SUM_MISMATCH` on a create (account with its envelopes, a new movement) has no id, so the
  frontend falls back to the fixed text; give its template a variant without the id ("The starting
  balances add up to 50, not 100.").
- **Compound movements in the lists:** `CompoundMovement-spec.md`, §6. The dashboard greys out the ones that count in
  another month and the detail shows their group; the single row in the owner month is still to do. After `KI-25`. The
  spec also describes the old frontend in places (the "Compounds" page, the Overview cards): correct it then.
- **Yearly summaries** (user, 2026-12-29). A summary of a whole year, which doesn't exist yet. It's where a yearly group
  counts: for now it's only left out of the monthly ones (`CompoundMovement-spec.md`, §6). With or after the period
  summaries rework (_Order_, 1). To settle: which year a group counts in when its movements are in two (a trip over New
  Year), and whether a yearly group has to be anomalous (user's idea; probably not needed, since it's already left out of
  its months).
- **Anomalous movements in the dashboard** (user, 2026-12-31). A small task of its own: a marker on the figures they affect,
  and a checkbox in the modals the stat cards open.
  - The marker: an asterisk would be the simplest. On hover, "ignoring N anomalous movements", or both figures ("Including
    anomalous movements: 123.4 | Excluding anomalous movements: 23.4"). Or that, in the card's modal.
  - Today the budget (card and envelope table) leaves them out and only the card's footnote says so; cash flow, income and
    expenses count them. The data is there: every summary has `summaryWithoutAnomalies`.
  - To decide: which figure is the default for cash flow, income and expenses.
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
- **More kinds of filter** (user), such as "all of these tags" (the backend has it, `matchAll`). Also filters in the picker
  of groups, if the search by name falls short.
- **The whole amount on hover in the dashboard too** (from the user's idea for the summaries). `app-amount` already does it.
- **What's expected to come into an envelope, against its budget** (user, 2026-12-31, to think about). What its periodic
  movements bring in should in theory match its budget, or be more, to build up savings. The user isn't sure the app should
  care, or enforce it.
- **A transfer to offset an anomalous movement** (user, 2026-12-31). For some indefinite time, if ever; worth telling in the
  final report as an option that was considered.
  - On saving a movement as anomalous, offer a transfer from the default envelope to its own, for its amount (default: no).
    On unmarking it, find that transfer and offer to delete it (default: yes).
  - With no new fields, the link would be a JSON in the transfer's `notes`, with the movement's id. To check: whether ids
    survive an import, and where notes are shown.
  - It also has to follow deleting the movement, or changing its amount, date or envelope (a transfer can't be edited: it's
    deleted and made again). One per envelope if it's split. Groups left out at first. Never offered for income, for the
    default envelope's movements, nor for tentative ones until they're confirmed.
- **A copy of next-steps and known-issues in `docs/temp/`** for work sessions to write in (user, 2026-12-31). Not for now;
  it's the next step if they write to the real ones by mistake again (`methodology.md`, _Orchestrator and work sessions_).
- **Bulk editing of "this month's movements", excluding budgets from the total, keyboard
  shortcuts:** parking lot.

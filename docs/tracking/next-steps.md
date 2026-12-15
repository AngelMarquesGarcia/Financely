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
> - Remove items once done or decided; lasting decisions go to the relevant doc.
>
> Full definitions: `docs-guide.md`.

## Order

1. **Period summaries rework.**
2. **Update the dashboard.**
3. **Redefine the docs, skills and workflow.** In progress (2026-12-08, `current-work.md`).
4. **Reduce the backlog.** Iterative.
5. **Define and implement new pages.**

### 1. Period summaries rework

Fix the engine's known bugs and maybe simplify it. The bugs, the ideas and what else goes with it
(codes, IPC surface) are in `functional/backend/period-summaries.md`: _Known bugs_, _Rework ideas_,
_Also part of the rework_.

### 2. Update the dashboard

Bring the dashboard to the new style guide and the shared pieces:

- Move its hand-built pieces (cards, buttons, selects) to spartan equivalents and the theme
  variables. It still has ~60 raw hex values (component SCSS, `utils.ts` palette,
  `dashboard-data.ts`, stat card) and old shapes (16px radius, shadows); the legacy tokens in
  `styles.scss` already alias the palette.
- Replace its stand-ins: `window.confirm` (Cancel / Skip) with `NotificationService.confirm`, the
  stat card's built-in modal with `<app-modal>` (`modals.md`), the movement list's hand-made
  "Multiple" tooltip with a themed one (`tooltips-popovers.md`).
- Themes: `paper` (the current look) is the default in `index.html`; Café and Neon are in
  `tailwind.css` and only the dev test pages switch to them. Make one of them the default, add a
  theme setting, and delete `paper` (`style-guide.md` already describes Café and Neon).
- Navbar: replaces the temporary month stepper; account and filter selectors.
- Dev-only data buttons (e.g. on a `/test` page): "seed example data" and "delete all data"
  (`window.database.seedExampleData()` / `dropAllTables()`). Only `angular_old`'s settings page had
  them, and it no longer works against the backend. Postponed until the dashboard is refactored
  (2026-12-08). Meanwhile, from the app's DevTools console, then reload:
  `await database.seedExampleData()` to seed, `await database.dropAllTables()` to wipe (drops and
  recreates the tables, empty).

### 3. Redefine the docs, skills and workflow

In progress: `current-work.md`. The docs' roles are in `docs-guide.md`.

### 4. Reduce the backlog

Iterative: fix entries from `known-issues.md` and the small items under _Work queued_.

### 5. Define and implement new pages

Define which pages the app has and what each holds, to know which components are needed. Known
needs:

- Envelope editing, so the default envelope's budget (editable in the backend) can be set.
- Account and envelope UI for what the backend gained on 2026-12-07: create an account with its
  envelopes (name and starting balance pairs, the first is the default), the creation dates, the
  envelope merge, and delete only for an envelope nothing uses (`ENVELOPE_IN_USE` otherwise).

## Decisions pending

### Where preferences live

Leaning: local view preferences (visible columns) in localStorage; app behaviour settings (default
date, colour palette) in the backend settings. The notification corner is listed as "saved in app
settings" in `overlays.md`; settle which one it is when the settings page is designed.

### Style guide open questions

See the end of `style-guide.md`: navigation layout. The light-paper contrast issue is kept in
`known-issues.md`, with the alternative colours.

### Enforcing the rules

Done 2026-12-07 (how: `functional/backend/rules-enforcement.md`). Left over:

- The `PERIODSUMMARY_*` codes, the summaries' named `CHECK`s and
  `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`: with the period summaries rework (above).
- Withdrawn 2026-12-07: new entities carrying `id: null` (decided 2026-11-24 for a single `save` per
  repository, which was dropped). Inserts keep taking `Omit<T, 'id'>`.
- Kept as decided 2026-11-24: movement tags stay separate writes (a movement doesn't hold its tags).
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

Smaller tasks, not in _Order_ (step 4 takes them up).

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
- **i18n.** The backend already reports errors as `AppErrorCode`s, not text, so the frontend decides
  every user-facing string. Missing: a translation library (e.g. `ngx-translate` or `transloco`), the
  text catalogues, and routing every user-facing string (error texts included) through it.
- **Confirm account deletion by typing its name.** Important to avoid accidental destructive deletes
  (cascades to envelopes, movements and tags).
- **Bulk editing of "this month's movements", excluding budgets from the total, keyboard
  shortcuts:** parking lot.

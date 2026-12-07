# Next steps & open issues

Working list of decisions and work still pending. Remove items once they're done or decided (record
lasting decisions in `overlays.md`, `style-guide.md` or the relevant doc). Known problems and broader
ideas are in `known-issues.md`.

## Order

- **Done 2026-12-07: enforcing the rules** (the implementation plan, deleted when finished; each
  step is in `change_history.md`, 06/12 and 07/12). Every rule in `rules.md` is enforced except the
  period summaries' (with their rework) and the gaps listed in `rules-enforcement.md`, _Gaps_. What's
  left of it: _Enforcing the rules_ below.
- **Now: reassess** what comes next (the period summaries rework, or the frontend).
- **Not this iteration:** the period summaries rework. The dashboard (apply the themes, redesign its
  components, build their expanded versions), then more pages.

## Decisions pending

### Where preferences live

Leaning: local view preferences (visible columns) in localStorage; app behaviour settings (default
date, colour palette) in the backend settings. The notification corner is listed as "saved in app
settings" in `overlays.md`; settle which one it is when the settings page is designed.

### Style guide open questions

See the end of `style-guide.md`: navigation layout. The light-paper contrast issue is kept in
`known-issues.md`, with the alternative colours.

### Period summaries rework

Next. Fix bugs 1–3 in `functional/period-summaries.md` (_Known bugs_; 4 is fixed) and
maybe simplify the engine: its _Rework ideas_ (drop lazy cleaning, no gaps in the chain, when a
summary is created). Design the plan first, in that doc. Update `technical-reference.md` (_Period
summary engine_) and `README.md`'s `dirtyState` description to match.

Its codes switch with it (`PERIODSUMMARY_NOT_FOUND`, `PERIODSUMMARY_ALREADY_EXISTS`,
`PERIODSUMMARY_PERIOD_EMPTY`; `rules.md`, _From today's codes_), as do the summaries' named
`CHECK`s and `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`.

Its IPC surface too (checked 2026-12-07). `upsert` has no caller: it came with the first
`PeriodSummary` commit (`53a3e59`) as part of a generic CRUD set, and only a test uses it. `update`
is a raw overwrite of the whole row (no recompute, no checks), and its only real use is the notes,
for which `PeriodSummaryService.editNotes` exists but isn't wired to a channel. Proposal: remove
`upsert`, and replace `update` with a notes-only channel (`editNotes`). Also, `create` is typed
`create(summary: PeriodSummaryT)` in `shared/interfaces.ts` and `preload.ts`, but the handler takes a
`PeriodT` (it works because a summary carries the period's fields); `API_CONTRACT.md`'s
`create(period)` is the right one.

Creation dates and starting balances are no longer part of it (2026-12-06): they're done before,
in _Order_ step 2; the rework picks up only their effect on summaries (`period-summaries.md`, _Rework
ideas_). Starting balances (decided 2026-11-24 and 2026-11-28, `functional-overview.md`, _Envelope_)
are final; account create takes its envelopes (done 2026-12-07). Converting existing data (the default envelope taking the account's starting
balance) changes the first anchor of that envelope's summaries, so they'd need marking stale too.

First question of the rework (2026-11-28): whether summaries are stored at all, or computed on read
(`period-summaries.md`, _Rework ideas_).

### Enforcing the rules

Done 2026-12-07 (how: `functional/rules-enforcement.md`). Left over:

- The `PERIODSUMMARY_*` codes, the summaries' named `CHECK`s and
  `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`: with the period summaries rework (above).
- A `YearMonth` type (decided 2026-11-28, left for later on 2026-12-07): the compound's owner month
  and the periodic movement's start and cursor become one field each, and their `FIELDS_INCOMPLETE`
  goes (`rules.md`, _Open_). Touches the schema, shared types, compound and periodic services, and
  the frontend.
- New entities carry `id: null` (`id: number | null`), not `-1` or an optional id (decided
  2026-11-24, not implemented: the `*T` types still have `id: number`). Fits with _Domain classes in
  the renderer_.
- Kept as decided 2026-11-24: movement tags stay separate writes (a movement doesn't hold its tags).
- Transactions: review the services' and repositories' own transactions (now savepoints inside the
  request's), and whether some belong in the service layer.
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

### Domain classes in the renderer

Data crosses IPC as plain objects: an `Account` sent by the backend arrives as an `AccountT`, without
its methods. Proposal: `ElectronService` rebuilds the domain classes (`Account.from(…)`, the same
`from()` the handlers use on the way in), so the renderer gets `Movement`, `Period`, `PeriodSummary`…
with their methods (`isSplitMovement()`, `getPeriod()`, `getAvailableBudget()`…). The classes are
already in `shared/`, so logic stays on the object instead of in a utils file. Reviewed 18/11: no
real reason against (converting even thousands of rows costs milliseconds, less than the IPC copy
itself). What it takes: a `map(X.from)` per entity-returning method in `ElectronService`, whose
return types become the classes (a missing map is then a type error); the `*T` types stay as the
wire format (DTOs); edited copies need `X.from({ ...x, field })` to keep the methods; spec fixtures
build instances. Update the README's "dual representation". Pending the user's go. Fits with
splitting `ElectronService` (above).

The backend has the same gap: handlers rebuild their inputs (`Period.from(period)`), but the
repositories return plain `*T` rows, so services work on `MovementT` and helpers re-implement class
methods (`basic-summary.ts`'s `amountForEnvelope` duplicates `Movement.amountFor`). Making the
repositories return the classes is the backend half of this item.

### Editing mode (a consideration for later)

Not planned yet. A mode where the user enters a batch of changes (many movements, edits) and the app
applies them together, maybe through a few bulk create/update endpoints. It would affect when period
summaries are created or recalculated: today every movement write creates or dirties its summary;
in a batch that could wait until the end, or until the period is viewed (the frontend loading a
period's summary, getting none, and asking for it to be created). Settle with the period summary
rework (`functional/period-summaries.md`).

### Overlay details still open

- Loading overlay (ATRA's `loading()` / `loaded()`): adopt or not.

### Pages

Define which pages the app has and what each holds, to know which components are needed.

## Work queued

- Dashboard still has ~60 raw hex values (component SCSS, `utils.ts` palette, `dashboard-data.ts`,
  stat card) and old shapes (16px radius, shadows). Replace them with the theme tokens when the
  dashboard moves to spartan (below). The legacy tokens in `styles.scss` already alias the palette.
- Inputs: point spartan's input at `--field` (white background); today it's transparent.
- Modals: the frame is built (`modals.md`). Next, replace the dashboard's stand-ins:
  `window.confirm` (Cancel / Skip) with `NotificationService.confirm`, the stat card's built-in modal,
  the movement list's hand-made "Multiple" tooltip.
- Dev test pages live under `/test/<area>` (dev-only): they check behaviour, not looks.
  `/test/overlays` has every notification and modal look, size and behaviour, and a theme switch.
- Overlays still to do: opening a new page closes every open overlay (a dirty modal asks first).
  Tooltips, popovers and hover cards are themed (`tooltips-popovers.md`); the dashboard's hand-made
  "Multiple" tooltip moves to one when the dashboard is migrated.
- Themes: `paper` (the current look) is the default in `index.html`; Café and Neon are in
  `tailwind.css` and only the dev test pages switch to them. When the dashboard moves to the new style
  guide, make one of them the default, add a theme setting, and delete `paper` (`style-guide.md`
  already describes Café and Neon).
- Style-guide page (dev-only route `/style-guide`, not started): the in-app version of the design HTML,
  i.e. foundations from `style-guide.md`, then the generic components. Scope: generic building blocks only, no domain
  components.
- Move the dashboard's hand-built pieces (cards, buttons, selects) to spartan equivalents and the
  shared theme variables.
- Envelope editing UI, so the default envelope's budget (now editable in the backend) can be set.
- Account and envelope UI for what the backend gained on 2026-12-07: create an account with its
  envelopes (name and starting balance pairs, the first is the default), the creation dates, the
  envelope merge, and delete only for an envelope nothing uses (`ENVELOPE_IN_USE` otherwise).
- Dev-only data buttons in the new frontend (e.g. on a `/test` page): "seed example data" and
  "delete all data" (`window.database.seedExampleData()` / `dropAllTables()`). Only `angular_old`'s
  settings page had them, and it no longer works against the backend; until then, run
  `await database.seedExampleData()` in the DevTools console and reload.
- `SPLIT_SUM_MISMATCH` on a create (account with its envelopes, a new movement) has no id, so the
  frontend falls back to the fixed text; give its template a variant without the id ("The starting
  balances add up to 50, not 100.").
- Navbar: replaces the dashboard's temporary month stepper; account and filter selectors.
- Import the user's Excel data (CSVs in the July stash on `main`; never imported).
- Optional `start:sandbox` npm script that runs the app against a throwaway database.
- Creating skills and detailed `CLAUDE.md` files to optimize the workflow (2026-12-03, reworded
  2026-12-06), e.g. folder `CLAUDE.md` files so work in `electron/repository/` or
  `electron/services/` points to the rules and their enforcement doc, and to keeping its write paths
  up to date.
- Low priority, a side goal rather than a step: once the logging has been used for a while, review
  the error classification in `functional/logging.md`: each code's kind, and whether `content`
  errors (severity `warning`) should be logged at `warn` instead of `info`. A single throw can
  override the severity in the meantime.

## Carried over from the July change history

Ported from the "Pasos siguientes" section of `change_history.md` (translated).

### Still open

- **`Movement.date` still crosses the IPC as a string:** the guards
  `m.date instanceof Date ? ... : new Date(String(m.date))` in `movements-list` and `movement-form`
  show deserialisation isn't fully reliable. Consider making it a string in the shared type and
  converting to `Date` only where needed.
- **Playwright CRUD test with IPC:** `smoke-crud.spec.ts` is marked `test.fixme`. The real fix is
  running Playwright against the full Electron app, or mocking the `contextBridge` in Playwright's
  setup for the `ng serve` context.

### Deprecated (angular_old)

Problems in the old frontend, now `angular_old/`. Not to be worked on: they go away when
`angular_old/` is deleted, once the new frontend has matured. **Check this list before copying
anything from `angular_old/`**, so the problem isn't brought along.

- **Doesn't work against the current backend** (since 2026-11-17): IPC calls now resolve to an
  `IpcResult` envelope (`functional/error-handling.md`), while its `ElectronService` and
  `ErrorReporter` expect bare values and rejected calls. `npm run start:old` type-checks with errors
  and fails at runtime. Its error handling (`ErrorReporter.toast()`) is superseded.

- **`DataTableComponent` and `FilterPanelComponent`** (from the 2026-05-14 audit): never extracted;
  `MovementsListComponent` was the only caller of the filter shell.
- **Showing relationships in lists (partial):** only the Accounts page has a `StatCard` strip (from
  `Accounts.getStats()`); Categories and Envelopes would need their own IPC endpoints with SQL
  aggregates.
- **`FormFieldComponent`:** only `AccountFormComponent` uses it; the other four forms
  (`movement-form`, `envelope-form`, `category-form`, `tag-form`) repeat the
  `.form__group + .form__label + .form__error` triple.
- **Lint errors:** `confirm-dialog/confirm-dialog.component.html` (autofocus),
  `modal/modal.component.html` (click without keyup/keydown), `testing/mock-electron.service.ts`
  (`_`-prefixed variables flagged as unused).
- **No manual smoke test** was ever done (bulk delete, autocomplete, quick-create, stats strip,
  `EntitySelect` in the envelope form).
- **`MovementFormComponent` and `MovementsComponent` load data separately:** the form re-fetches
  categories, envelopes and tags in its `ngOnInit`, duplicating the container's fetches.
- **`ModalComponent` vs `DialogService`:** never resolved there. The new frontend has neither: modals
  use `<app-modal>` (`functional/modals.md`).
- **ESLint `!= null` in `period-summary-card.component.html`:** `@angular-eslint/template/eqeqeq`
  forbids `!= null`.

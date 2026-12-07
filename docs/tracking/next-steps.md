# Next steps & open issues

Working list of decisions and work still pending. Remove items once they're done or decided (record
lasting decisions in `overlays.md`, `style-guide.md` or the relevant doc). Known problems and broader
ideas are in `known-issues.md`.

## Order

- **Now: enforcing the rules** (order agreed 2026-12-06; _Enforcing the rules_ below). The
  concrete steps and the decisions they need are in `implementation-plan.md`:
  1. Enforcement for the current shape of the data: transactions, then one rule as a trigger end to
     end (with the `defaults` table and error details), then the rest, and the indexes.
  2. Changes to the shape of the data, each with its own enforcement, possibly one commit each:
     creation dates (`DATE_BEFORE_START`), starting balances on the envelopes (account create with
     its envelopes), maybe the envelope merge. No period summary changes: what they need is recorded
     for the rework.
  3. Reassess: the merge if not done, or whatever is here (maybe the period summaries rework).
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

Creation dates and starting balances are no longer part of it (2026-12-06): they're done before,
in _Order_ step 2; the rework picks up only their effect on summaries (`period-summaries.md`, _Rework
ideas_). Starting balances (decided 2026-11-24 and 2026-11-28, `functional-overview.md`, _Envelope_)
are final. Account create becomes "create an account with its envelopes" (the account, plus name and
starting balance pairs), the starting balances adding up to the account's; any envelope created
later starts at 0. Converting existing data (the default envelope taking the account's starting
balance) changes the first anchor of that envelope's summaries, so they'd need marking stale too.

First question of the rework (2026-11-28): whether summaries are stored at all, or computed on read
(`period-summaries.md`, _Rework ideas_).

### Envelope merge

Decided 2026-11-28, not implemented (`functional-overview.md`, `API_CONTRACT.md` and `technical-reference.md`, all marked pending): an envelope is merged
into another (A into B); merging into the default is how one in use goes away. Delete stays, but the
database refuses it while anything links to the envelope (for one created by mistake). This fixes
delete's known issue (transfers and the starting balance are lost). A's starting balance, budget and savings cap add to B's; its allocations and transfers move
to B; transfers between the two are deleted. Doesn't wait for the rework (2026-12-06): B's period
summaries are marked `MODIFIED` for now (`technical-reference.md`, _Envelope merge_, step 7).

### Enforcing the rules

The rules and their codes are in `functional/rules.md`; how each is enforced, the weak spots and
every write path are in `functional/rules-enforcement.md` (both 2026-12-03). Leaning: enforce them in the database (`CHECK`s,
foreign keys, triggers), with the awkward set rules (sums, at-least-one) checked in the repository
method that writes the set. One `save` per repository as the only write path is mostly dropped.
Next (agreed 2026-12-06): write one rule as a trigger end to end (trigger → `toFailure` → `AppError`
with details → IPC → frontend message, plus a test), then the rest. Indexes:
left to Claude (2026-12-06): add what the foreign keys and the rule checks need.

Decided 2026-11-24:

- New entities carry `id: null` (`id: number | null`), not `-1` or an optional id.
- Nothing owned by an account (movement, envelope, compound, periodic movement, transfer) moves to
  another account.
- A default envelope has no savings cap (so it never overflows); `setDefault` clears it. Its name
  becomes editable (no longer "mirrors its account"); its starting balance stays final like every
  envelope's (2026-11-28). `ENVELOPE_UPDATE_DEFAULT` goes.
- Movement tags stay separate writes (a movement doesn't hold its tags).
- The default envelope: `isDefault` only through `setDefault`, account fixed, no overflow target, no
  savings cap; name and starting balance editable.
- A compound's owner month no longer has to be one of its children's months (deprecated: it breaks
  nothing; at most a frontend warning). `functional-overview.md` still describes the current rule.
- New codes, docs only so far (marked ✎ in `invariants-v1.md`), e.g. `ACCOUNT_NAME_DUPLICATE`,
  `ENVELOPE_DEFAULT_HAS_SAVINGS_CAP`, `MOVEMENT_DATE_BEFORE_START`, `MOVEMENT_DATE_FUTURE`,
  `TRANSFER_INVALID_ENVELOPE`. Generic codes for the families plus specific ones for the rest
  (agreed 2026-11-28). Open: how errors carry their details (more `AppError` fields, separate
  error classes, or the message; `rules.md`, _Open_).
- Defaults (2026-11-25, not implemented): the default account and category live in a one-row
  `defaults` table (one column each, NOT NULL, foreign keys); it replaces their `is_default` columns
  and the repository fills `isDefault`. `setDefault` and delete still check in the service; the
  table is the fallback. The default envelope: a deferred foreign key from the account to a computed
  `default_for` column, the service checking first (`rules-enforcement.md`, _Defaults_).
- Set rules (sums, at-least-one): the service checks the input, and the write method that can break
  one runs a query on the written state before returning, and throws (confirmed 2026-12-06).
- Possible later upgrade: the transaction wrapper runs the set-rule checks just before committing,
  limited to the rows that changed (triggers record them in a temporary table).
- Also part of the codes review: settle the `*_NOT_FOUND` (404) convention.
- Dates in the future aren't a rule (2026-11-25: intent, not integrity). `PERIODIC_DATE_FUTURE` is
  the exception, agreed 2026-12-06 (`rules.md`). Open: stored summaries "up to the current month" would make them one (`period-summaries.md`, _Rework ideas_, _Rules to settle_).
- Decided 2026-11-28:
  - envelope names unique per account;
  - a `YearMonth` type (owner month, cursor);
  - `ENVELOPE_DEFAULT_CAN_OVERFLOW` replaces the two `ENVELOPE_DEFAULT_*` codes;
  - `ACCOUNT_STARTING_BALANCE_MISMATCH` is `SPLIT_SUM_MISMATCH`;
  - booleans NOT NULL, default false in SQL;
  - the tentative check covers the whole suffix rule, and is renamed after it;
  - envelopes are merged, not deleted (`functional-overview.md`, _Envelope_).

  Decided 2026-12-06: a generic `ID_INVALID`, and error details as `(entity, field, value)` lists
  plus an optional reason, with a message template per code.

- Next on this: review `rules.md` (its _Open_ list, the (new) rules), then decide which rules
  to keep and how to enforce them.
- Transactions: implemented 2026-12-06 (`rules-enforcement.md`, _Transactions_). Pending: review
  the services' and repositories' own transactions (now savepoints inside the request's), and
  whether some belong in the service layer.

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
- Remove `Category.envelopeId` (decided 2026-11-25: categories stay app-wide; the link was only
  used by `angular_old`'s envelope form): schema, types, repository, docs.
- Envelope editing UI, so the default envelope's budget (now editable in the backend) can be set.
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

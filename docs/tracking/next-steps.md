# Next steps & open issues

Working list of decisions and work still pending. Remove items once they're done or decided (record
lasting decisions in `overlays.md`, `style-guide.md` or the relevant doc). Known problems and broader
ideas are in `known-issues.md`.

## Order

1. Dashboard: apply the themes, redesign its components where needed, and build their expanded
   versions.
2. More pages.

## Decisions pending

### Where preferences live

Leaning: local view preferences (visible columns) in localStorage; app behaviour settings (default
date, colour palette) in the backend settings. The notification corner is listed as "saved in app
settings" in `overlays.md`; settle which one it is when the settings page is designed.

### Style guide open questions

See the end of `style-guide.md`: navigation layout. The light-paper contrast issue is kept in
`known-issues.md`, with the alternative colours.

### Logging design

Error handling is done; how the app logs is next. To define: what each level means and what's
logged at each (e.g. handled errors at `debug`); each output's level (console, file) in dev and
packaged; whether the file is written in dev; the format (level before process, padded columns);
retention; the renderer's `log` API (`debug`/`warn`, not just `error`); source-mapped main-process
stacks (a loader written by `esbuild.config.mjs` that enables source maps before the bundle loads);
and no personal data (movement names, amounts) in the log.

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
- Navbar: replaces the dashboard's temporary month stepper; account and filter selectors.
- Import the user's Excel data (CSVs in the July stash on `main`; never imported).
- Optional `start:sandbox` npm script that runs the app against a throwaway database.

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

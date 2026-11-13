# Next steps & open issues

Working list of decisions and work still pending. Remove items once they're done or decided (record
lasting decisions in `glossary.md`, `style-guide.md` or the relevant doc).

## Decided recently (not yet reflected elsewhere)

- **Component library: spartan/ui.** Angular upgraded to 22, Tailwind 4 and spartan installed; owned
  component code in `angular/src/app/shared/ui/`. Only components a screen needs get added; check
  spartan before hand-building anything.
- **Toast stacking:** use Sonner's own order (newest at the edge). Not worth fighting.
- **Look for now:** spartan's default style; real styling comes from `style-guide.md` later.
- **Services API first:** write the `NotificationService` / `ModalService` method signatures for
  review before implementing them.
- **Where preferences live:** local view preferences (visible columns, notification corner) in
  localStorage; app behaviour settings (default date, colour palette) in the backend settings.

## Decisions pending

### Style guide open questions

See the end of `style-guide.md`: navigation layout and modal look. The light-paper contrast issue
is kept as a known issue there, with the alternative colours.

### Splitting `ElectronService`

Today one service wraps every backend call. Proposal: one thin service per backend area, mirroring
`shared/interfaces.ts` (movements, periodic movements, envelopes, accounts, categories, tags, period
summaries…), e.g. under `core/api/`.

### Error handling

How errors are caught, shown and logged across the app. Settled so far: `NotificationService` only
_shows_ errors, it never detects them. Options on the table:

- `notifyError(error)` on `NotificationService` (backend error → readable text via
  `ErrorTextService` → toast), next to a plain `toastError(text)`.
- An RxJS operator, living outside `NotificationService`, that catches a stream's error and calls
  `notifyError` (successor of `angular_old`'s `ErrorReporter.toast()`, which caught, resolved, toasted
  and swallowed the error).
- Angular's global `ErrorHandler` for anything uncaught.
  Questions: which errors deserve a toast vs an inline message (the dashboard currently shows load and
  action errors inline); swallow or rethrow after notifying; whether to log errors to a file from the
  main process.

### Overlay details still open

- Loading overlay (ATRA's `loading()` / `loaded()`): adopt or not.

### Ideas

- Dark theme built on the blocking presets' look (ink background, lime titles, paper text).

### Pages

Define which pages the app has and what each holds, to know which components are needed.

## Work queued

- Dashboard still has ~60 raw hex values (component SCSS, `utils.ts` palette, `dashboard-data.ts`,
  stat card) and old shapes (16px radius, shadows). Replace them with the theme tokens when the
  dashboard moves to spartan (below). The legacy tokens in `styles.scss` already alias the palette.
- Inputs: point spartan's input at `--field` (white background); today it's transparent.
- `ModalService`: API first, then implement. Then replace the dashboard's stand-ins:
  `window.confirm` (Cancel / Skip) with `NotificationService.confirm`, the stat card's built-in modal,
  the movement list's hand-made "Multiple" tooltip.
- Dev test pages live under `/test/<area>` (dev-only): they check behaviour, not looks.
  `/test/notifications` exists.
- Sort out the docs: decide which files exist and what each holds (where pitfalls, decisions and APIs
  go), so new notes have an obvious home. Through conversation with Claude new docs or sections are created, those need to be consolidated and I need to get a proper mental image of what docs exist in order to not just say "add this to whatever".
- Style-guide page (dev-only route `/style-guide`, not started): the in-app version of the design HTML,
  i.e. foundations from `style-guide.md`, then the generic components. Scope: generic building blocks only, no domain
  components.
- Move the dashboard's hand-built pieces (cards, buttons, selects) to spartan equivalents and the
  shared theme variables.
- Envelope editing UI, so the default envelope's budget (now editable in the backend) can be set.
- Navbar: replaces the dashboard's temporary month stepper; account and filter selectors.
- Import the user's Excel data (CSVs in the July stash on `main`; never imported).
- Optional `start:sandbox` npm script that runs the app against a throwaway database.

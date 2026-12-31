# Known issues

> **Purpose:** a record of the issues, bugs, gaps and problems found but whose fix was postponed.
> Some will be fixed eventually; some are accepted as mostly harmless and won't be.
>
> - Each entry says whether it's **accepted** (won't be fixed) or still open.
> - Each entry has an id (`KI-n`) so other docs can point at it: a new entry takes the next number,
>   and ids aren't reused or renumbered.
> - **A fixed issue is removed**, so the file doesn't bloat, unless the user says otherwise. If it
>   explains a decision someone might undo, that goes to `decisions.md`.
> - Not tasks: those go to `next-steps.md`. Issues to fix this session go to `current-work.md`.
>
> Full definitions: `docs-guide.md`.

Gathered on 2026-11-15 from `change_history.md` ("Known Issues" and "Recomendaciones de mayor
alcance"), `functional-overview.md`, `style-guide.md`, `notification-service.md` and the README.
Ported as they were (translated where they were in Spanish), then reviewed on 2026-11-15: entries
already solved or built were removed.

---

## Backend

### Period summaries

- `KI-1` **Three balance and deletion bugs, reproduced** (2026-11-18), described with their numbers in
  `functional/backend/period-summaries.md` (_Known bugs_): bare `catch {}` blocks that delete a summary on any
  error; a `MODIFIED` or new summary anchoring on a stale `DIRTY` predecessor (saved `CLEAN` with a
  wrong balance); a predecessor deleted while cleaning making the next month anchor on the starting
  balance. (A fourth, `periodSummary:create` not checking its period, was fixed on 2026-11-19.)
  **The second one needs no edits to happen** (reproduced 2026-12-16): it's enough for a month's first
  movement to be created while the month before has changes nobody has read yet. An import does it
  (two expenses of 100 in January and one in February leave February at −200 instead of −300), and so
  does the periodic catch-up at startup when it generates two months at once. The wrong balance stays
  until something touches that month again or the app is restarted (startup recalculates every
  summary; once it took two restarts). The example data avoids it by recalculating before each month.
  Since 2026-12-29 the periodic catch-up does too, so it no longer causes it. **Moving a movement to a month that has no
  summary yet causes it too** (reproduced 2026-12-31), which the movement form will make an ordinary action. So does
  moving an income to any other month: its new month is read at once, for the overflow, while the old one is out of date.
- `KI-2` **After the rework: the app left open past the end of a month gets no rows for the new month**
  until the next startup (`functional/backend/period-summaries.md`, _Rework ideas_). Low priority, low
  impact; accepted for now. If it's ever needed: a main-process timer for the 1st plus Electron's
  `powerMonitor` `resume` event, or a check when the window regains focus.
- `KI-3` **Budget/savings-cap snapshot logic isn't pure.** In `calculatePeriodSummary`
  (`period-summary.service.ts`), the block that freezes an existing snapshot reads from the DB inside
  a calculation function that's also called on creation. Ideally callers would pass the frozen
  snapshot in, with the "freeze vs stamp" decision made at the call site. Left as is: refactoring
  means restructuring the call chain, and the current behaviour is correct.
- `KI-4` **Envelope snapshot re-stamp touches only the current month**, not future months that already
  exist.
- `KI-5` **`computeCompoundAdjusted` is N+1-ish.** Fine at the current scale.
- `KI-30` **The filter summary doesn't cover the same dates as the list** (2026-12-31). `movement:getFilterSummary` widens
  the dates to whole months, while `movement:getAll` and the export use the exact days. And with an open start or end it
  uses this month or the start (`filter-summary.service.ts`, `resolveInterval`), while the list shows everything. The
  filters panel only picks months, but it does leave them open. **To fix before the search page.**
- `KI-31` **The movements' averages aren't whole cents** (2026-12-31), as `rules.md` says they are: `computeBasicSummary`
  and `compound-summary.ts` don't round. The transfers' ones are rounded. Harmless on screen. Low; with the rework.
- `KI-32` **Deleting a movement that dissolves its group leaves another month's figures out of date** (2026-12-30). With
  movements in April and June in a group that counts in April, deleting April's dissolves it, but June's adjusted figures
  still leave June's movement out. In `MovementService.delete`. Not to be fixed on its own (user): the rework solves it.
- `KI-6` **To verify:** cancelable compound movements (`isCancelable`) count as a single movement in the
  statistics.

### Envelopes and transfers

- `KI-7` **`EnvelopeService.update()` persists a whole `Envelope` from the IPC.** Envelope attributes derived
  from movements (e.g. a running balance) should be computed the way `PeriodSummary` is, not
  hand-edited. Works today because there are no such derived fields yet; will need rework once there
  are. Not blocking.
- `KI-8` **Auto-overflow is one-way.** Lowering or deleting the income that caused an auto-transfer doesn't
  reverse it; the surplus stays moved.
- `KI-10` **An overflow target created after the month gets nothing** (2026-12-07). The redirect's transfer
  can't be dated before either envelope's creation date (`DATE_BEFORE_START`), so it's dated the
  later of the month's first day and both creation dates; when that falls after the month (the
  target, often the default, was created later), the surplus stays where it is.

### Movements

- `KI-11` **An account with movements can't be deleted** (2026-11-24): `movements.account_id` has no
  `ON DELETE CASCADE`, so the delete fails as `CONSTRAINT_VIOLATION`. Not verified by a test.
  2026-12-08: no hurry; revisit account deletion when its frontend is built. Leaning: keep the
  database refusing it, so the movements have to be deleted first, deliberately.
- `KI-33` **The amount filter compares a movement's whole amount, also when filtering by envelope** (2026-12-31). The list
  can show only the envelope's part, so "from 50 €" can show a row of 5 €. Decide it with the movements page.

### Periodic movements

- `KI-12` **A tentative can still be written before a confirmed month** (2026-12-07). The reconcile-first
  guard now checks every earlier month for a confirmed movement (`MOVEMENT_TENTATIVE_NOT_LAST`,
  service and triggers), but not the other side: a periodic catch-up generating a tentative for a
  month before confirmed ones isn't refused, since refusing it would stop the generation. Reachable
  by booking confirmed movements in a month before the catch-up runs for earlier ones.
- `KI-34` **The periodic form doesn't check for a repeated name** (2026-12-29). It isn't said until saving, when the backend
  refuses it (`DUPLICATE`) and nothing is written. Names are unique across every account, so another account's can block
  it. Fix: give the form the other names (`periodicErrorsOf`), with the page that uses it.
- `KI-28` **A movement can be tentative and anomalous at once** (2026-12-17). `movement:update` allows it and the
  lists show both marks, which is odd. To review with the rules.

---

## Frontend

### Dashboard

- `KI-24` **The middle row is cramped in windows under about 1400px wide** (2026-12-22). Envelopes, donut and tentative
  list always share one row. At 1366px the donut's header ("Currently showing…") wraps onto a second line and long names
  in its legend are cut ("Monthly Expenses"). At 1200px the legend had no room for names and the tentative list cut
  them too; not measured again since that list got wider. Fine at 1920px.
- `KI-25` **Movements greyed out as "counting in another month" do count in this one's figures** (2026-12-23). A
  movement of a group whose owner month is another one is greyed out in the table, and its tooltip says the group
  counts there instead (`CompoundMovement-spec.md`, §6). But the Income, Expenses and Cash flow cards, the envelope
  table and both charts use the real figures, which include it: a €700 flight in December, of a trip that counts in
  March, is in December's Expenses. The same goes for yearly groups. Either
  the figures use the adjusted summaries (`summaryCompoundAdjusted`) or the note says what it really means. The user
  will decide after reviewing how the period summaries work and which movements each figure counts.
- `KI-26` **An upcoming movement's detail shows no tags** (2026-12-18). The movement it creates does get its periodic
  movement's tags, but the dashboard doesn't load them (`getTagsForPeriodicMovement`).

### Overlays

- `KI-35` **A popover doesn't shrink to the space left** (2026-12-28). Where neither side has room, it goes past the window's
  edge, and its buttons can end up out of sight. Example: on `/test/selectors`, in a 1366×768 window, _Open as a popover_
  from the middle of the page. Until it's fixed, open large ones from the top of the page or use a modal.

### Notifications

Accepted edge cases; not to be fixed.

- `KI-16` **Hidden toasts keep counting down.** Toasts beyond `MAX_VISIBLE_NOTIFICATIONS` wait hidden, but
  their countdown runs, so they can expire without ever being seen.
- `KI-17` **A repeat can make a big popup overlap the next one.** The ×N badge appearing narrows the text,
  which can wrap onto a new line; the popup grows downward but Sonner doesn't move the notifications
  below it, so they overlap slightly.

---

## Build and packaging

- `KI-20` **Packaged build: a hard reload blanks the page.** A manual reload (Ctrl+R / DevTools) in the
  packaged app loads a blank screen: same cause as the wipe/seed bug fixed on 2026-07-10 (`file://`
  plus `<base href="./">` drops `index.html`). The app's own refreshes navigate client-side and are
  covered; a user-forced reload isn't. Possible fixes: `loadFile` plus a fixed `APP_BASE_HREF`, an
  `app://` protocol, or disabling the reload shortcut in the packaged build. Also happens with
  `npm run start:local` (`--local` loads the same files; seen 2026-12-07: `ERR_FILE_NOT_FOUND` on
  `dist/renderer/browser/dashboard`).

---

## Testing

- `KI-21` **The Playwright CRUD test is disabled.** `smoke-crud.spec.ts` is marked `test.fixme`. The
  tests in `e2e/` are for the old frontend's pages. New ones can run against `npm run start:browser`, which
  has the real backend and example data (`functional/shared/stand-in-backend.md`), with no mocks.

---

## Deprecated (angular_old)

- `KI-22` **Problems in the old frontend, now `angular_old/`.** Accepted: not to be worked on; they go
  away when `angular_old/` is deleted, once the new frontend has matured. **Check this list before
  copying anything from `angular_old/`**, so the problem isn't brought along.
  - **Doesn't work against the current backend** (since 2026-11-17): IPC calls now resolve to an
    `IpcResult` envelope (`functional/shared/error-handling.md`), while its `ElectronService` and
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
    use `<app-modal>` (`functional/frontend/modals.md`).
  - **ESLint `!= null` in `period-summary-card.component.html`:** `@angular-eslint/template/eqeqeq`
    forbids `!= null`.

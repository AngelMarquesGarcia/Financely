# Known issues

Problems we know about and haven't fixed, ideas recorded so they aren't lost, and closed issues that
changed a decision. Each entry says whether it's **accepted** (won't be fixed) or still open.
Each open entry has an id (`KI-n`) so other docs can point at it: a new entry takes the next
number, and ids aren't reused or renumbered.

Gathered on 2026-11-15 from `change_history.md` ("Known Issues" and "Recomendaciones de mayor
alcance"), `functional-overview.md`, `style-guide.md`, `notification-service.md` and the README.
Ported as they were (translated where they were in Spanish), then reviewed on 2026-11-15: entries
already solved or built were removed.

---

## Backend

### Period summaries

- `KI-1` **Three balance and deletion bugs, reproduced** (2026-11-18), described with their numbers in
  `functional/period-summaries.md` (_Known bugs_): bare `catch {}` blocks that delete a summary on any
  error; a `MODIFIED` or new summary anchoring on a stale `DIRTY` predecessor (saved `CLEAN` with a
  wrong balance); a predecessor deleted while cleaning making the next month anchor on the starting
  balance. (A fourth, `periodSummary:create` not checking its period, was fixed on 2026-11-19.)
- `KI-2` **After the rework: the app left open past the end of a month gets no rows for the new month**
  until the next startup (`functional/period-summaries.md`, _Rework ideas_). Low priority, low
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
- `KI-6` **To verify:** cancelable compound movements (`isCancelable`) count as a single movement in the
  statistics.

### Envelopes and transfers

- `KI-7` **`EnvelopeService.update()` persists a whole `Envelope` from the IPC.** Envelope attributes derived
  from movements (e.g. a running balance) should be computed the way `PeriodSummary` is, not
  hand-edited. Works today because there are no such derived fields yet; will need rework once there
  are. Not blocking.
- `KI-8` **Auto-overflow is one-way.** Lowering or deleting the income that caused an auto-transfer doesn't
  reverse it; the surplus stays moved.
- `KI-9` **`getAvailableBudget` returns 0 for an envelope without a budget.**
- `KI-10` **An overflow target created after the month gets nothing** (2026-12-07). The redirect's transfer
  can't be dated before either envelope's creation date (`DATE_BEFORE_START`), so it's dated the
  later of the month's first day and both creation dates; when that falls after the month (the
  target, often the default, was created later), the surplus stays where it is.

### Movements

- `KI-11` **An account with movements can't be deleted** (2026-11-24): `movements.account_id` has no
  `ON DELETE CASCADE`, so the delete fails as `CONSTRAINT_VIOLATION`. Not verified by a test.

### Periodic movements

- `KI-12` **A tentative can still be written before a confirmed month** (2026-12-07). The reconcile-first
  guard now checks every earlier month for a confirmed movement (`MOVEMENT_TENTATIVE_NOT_LAST`,
  service and triggers), but not the other side: a periodic catch-up generating a tentative for a
  month before confirmed ones isn't refused, since refusing it would stop the generation. Reachable
  by booking confirmed movements in a month before the catch-up runs for earlier ones.
- `KI-13` **Reactivating a periodic movement also skips the current month.** `setActive(id, true)` sets the
  cursor to the current month, which means "this month's instance already exists". The dormant gap
  isn't back-filled (as intended), but this month's instance isn't generated either, even if it's
  not due yet; the user has to create it early by hand. Setting the cursor to the previous month
  instead would keep the gap unfilled and still generate this month's. Found 2026-11-28.
- `KI-14` **Idea: instantiate periodic movements from the create-movement window.** Something like an
  "Instantiate periodic movement" button, so catching the app up at the start of the month can all
  be done from one window. For future consideration.

### Import

- `KI-15` **The import file picker opens before the tentative guard runs.**

---

## Frontend

### Notifications

Accepted edge cases; not to be fixed.

- `KI-16` **Hidden toasts keep counting down.** Toasts beyond `MAX_VISIBLE_NOTIFICATIONS` wait hidden, but
  their countdown runs, so they can expire without ever being seen.
- `KI-17` **A repeat can make a big popup overlap the next one.** The ×N badge appearing narrows the text,
  which can wrap onto a new line; the popup grows downward but Sonner doesn't move the notifications
  below it, so they overlap slightly.

### Contrast (paper theme)

- `KI-18` **Coloured text on light paper is under 4.5:1.** Kept as is for now (decided 2026-11-12). Positive
  and negative text on light-paper cards (where list amounts sit) is 4.3:1, and white text on info
  (info badges) is 4.4:1. All three pass only for large text. If it needs fixing, these are the
  smallest darkenings that pass on both light paper and white:

  | Token              | Now       | Alternative | Ratio                                   |
  | ------------------ | --------- | ----------- | --------------------------------------- |
  | `--color-positive` | `#16865B` | `#157F56`   | 4.7:1 on light paper                    |
  | `--color-negative` | `#D73E33` | `#D13429`   | 4.7:1 on light paper, white on it 5.0:1 |
  | `--color-info`     | `#3977D5` | `#2C6ED1`   | white on it 4.6:1                       |

  Each is a one-line change in `angular/src/tailwind.css` and in the design HTML's `:root` block.

- `KI-19` **Repeated-notification count is under 4.5:1 on error and info.** The "×N" count uses the type
  colour as background with ink text: success 13.4:1 and warning 8.0:1 pass, error 3.9:1 and info
  4.0:1 pass only for large text. The darker alternatives above make this worse (ink on `#D13429` is
  3.6:1), since they move the colour towards ink. Possible fixes: paper text with a 1px border in the
  type colour instead of a fill (15.6:1), or white text on error only (4.5:1).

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

## Broader recommendations

Recorded so they aren't lost; none is blocking. (From the July change history.)

- `KI-21` **i18n.** The backend already reports errors as `AppErrorCode`s, not text, so the frontend decides
  every user-facing string. Missing: a translation library (e.g. `ngx-translate` or `transloco`), the
  text catalogues, and routing every user-facing string (error texts included) through it.
- `KI-22` **Confirm account deletion by typing its name.** Important to avoid accidental destructive deletes
  (cascades to envelopes, movements and tags).
- `KI-23` **Bulk editing of "this month's movements", excluding budgets from the total, keyboard shortcuts:**
  parking lot.

---

## Closed

Issues that are solved but explain a decision someone might otherwise undo.

### Deleting an envelope deleted its transfers (solved 2026-12-07)

Delete moved the envelope's allocations to the default, but the transfers' envelope foreign keys
were `ON DELETE CASCADE`: its transfers vanished, changing the other envelope's balance, and its
starting balance was lost. Now delete refuses an envelope in use (`ENVELOPE_IN_USE`, foreign keys
`NO ACTION`), and the merge moves everything (`functional/technical-reference.md`, _Envelope
merge_).

### Account-level summaries and tag/category summaries (solved 2026-07-06)

Listed as pending in July, solved on 2026-07-06 (see that change-history entry): account-level
summaries are maintained for real; tags, categories and arbitrary filters are served on the fly as
`FilterSummary` (`BasicSummary`, not stored).

### CI uses `npm install`, not `npm ci`, for `angular/`

**Symptom:** all three workflows failed with:

```
npm error `npm ci` can only install packages when your package.json and package-lock.json are in sync.
npm error Missing: @emnapi/core@1.10.0 from lock file
npm error Missing: @emnapi/runtime@1.10.0 from lock file
```

**Cause:** Vitest uses Rollup internally, and Rollup ships platform-specific native binaries as
optional dependencies (`@rollup/rollup-win32-x64-msvc` on Windows, `@rollup/rollup-linux-x64-gnu` on
Linux). The Linux binary has its own transitive dependencies (`@emnapi/core`, `@emnapi/runtime`) that
are absent from a lock file generated on Windows. `npm ci` is strict: it requires every package that
will be installed to already be in the lock file, so it hard-fails on Linux. There's no npm flag to
generate a cross-platform lock file from Windows, and regenerating locally produces no changes because
the Windows resolution is self-consistent.

**Solution:** all three workflows use `npm install` instead of `npm ci` for the Angular step. `npm
install` resolves and fetches missing platform packages on the fly without requiring them in the lock
file. If the project is ever developed on Linux, the lock file generated there would include the
Linux platform packages, and `npm ci` could be used on both platforms.

# Known issues

Problems we know about and haven't fixed, ideas recorded so they aren't lost, and closed issues that
changed a decision. Each entry says whether it's **accepted** (won't be fixed) or still open.

Gathered on 2026-11-15 from `change_history.md` ("Known Issues" and "Recomendaciones de mayor
alcance"), `functional-overview.md`, `style-guide.md`, `notification-service.md` and the README.
Ported as they were (translated where they were in Spanish), then reviewed on 2026-11-15: entries
already solved or built were removed.

---

## Backend

### Period summaries

- **Three balance and deletion bugs, reproduced** (2026-11-18), described with their numbers in
  `functional/period-summaries.md` (_Known bugs_): bare `catch {}` blocks that delete a summary on any
  error; a `MODIFIED` or new summary anchoring on a stale `DIRTY` predecessor (saved `CLEAN` with a
  wrong balance); a predecessor deleted while cleaning making the next month anchor on the starting
  balance. (A fourth, `periodSummary:create` not checking its period, was fixed on 2026-11-19.)
- **After the rework: the app left open past the end of a month gets no rows for the new month**
  until the next startup (`functional/period-summaries.md`, _Rework ideas_). Low priority, low
  impact; accepted for now. If it's ever needed: a main-process timer for the 1st plus Electron's
  `powerMonitor` `resume` event, or a check when the window regains focus.
- **Budget/savings-cap snapshot logic isn't pure.** In `calculatePeriodSummary`
  (`period-summary.service.ts`), the block that freezes an existing snapshot reads from the DB inside
  a calculation function that's also called on creation. Ideally callers would pass the frozen
  snapshot in, with the "freeze vs stamp" decision made at the call site. Left as is: refactoring
  means restructuring the call chain, and the current behaviour is correct.
- **Envelope snapshot re-stamp touches only the current month**, not future months that already
  exist.
- **`computeCompoundAdjusted` is N+1-ish.** Fine at the current scale.
- **To verify:** cancelable compound movements (`isCancelable`) count as a single movement in the
  statistics.

### Envelopes and transfers

- **An envelope can overflow into another account's envelope.** `overflowsTo` isn't checked against
  the account; the overflow redirect then fails (`TRANSFER_CROSS_ACCOUNT`) inside the movement create
  that triggered it, after the movement was saved. (`functional/rules-enforcement.md`, _Gaps in today's code_.)
- **`EnvelopeService.update()` persists a whole `Envelope` from the IPC.** Envelope attributes derived
  from movements (e.g. a running balance) should be computed the way `PeriodSummary` is, not
  hand-edited. Works today because there are no such derived fields yet; will need rework once there
  are. Not blocking.
- **Auto-overflow is one-way.** Lowering or deleting the income that caused an auto-transfer doesn't
  reverse it; the surplus stays moved.
- **`getAvailableBudget` returns 0 for an envelope without a budget.**
- **Deleting an envelope deletes its transfers.** Its allocations move to the default, but
  `transfers.from_envelope_id` / `to_envelope_id` are `ON DELETE CASCADE`, so its transfers vanish
  and the other envelope's balance changes. Its starting balance is lost too. Fixed by the merge
  (decided 2026-11-28, `functional/functional-overview.md`, _Envelope_).

### Movements

- **`Movement.create` creates the movement on the default account.** May be fine, but then the
  default account has to be changed before creating movements elsewhere. Alternative: keep a
  session-level "selected account" (not stored in the DB).
- **Movement update checks less than create** (2026-11-22): not the category, not that the movement
  exists (a missing id fails on the allocations' foreign key as `CONSTRAINT_VIOLATION`), not the
  tentative suffix when the date changes. (`functional/rules-enforcement.md`, _Gaps in today's code_.)
- **Periodic movements can change account through an update** (2026-11-24): the update writes
  `accountId` as given. Decided: nothing owned by an account moves to another account. (Movements:
  fixed 2026-12-06, `FIELD_FINAL`.)
- **A default envelope can have a savings cap** (2026-11-24). Its overflow would target itself and is
  skipped. Decided: the default has no cap; `setDefault` clears it.
- **An account with movements can't be deleted** (2026-11-24): `movements.account_id` has no
  `ON DELETE CASCADE`, so the delete fails as `CONSTRAINT_VIOLATION`. Not verified by a test.
- **Movement create and update don't check that the envelopes belong to the movement's account.**
  `movementService.create` books the movement on the default account whatever envelopes it's given,
  so an envelope from another account produces a cross-account movement (and a summary for that
  account and envelope). Found 2026-11-19: `account.service.test.ts`'s `getStats` tests do exactly
  that (a new account's envelope, a movement on the default account) and pass only because of it.
  Fix with the account selection (above); the tests then need the movement on the right account.

### Periodic movements

- **A periodic movement's envelopes aren't checked against its account.** `validateEnvelopeMap`
  only checks they exist. (`functional/rules-enforcement.md`, _Gaps in today's code_.)
- **The reconcile-first guard only checks the previous month.** It enforces "tentatives form a
  suffix", but with a gap: if month N has a tentative, N+1 is empty or confirmed, and you book a
  confirmed movement in N+2, then `getPrevious(N+2)` = N+1 has no tentative, so it's allowed, leaving
  an unconfirmed tentative behind confirmed months. Reachable by deactivating a template after N (so
  N+1 gets no instance) or deleting N+1's tentative. The ending-balance chain then carries unconfirmed
  money under confirmed periods, which is what the invariant should prevent. Either check "any
  earlier month has a tentative" or document the limitation. No test covers the gap.
  - In practice: coming back 5 months late generates tentatives for all 5, and none can be confirmed
    before the earlier ones. But they can be deleted: delete them all and there's a 5-month gap with
    no tentatives, which the guard doesn't see.
- **Reactivating a periodic movement also skips the current month.** `setActive(id, true)` sets the
  cursor to the current month, which means "this month's instance already exists". The dormant gap
  isn't back-filled (as intended), but this month's instance isn't generated either, even if it's
  not due yet; the user has to create it early by hand. Setting the cursor to the previous month
  instead would keep the gap unfilled and still generate this month's. Found 2026-11-28.
- **Idea: instantiate periodic movements from the create-movement window.** Something like an
  "Instantiate periodic movement" button, so catching the app up at the start of the month can all
  be done from one window. For future consideration.

### Import

- **The import file picker opens before the tentative guard runs.**

---

## Frontend

### Notifications

Accepted edge cases; not to be fixed.

- **Hidden toasts keep counting down.** Toasts beyond `MAX_VISIBLE_NOTIFICATIONS` wait hidden, but
  their countdown runs, so they can expire without ever being seen.
- **A repeat can make a big popup overlap the next one.** The ×N badge appearing narrows the text,
  which can wrap onto a new line; the popup grows downward but Sonner doesn't move the notifications
  below it, so they overlap slightly.

### Contrast (paper theme)

- **Coloured text on light paper is under 4.5:1.** Kept as is for now (decided 2026-11-12). Positive
  and negative text on light-paper cards (where list amounts sit) is 4.3:1, and white text on info
  (info badges) is 4.4:1. All three pass only for large text. If it needs fixing, these are the
  smallest darkenings that pass on both light paper and white:

  | Token              | Now       | Alternative | Ratio                                   |
  | ------------------ | --------- | ----------- | --------------------------------------- |
  | `--color-positive` | `#16865B` | `#157F56`   | 4.7:1 on light paper                    |
  | `--color-negative` | `#D73E33` | `#D13429`   | 4.7:1 on light paper, white on it 5.0:1 |
  | `--color-info`     | `#3977D5` | `#2C6ED1`   | white on it 4.6:1                       |

  Each is a one-line change in `angular/src/tailwind.css` and in the design HTML's `:root` block.

- **Repeated-notification count is under 4.5:1 on error and info.** The "×N" count uses the type
  colour as background with ink text: success 13.4:1 and warning 8.0:1 pass, error 3.9:1 and info
  4.0:1 pass only for large text. The darker alternatives above make this worse (ink on `#D13429` is
  3.6:1), since they move the colour towards ink. Possible fixes: paper text with a 1px border in the
  type colour instead of a fill (15.6:1), or white text on error only (4.5:1).

---

## Build and packaging

- **Packaged build: a hard reload blanks the page.** A manual reload (Ctrl+R / DevTools) in the
  packaged app loads a blank screen: same cause as the wipe/seed bug fixed on 2026-07-10 (`file://`
  plus `<base href="./">` drops `index.html`). The app's own refreshes navigate client-side and are
  covered; a user-forced reload isn't. Possible fixes: `loadFile` plus a fixed `APP_BASE_HREF`, an
  `app://` protocol, or disabling the reload shortcut in the packaged build.

---

## Broader recommendations

Recorded so they aren't lost; none is blocking. (From the July change history.)

- **i18n.** The backend already reports errors as `AppErrorCode`s, not text, so the frontend decides
  every user-facing string. Missing: a translation library (e.g. `ngx-translate` or `transloco`), the
  text catalogues, and routing every user-facing string (error texts included) through it.
- **Confirm account deletion by typing its name.** Important to avoid accidental destructive deletes
  (cascades to envelopes, movements and tags).
- **Bulk editing of "this month's movements", excluding budgets from the total, keyboard shortcuts:**
  parking lot.
- **Set envelopes' starting balances when creating an account.** Let the user create envelopes at the
  same time as the account and split the account's starting balance across them. Envelopes created any
  other way must have `startingBalance = 0`.

---

## Closed

Issues that are solved but explain a decision someone might otherwise undo.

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

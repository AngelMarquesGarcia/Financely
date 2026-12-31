# Period summaries

How the stored monthly summaries are created, kept up to date and deleted, **as the code is today**
(2026-11-19). It's the starting point for the rework: the [known bugs](#known-bugs) are real,
reproduced with the numbers given, and the [rework ideas](#rework-ideas-under-discussion) at the end
are being discussed. If the rework drops lazy cleaning, this description stays as a record of that
design (for the report, and in case it's useful again), next to the new one. The full field list is in `README.md` (_Key domain type_); this doc is about how
summaries are computed and kept current.

## What a summary is

A **period** is `(accountId, envelopeId | null, year, month)`; a `null` envelope is the account
level. A movement lands in one period per envelope it's split across, **plus** its account-level
period (`Movement.getPeriods()`). A transfer lands in two envelope periods (from and to), never the
account level: it moves money between envelopes, so the account's total doesn't change.

A **summary** is the stored row for one period, and exists only for periods with activity. Its
fields come from five places:

- **Aggregates**, computed from the period's own movements: totals, averages, count, cash flow, plus
  three statistics mirrors (without anomalies, compound-adjusted, both).
- **The balance**: `endingBalanceCents = anchor + cashFlow + netTransfers`. The **anchor** is the
  ending balance of the latest earlier summary of the same account and envelope, skipping months that
  have none (**gaps**); if there's no earlier summary, the envelope's (or account's)
  `startingBalance`. So each balance depends on every earlier one: the **chain**.
- **The transfers' figures**, computed from the envelope's transfers of the month: `netTransfers` and,
  since 2026-12-30, the ones movements have (in, out, their averages and how many). Only the net enters
  the balance. All 0 at account level.
- **Snapshots** of the envelope's settings, envelope-level summaries only (account-level ones have
  none): `budgetCents` and `maxSavingsCents`, as the envelope had them when the summary was created.
  A recompute keeps them, so a past month keeps the budget it had back then even after the envelope's
  budget changes. Editing an envelope re-stamps only the current month's summary
  (`stampEnvelopeSnapshot`). They're read by the overflow redirect (`maxSavings + budget` is the
  threshold) and shown by the frontend.
- **The rest**: `notes`, the only field the user edits, kept on recompute; `tentative`, true while
  the period holds a tentative movement.

### `dirtyState`

Writes don't recompute anything. They only mark what's stale, and the summary is brought up to date
the next time it's read (**lazy cleaning**). The idea, in plain terms:

- **Marking**, on write:
  1. A summary is created when a movement is created in a period that has none.
  2. When a period's movements change, its summary is marked `MODIFIED`: it has to be recomputed
     from its movements.
  3. The later summaries are marked `DIRTY`: only their ending balance is stale, to be recomputed
     once the ones before them are clean.
- **Cleaning**, on read:
  1. When a summary is read, it's checked for either mark.
  2. If it has one, go back to the latest clean summary, then rebuild forward from there: `MODIFIED`
     ones are recomputed, `DIRTY` ones only re-anchored on the one before.

That's the intent. The code walks back only from a `DIRTY` summary; a `MODIFIED` one is recomputed
on top of its predecessor as stored, clean or not (bug 2).

The states:

- `MODIFIED`: the period's movements changed, so the aggregates are stale. Cleaning recomputes the
  whole summary.
- `DIRTY`: an earlier month changed, so only the balance is stale. Cleaning re-anchors it on the
  previous summary, cleaned first.
- `CLEAN`: up to date.

```mermaid
stateDiagram-v2
    [*] --> CLEAN: create (computed right away)
    CLEAN --> MODIFIED: markDirty (its movements changed)
    CLEAN --> DIRTY: markLaterDirty (an earlier month changed)
    DIRTY --> MODIFIED: markDirty
    MODIFIED --> MODIFIED: markLaterDirty (left as is)
    MODIFIED --> CLEAN: read, recompute everything
    DIRTY --> CLEAN: read, re-anchor the balance only
    MODIFIED --> [*]: read, no movements or transfers left (deleted)
```

## The code

| File                                                       | Role                                                                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `electron/services/period-summary.service.ts`              | The engine: every method below                                                                       |
| `electron/repository/period-summary-repository.service.ts` | SQL: get, insert, update, delete, `getLatestBefore`, `markLaterDirty`, `stampEnvelopeSnapshot`       |
| `electron/services/basic-summary.ts`                       | `computeBasicSummary`: totals, averages and count of a movement list (also used by filter summaries) |
| `electron/services/compound-summary.ts`                    | `computeCompoundAdjusted`: the compound-adjusted mirrors                                             |

### Writing: marking what's stale

Called by the other services after they change data (see [who triggers what](#who-triggers-what)).

| Method                                  | What it does                                                                                                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `periodTouched(period, rechain = true)` | The usual entry point, "something changed in this period". No summary yet: `create`, then `markLaterDirty` (a new month moves every later balance). Else `markDirty`.                                                          |
| `markDirty(period, rechain = true)`     | Sets the summary `MODIFIED`. With `rechain`, also `markLaterDirty`. Expects the summary to exist: throws `INTEGRITY_CHECK_FAILED` if it doesn't (see below).                                                                   |
| `markLaterDirty(period)` (repository)   | Every later `CLEAN` summary of the same account and envelope becomes `DIRTY`, in one `UPDATE`.                                                                                                                                 |
| `create(period)`                        | Throws `PERIODSUMMARY_ALREADY_EXISTS` if a summary exists; else computes it (`calculatePeriodSummary`) and inserts it `CLEAN`. Also the `periodSummary:create` channel, whose handler checks the period first (`checkPeriod`). |
| `recomputeTentativeState(period)`       | Refreshes only the `tentative` flag. Confirming a movement changes no amount, so nothing is marked.                                                                                                                            |
| `touchCompoundOwnerPeriods(compound)`   | Marks the compound's owner-month periods `MODIFIED`, without `rechain`: compounds change statistics only, never balances.                                                                                                      |
| `backfillPeriodSummaries()`             | At startup and after a restore: `periodTouched` for every period with movements. Rebuilds the ones missing or out of date.                                                                                                     |
| `editNotes(period, notes)`              | The user's edit. Throws `PERIODSUMMARY_NOT_FOUND` if there's no summary.                                                                                                                                                       |
| `upsert`, `update`, `delete`            | Raw writes behind their channels, for maintenance. They skip the state machine.                                                                                                                                                |

`markDirty` used to throw `PERIODSUMMARY_NOT_FOUND` there, an oversight: every caller checks first
(`periodTouched` itself, and `checkExists` in movement delete), so a missing summary there is a bug
in the caller, not a request for something that doesn't exist. It's `INTEGRITY_CHECK_FAILED` since
2026-11-19.

### Reading: cleaning before returning

| Method                               | What it does                                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `getByPeriod(period)`                | Cleans the summary if it isn't `CLEAN`, then returns it. `null` if there's none, or if cleaning deleted it. |
| `getAll()`                           | Every summary, cleaning the stale ones; those deleted while cleaning are left out.                          |
| `getLatestPeriodSummary(envelopeId)` | The envelope's latest summary, cleaned (the Envelopes page shows its balance). `undefined` if there's none. |

So reads write: any read can recompute, update or delete rows.

**Cleaning** (`cleanPeriodSummary`, which hands the work to `cleanPeriodSummaryB`):

- `CLEAN`, or no summary: returned as is.
- `MODIFIED`: recomputed with `calculatePeriodSummary` and saved `CLEAN`. **If that throws, for any
  reason, the summary is deleted** and `undefined` is returned. The intended case is a period left
  empty (no movements, no transfers).
- `DIRTY`: takes the previous summary (`getLatestBefore`) and cleans it first, recursively, back to
  the first non-stale one. The balance is re-anchored on the previous summary's ending balance (or
  the starting balance if there's no previous summary, or if cleaning deleted it). Saved `CLEAN`.

### Computing a summary

`calculatePeriodSummary(period)`, used by `create` and by cleaning a `MODIFIED` summary:

1. The period's movements (`movementService.getByPeriod`) and, for an envelope, its net transfers.
2. Neither: throws `PERIODSUMMARY_PERIOD_EMPTY` (the "period is empty" signal that cleaning
   catches).
3. `buildSummary`: looks up the account and envelope names (`INTEGRITY_CHECK_FAILED` if missing);
   checks every movement is the period's account (`INTEGRITY_CHECK_FAILED`); `computeBasicSummary`
   with and without anomalous movements; `computeCompoundAdjusted`. `computeBasicSummary` takes
   each movement's amount for the envelope, or envelopes in a filter summary (`amountForEnvelopes`, `undefined` if the movement isn't
   in it, which it turns into `INTEGRITY_CHECK_FAILED`).
4. The snapshots: kept from the existing row if there is one, else taken from the envelope.
5. The anchor: `getLatestBefore` **as stored, not cleaned** (bug 2), or the starting balance.

The checks in step 3 can't fail today: the movements come from queries that already filter by the
period's account and envelope. (Until 2026-11-19 they, and the empty period, threw
`INCORRECT_PARAMETERS`; `functional/shared/logging.md`, _Integrity checks_.)

`recalculateForPeriod` and `recalculateFromMovement` recompute eagerly, but **only the tests call
them**.

### Who triggers what

| Action                   | Calls                                                                                                                                                           |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Movement create          | `periodTouched` for each of its periods. For confirmed income, the overflow redirect, which reads the summary (`getByPeriod`), so it's cleaned right then       |
| Movement update          | `periodTouched` for the old and new periods, with `rechain` only if amount, sign, month or split changed. Compound child: `touchCompoundOwnerPeriods`. Overflow |
| Movement delete / bulk   | `markDirty` for each period that has a summary. Compound child: `touchCompoundOwnerPeriods`                                                                     |
| Movement confirm         | `recomputeTentativeState`; overflow redirect                                                                                                                    |
| Transfer create / delete | `periodTouched` for both envelope periods                                                                                                                       |
| Envelope update          | `stampEnvelopeSnapshot` on the current month. (Its comment says "current + future"; the SQL only stamps the current month)                                      |
| Envelope delete          | Deletes its summaries; `periodTouched` for the default envelope's periods its movements moved into                                                              |
| Compound changes         | `periodTouched(…, false)` for the children's periods; `touchCompoundOwnerPeriods`                                                                               |
| App start, restore       | `backfillPeriodSummaries`                                                                                                                                       |

## Sequences

### A movement in a month without a summary

```mermaid
sequenceDiagram
    participant MS as MovementService
    participant PS as PeriodSummaryService
    participant R as PeriodSummaryRepository
    MS->>MS: insert the movement
    loop each of its periods (envelopes and account level)
        MS->>PS: periodTouched(period)
        PS->>R: getByPeriod(period)
        R-->>PS: none
        PS->>PS: create(period)
        PS->>PS: calculatePeriodSummary(period)
        Note over PS: movements and transfers, buildSummary,<br/>snapshots, anchor from getLatestBefore (as stored)
        PS->>R: insert (CLEAN)
        PS->>R: markLaterDirty(period)
        Note over R: later CLEAN summaries become DIRTY
    end
```

With a summary already there, `periodTouched` calls `markDirty` instead, as in the next one.

### Editing a movement in a past month

```mermaid
sequenceDiagram
    participant MS as MovementService
    participant PS as PeriodSummaryService
    participant R as PeriodSummaryRepository
    MS->>MS: update the movement
    Note over MS: periods are the old ones and the new ones<br/>rechain if amount, sign, month or split changed
    loop each period
        MS->>PS: periodTouched(period, rechain)
        PS->>PS: markDirty(period, rechain)
        PS->>R: update (MODIFIED)
        opt rechain
            PS->>R: markLaterDirty(period)
        end
    end
    Note over PS: nothing is recomputed yet
```

### Reading a stale summary

```mermaid
sequenceDiagram
    participant C as Caller
    participant PS as PeriodSummaryService
    participant R as PeriodSummaryRepository
    C->>PS: getByPeriod(P)
    PS->>R: getByPeriod(P)
    alt MODIFIED
        PS->>PS: calculatePeriodSummary(P)
        PS->>R: getLatestBefore(P), as stored, not cleaned
        PS->>R: update (CLEAN)
    else DIRTY
        PS->>R: getLatestBefore(P)
        PS->>PS: clean the previous summary (recursive)
        Note over PS: anchor is the previous ending balance,<br/>or the starting balance if there is none
        PS->>R: update (balance re-anchored, CLEAN)
    end
    PS-->>C: the clean summary
```

### Deleting a month's last movement

```mermaid
sequenceDiagram
    participant MS as MovementService
    participant PS as PeriodSummaryService
    participant R as PeriodSummaryRepository
    MS->>MS: delete the movement
    MS->>PS: markDirty(period), MODIFIED and later months DIRTY
    Note over PS: later, on a read
    PS->>PS: cleanPeriodSummaryB
    PS->>PS: calculatePeriodSummary throws PERIODSUMMARY_PERIOD_EMPTY<br/>(no movements, no transfers)
    PS->>PS: caught by a bare catch
    PS->>R: delete(period)
    Note over PS: getByPeriod returns null,<br/>getAll leaves it out
```

## Derived values

Moved from `invariants-v1.md` (2026-12-03; deleted 2026-12-07). Values computed from others: they hold if the code that computes them is right, not because a write
is checked. No code; a mismatch would be an integrity failure. None is a sensible database check (it
would recompute the summary in SQL). **⚑ all**, to review whether any needs a code or a check.

| Id               | Rule                                                                                                                                                              | Kept by                                          | Source              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------- |
| ⚑ `D-CHAIN`      | A summary's ending balance must be the previous month's ending balance plus its cash flow and net transfers; the first month must start from the starting balance | The summary engine (bugs 2 and 3 break it today) | tech-ref, summaries |
| ⚑ `D-AGGREGATES` | A summary's totals, averages and count must match its month's movements                                                                                           | The summary engine                               | summaries           |
| ⚑ `D-REAL-MONEY` | Balances and cash flow must be the same with or without anomaly flags and compounds; those only change the statistics mirrors (`D1`)                              | `computeCompoundAdjusted`, the anomaly mirrors   | overview, tech-ref  |
| ⚑ `D-TRANSFERS`  | Transfers must move money between envelopes only: they never change an account's income, expense or cash flow                                                     | Account-level summaries ignore transfers         | overview, tech-ref  |

## Known bugs

**1. Throwing as a signal, and catches that swallow everything.** An empty period is reported by
throwing (`PERIODSUMMARY_PERIOD_EMPTY`), and two callers catch it to mean "delete the summary":

- `cleanPeriodSummaryB` (`MODIFIED`): `catch { delete }`.
- `recalculateForPeriod`: `catch { delete }` around everything, with an inner `catch { create }` that a
  `PERIODSUMMARY_NOT_FOUND` thrown on purpose jumps to.

Both are bare `catch {}`: **any** error in the computation (a broken invariant, a failed lookup, a
database error, a bug) deletes the summary, and nothing is logged. In `recalculateForPeriod`, a failed
`update` falls through to `create`, which throws "already exists", which the outer catch turns into a
delete. (`getLatestPeriodSummary` and the overflow redirect, `transferService.redirectOverflowIfNeeded`,
also wrapped `getByPeriod` in a bare `catch` to mean "no summary"; since 2026-11-19 `getByPeriod`
returns `null` and they check for it.)

**2. A `MODIFIED` or new summary anchors on a stale predecessor.** `calculatePeriodSummary` takes the
anchor from `getLatestBefore` as stored, without cleaning it (only the `DIRTY` path cleans the
previous one). If that predecessor is `DIRTY`, its balance is old, and the result is saved as
`CLEAN`, so it stays wrong until something touches that month again. Reproduced (one envelope,
starting balance 0, incomes of 100 in January, February and March, all read once):

- Edit January to 500 (January `MODIFIED`, February and March `DIRTY`), then edit March to 200: March
  ends at **400** instead of 800 (it anchored on February's old 200).
- With only January and February: edit January to 500, then add 100 in March (no summary yet): March
  is created at **300** instead of 700.

**3. A predecessor deleted while cleaning drops the chain.** In the `DIRTY` path, if the previous
summary is `MODIFIED` and empty, cleaning deletes it and returns `undefined`; the anchor then falls
back to the starting balance instead of the summary before it. Reproduced: expenses of 100 in
January, February and March; deleting February's movement leaves March at **−100** instead of −200
(January is ignored).

**4. `periodSummary:create` didn't check its period** _(fixed 2026-11-19)_. It's one of the two
channels that take a period from the frontend, and nothing checked the account and envelope in it:

- **An account or envelope that doesn't exist:** the period finds no movements and no transfers, so
  it was refused as empty (`INCORRECT_PARAMETERS`). Harmless, but misleading: the real problem is a
  stale id, not an empty month.
- **An envelope from another account:** the movement query filters by account and envelope, but the
  transfer query (`netForEnvelopePeriod`) by envelope only. If that envelope has transfers that
  month, the period isn't empty, and a summary is created under the wrong account (with the
  envelope's starting balance as anchor). Not reproduced; read from the code.

**The fix:** the `create` and `getByPeriod` handlers check the period on entry
(`periodSummaryService.checkPeriod`): the account exists (`NOT_FOUND`), and the envelope
exists and belongs to that account (`NOT_FOUND` on the Envelope, a missing membership). The lookups
further in (`buildSummary`, `startingBalanceFor`) then can't fail from a request, so a missing
account or envelope there is `INTEGRITY_CHECK_FAILED` (the _Not found_ rule in
`functional/shared/logging.md`). The check is in the handlers, not in `create` itself: internal callers
pass periods built from stored movements, and one test builds a movement whose envelope is in
another account (`known-issues.md`: movement create doesn't check that).

**Minor:**

- `recalculateForPeriod` and `recalculateFromMovement` are dead code outside the tests.
- `stampEnvelopeSnapshot`'s comment says current and future months; the SQL only stamps the current
  one.

## Rework ideas (under discussion)

To design after the logging commit. Not decided.

- **Rules to settle** (moved from the rules, now `rules.md`, 2026-12-03). Its _Period summary_ section
  depends on this rework:
  - If summaries aren't stored, the whole section goes (only `notes` would keep a table).
  - (proposed) Every account and envelope has a summary for every month from its creation date to
    the current month. A duty at startup and creation, not a rule on a write.
  - Future dates: if summaries stay stored and are created "up to the current month", a movement or
    transfer dated after this month has no summary. Then "not after the current month" becomes a
    rule (integrity, not intent) for every movement and transfer, not only for periodic instances
    created by hand (`PERIODIC_DATE_FUTURE`).
  - The (new) rules from v2: `FIELDS_INCOMPLETE(envelopeId, envelopeName)`, each statistics mirror
    all set or all null, `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`, and `≥ 0` on the budget and cap.
  - The derived values (_Derived values_ above) hold today only if the engine is right; whether any
    needs a check.
- **Whether summaries are stored at all** (reconsider `DEC-2`, 2026-11-28). Storing them was an early
  choice over computing them on every read. Computing a month means going through its movements, a
  few hundred at most, which should be close to instant; `BasicSummary` is already computed on
  request. The balance chain is the catch: a month's ending balance needs the months before it (sum
  everything up to that month in one query, or keep only the balances stored). Without stored
  summaries, most of the ideas below (lazy cleaning, gaps, when a summary is created, the need for no
  future movements) go away. Only `notes`, the one field the user edits, would need a table of its
  own.

- **Drop lazy cleaning; recompute on write.** A write recomputes the periods it touched, then
  re-chains the later months' balances in order (each one `previous + cashFlow + netTransfers`).
  `dirtyState`, `markLaterDirty` and the cleaning methods go away, and reads stop writing. Most of the
  engine's complexity, and bugs 2 and 3, come from the lazy part. The cost: an edit years back updates
  one row per later month for each affected envelope and the account, a few hundred rows in one
  transaction. Bulk operations (import, bulk delete, a future editing mode) collect their periods and
  recompute once.
- **No gaps: a row for every month in the chain**, empty months included. The anchor is always the
  previous month, so `getLatestBefore` and the gap skipping go away, and an emptied month keeps a row
  of zeros instead of being deleted (no deletion while cleaning, so no bug 3).
- **The chain runs from the envelope's creation month to the current month** (leaning). The last
  period is then always known: this month.
- **Done before the rework** (decided 2026-12-06): creation dates with `DATE_BEFORE_START`, the
  starting balances moving onto the envelopes (account create with its envelopes), and the envelope
  merge, which marks B's summaries `MODIFIED` for now (`technical-reference.md`, _Envelope merge_).
  The rework picks up only their effect on summaries (the chain's start, the merge's summary step).
- **Accounts and envelopes get a creation date** (`DEC-35`), picked by the user, not the
  day the row was inserted (they can be entered after the fact). Same rules for both:
  - The chain starts that month, with the `startingBalance` as the first anchor.
  - **No movement or transfer may be dated before it.** To book an older one, the user moves the
    date back first (which extends the chain backwards); moving it forward is refused while there are
    movements before the new date.
  - Checked on movement create and update, transfer create, and account and envelope update.
  - Follows from it: an envelope can't start before its account.
  - Open: how to make sure no write path misses the check. Options discussed: checks in the services
    (for the user-facing code) backed by the repository's write methods (`insertMovement`,
    `updateMovement`), SQLite triggers, or a suite of queries listing
    violations run after every test.
- **Summaries are created by the things that open a month, not by movements** (leaning). Movements
  only update existing summaries: creating them stops being a movement's job, which keeps the two
  independent. Months start empty and are filled in as movements arrive.
  - **Creating an account or envelope** creates its summaries, from its creation date's month up to
    the current month.
  - **At startup**, for each account and envelope: start at the current month and go back until a
    month that has a summary, creating the missing ones (empty, anchored on the one before). Run as
    one of the frontend-triggered startup tasks (like `periodicMovements:runDue`, from
    `app.config.ts`), so it's an endpoint that could also be offered as a button.
  - **The app left open past the end of a month:** not handled; the next startup catches up. Not
    worth checking the date continually (known issue, low priority).
  - It needs **no future movements** as an invariant: a movement dated after the current month would
    have no summary. Today nothing stops one (only periodic instances refuse future dates,
    `PERIODIC_DATE_FUTURE`).
- **When a summary is created, the alternatives:** on write (today, `periodTouched`), or on read
  (`getByPeriod` creates a missing one, or the frontend asks for it after a 404). Creating on read is
  a read that writes, the same thing lazy cleaning does.
- **Errors:** no throwing as a signal (an empty period becomes a return value), no bare catches;
  internal checks throw `INTEGRITY_CHECK_FAILED` with a message (`functional/shared/logging.md`).

### From the component library

The user's notes while building the summaries' components (2026-12-29 to 31).

- **A cache** (verbatim):

  > when reworking the PeriodSummaries, having a cache would be good. For example, when entering the PeriodSummary page a
  > cache is started. Any PeriodSummary calculated is stored (no movements will be created from this page so they'll never
  > need to be recalculated until we leave the page). Then if we move around and try a bunch of different ones we always have
  > them at hand. The cache could persist until ANY movement is created or edited or deleted, which invalidates the whole
  > cache. This way we get the advantage of saving some stuff without needing to handle individual dirty status and
  > recalculation. Better, the cache is created whenever a PeriodSummary is created for another reason, and invalidated
  > altogether whenever a movement (and transfer?) is created, edited, or deleted. Could even go a bit more detailed and have
  > a movement update only invalidate (delete from cache) summaries at that date or later. I think the important bit is
  > they're wholly deleted. They're not kept marked as whatever. Any that would be recalculated is deleted altogether. The
  > issue with not storing them all, in general, becomes stuff like the balance, which is chained, and depends on all
  > previous movements. I guess the rework will have to go next with how much I'm thinking about its inner workings right now.

  To the "transfer?": yes, they change the balances. So does whatever else a summary depends on: starting balances, budget
  and cap, groups, merges, imports and restores.

- **Computed on the spot instead of stored:** the user's most likely choice (2026-12-29). See above, _Whether summaries are
  stored at all_.
- **A `bottomSavingsCap`** (verbatim, with the next two):

  > for the periodsummary rework, we might wanna make a "bottomSavingsCap", to suggest a transfer into an envelope if its
  > savings fall below a certain amount. Also, something I thought but is NOT A GOOD IDEA, an automatic transfer for however
  > much the budget is at the beginning of the month. This would be INACCURATE, as the money into an envelope should come from
  > actual movements (mainly the salary, split into the different envelopes). Could be interesting to think about the link
  > between expected inflow into an envelope from periodic movements and budget. In theory they should either match, or inflow
  > be greater (to accumulate savings). Regardless of how it should be, I'm unsure wether the app should actually care about
  > it or enforce it. Will need to think about it.

- **What anomalous movements count in** (`DEC-29`).
  - A month answers two questions. For everyday spending, look at what's left of the budget, without anomalies. For a big
    purchase, look at the savings (the balance), and maybe at what's left of the budget too.
  - "Anomalous movements are what savings are for. Not what monthly budgets are for." With a budget of 300, spending 200 plus
    a purchase of 1000 is technically over it, but saying so doesn't help to see how the month is going.
  - Like a yearly group, an anomalous movement doesn't belong to any one month. It did happen, so it counts over several
    months or a year, and it can always be included.
  - So: the budget without anomalies by default, and maybe the cash flow too; the balance, always with them.
  - Maybe the summary's own fields go without anomalies and the nested one with them, the other way round from now
    (`summaryWithoutAnomalies`). To decide: what happens when several months or several summaries are added up.
  - It also has to look at `maxSavings` and the automatic transfers: an anomalous expense takes from the balance they're
    worked out from.
  - In the period summary's component, with anomalous movements left out, cash flow plus transfers isn't the change in the
    header, which always counts them. Only the checkbox explains it.
- **Transfers as a `BasicSummary` of their own.** They have the same figures as the movements, but as separate fields of the
  summary (`transfersInCents`…).
- **The statistics adjusted for groups** aren't shown in the period summary's component, only the ones without anomalies.
- **Yearly groups at envelope level.** Today one that isn't cancelable still counts in its envelopes' months, like a group
  that counts in another month (D4). Whether "counts in no month" should include them is left for the rework (user).
- **To test it:** `electron/__tests__/services/summaries-random.test.ts` makes random changes and after each one compares
  every summary with the movements added up by hand. What goes wrong today is left out of its normal run and listed in it
  (`known`); a second test expects those to fail. When the rework fixes them that one fails: delete it and `known`, so the
  normal run covers everything. It uses the services' public calls, so it should survive the rework. Not covered yet:
  tentative and periodic movements, caps and their automatic transfers, merges, and changes to a starting balance.

### Also part of the rework

Moved from `tracking/next-steps.md` on 2026-12-08.

- **The plan:** fix bugs 1–3 (_Known bugs_; 4 is fixed) and maybe simplify the engine (the ideas
  above). Design the plan first, in this doc. Update `technical-reference.md` (_Period summary
  engine_) and `README.md`'s `dirtyState` description to match. First question (2026-11-28): whether
  summaries are stored at all, or computed on read.
- **Codes:** `PERIODSUMMARY_NOT_FOUND`, `PERIODSUMMARY_ALREADY_EXISTS` and
  `PERIODSUMMARY_PERIOD_EMPTY` switch with it (`rules.md`, _From today's codes_), as do the
  summaries' named `CHECK`s and `PERIODSUMMARY_ACCOUNT_LEVEL_INVALID`.
- **IPC surface** (checked 2026-12-07). `upsert` has no caller: it came with the first
  `PeriodSummary` commit (`53a3e59`) as part of a generic CRUD set, and only a test uses it. `update`
  is a raw overwrite of the whole row (no recompute, no checks), and its only real use is the notes,
  for which `PeriodSummaryService.editNotes` exists but isn't wired to a channel. Proposal: remove
  `upsert`, and replace `update` with a notes-only channel (`editNotes`). Also, `create` is typed
  `create(summary: PeriodSummaryT)` in `shared/interfaces.ts` and `preload.ts`, but the handler
  takes a `PeriodT` (it works because a summary carries the period's fields); `API_CONTRACT.md`'s
  `create(period)` is the right one.
- **Creation dates and starting balances** were done before (2026-12-06/07); the rework picks up
  only their effect on summaries (above). Starting balances (`DEC-22`,
  `functional-overview.md`, _Envelope_) are final. Converting existing data (the default envelope
  taking the account's starting balance) changes the first anchor of that envelope's summaries, so
  they'd need marking stale too.

# Financely — Technical Reference

Low-level companion to [functional-overview.md](functional-overview.md): data flow, schema, and the
non-obvious algorithms. Read the overview first for the _why_; this is the _how_.

## Architecture & data flow

Three mini-projects: `angular/` (renderer), `electron/` (main), `shared/` (types + IPC contract).

```
Angular component → ElectronService (RxJS) → window.* (contextBridge) →
ipcRenderer.invoke → ipcMain.handle → handler → service → repository → SQLite (better-sqlite3, sync)
```

- **Wire types vs domain classes:** `shared/types.ts` holds flat DTOs (`MovementT`, …) that cross IPC
  by structured clone. `shared/domain.ts` holds classes with behavior (`Movement`, `Period`, …), each
  with `static from(dto)`. **Handlers are the only conversion boundary** — they map T→class on the way
  in; services never see wire types for entities; structured clone serializes classes back out.
- **Errors:** services throw `AppError(AppErrorCode.X)`; `handle()` turns every outcome into an
  `IpcResult` envelope, each request in one transaction (SQLite constraint errors → the code they
  map to, the rest → `UNKNOWN`, logged); the renderer's `ErrorTextService` resolves codes to text (i18n seam). Full flow:
  `error-handling.md`.
- **Money/date:** integer cents; dates stored as ISO `YYYY-MM-DD` text, converted Date↔ISO in the
  repository (TZ-stable via local components). Month comparisons use `strftime('%m')−1` (0-indexed).

## Schema (tables → key columns)

- `accounts(id→envelopes.default_for DEFERRED, name UNIQUE, description, starting_balance (FINAL), creation_date)`
- `envelopes(id, name, account_id→accounts CASCADE, is_default, default_for (computed), starting_balance (FINAL), budget_cents, max_savings_cents, overflows_to→envelopes SET NULL, creation_date, UNIQUE(account_id, name))`
- `categories(id, name UNIQUE, color, emoji)`
- `defaults(id = 1, account_id→accounts, category_id→categories)` — one row: the default account and category
- `movements(id, account_id, name, concept, quantity_cents, isPositive, date, category_id, additional_notes, template_id→periodic NO ACTION (FINAL), is_tentative, is_anomalous, parent_id→compound SET NULL)`
- `movement_envelope(movement_id→movements CASCADE, envelope_id→envelopes NO ACTION, amount_cents>0, PK(movement,envelope))` — **the split allocation**; every movement has ≥1 row summing to `quantity_cents`.
- `tags(id, type, name, color, UNIQUE(type,name))`, `movement_tags(movement_id, tag_id)`
- `compound_movements(id, account_id CASCADE, name, is_cancelable, owner_year, owner_month, is_yearly, is_anomalous, notes)` — `ownerMonth` in three columns: `owner_year`/`owner_month` are its `YearMonth`, null together, and always null if `is_yearly`
- `periodic_movements(id, account_id CASCADE, name UNIQUE, quantity_cents, isPositive, day_of_month 1-31, category_id, active, start_year/month, last_created_year/month)` (`startMonth` and the cursor `lastCreatedMonth`, each a `YearMonth` in two columns) + `periodic_movement_envelope` (default split; envelope_id→envelopes NO ACTION) + `periodic_movement_tags`
- `transfers(id, from_envelope_id, to_envelope_id (both →envelopes NO ACTION), account_id, quantity_cents>0, date, is_auto, notes)` — every column FINAL
- `write_flags(name PK)` — empty except inside an envelope merge, which sets `'merge'` so the triggers let its FINAL writes through (`rules-enforcement.md`, _FINAL fields_)
- `period_summaries(account_id, envelope_id, year, month, …aggregates…, ending_balance_cents, net_transfers_cents, transfers_in/out_cents, avg_transfer_in/out/amount_cents, transfer_count, transfer_in_count, budget_cents, max_savings_cents, notes, dirty_state, tentative, + without_anom_* (8), + compound_adj_* (8), + compound_adj_wo_anom_* (8))`

Defaults (`rules-enforcement.md`, _Defaults_): the default account and category are the `defaults`
row; the default envelope is the one whose computed `default_for` holds its account's id (unique),
and each account's id points at one, checked at the COMMIT, so an account is created with its default
envelope in one transaction. Migrations: a `meta.schema_version` + ordered `if (current < N)`
blocks applied at startup (`ensureSchema`, non-destructive). While the version stays 1 there are no
migrations: a table that doesn't match the schema stops the start with a message to delete the
database (`checkTablesMatchSchema`).

## Period summary engine

Identity: `(accountId, envelopeId|null, year, month)`. Stored, not derived. Four stat views live in one
row: base (all-inclusive), `withoutAnomalies`, `compoundAdjusted`, `compoundAdjustedWithoutAnomalies`
(each `null` when it would equal the base). Only the **base** feeds balances.

**Ending-balance chain:** `ending(P) = ending(P−1) + cashFlow(P) + netTransfers(P)`; the first period
anchors on the envelope's (or account's) `startingBalance`.

**Dirty-state machine** (`CLEAN | MODIFIED | DIRTY`):

- `MODIFIED` = aggregates need recompute from movements; `DIRTY` = aggregates fine, only ending-balance
  needs re-chaining from a dirtied predecessor.
- A mutation marks its period `MODIFIED` and every later period of the same envelope `DIRTY`.
- On read, `getByPeriod` cleans lazily: recurse to the previous period first, recompute a `MODIFIED`
  period's aggregates, then re-chain a `DIRTY` period's ending balance. Empty periods self-delete.

**Snapshots:** `budget/maxSavings` are copied onto the summary at creation and frozen on recompute;
editing an envelope re-stamps the current month only.

## Split allocations

A movement's envelopes live in `movement_envelope` as `{envelopeId → amountCents}` (`envelopeIdMap` in
memory). Invariant `sum(amounts) == quantity_cents` (enforced in service). A split movement therefore
belongs to **several** envelope-periods — `Movement.getPeriods()` returns one per allocation, and each is
touched on mutation.

## Overflow redirect

On income into a capped envelope: `threshold = maxSavings + (budget ?? 0)`;
`excess = endingBalance(period) − threshold`. If `excess > 0`, auto-create a transfer of `excess` from
the envelope to `overflowsTo` (or the account default), flagged `isAuto`, dated the 1st of the month.
Uses the period's frozen snapshot, not live envelope values. Fired only for confirmed income; transfers
never trigger it (no cascade). Not reversed when the source income later shrinks.

## Envelope merge

`DEC-23`, built 2026-12-07 (`functional-overview.md`, _Envelope_; `API_CONTRACT.md`,
`merge`; `EnvelopeService.merge`, `EnvelopeRepository.merge`). Merging A into B, one transaction,
in this order:

1. **Checks:** both exist, same account, A isn't the default, A ≠ B, `B.creationDate ≤
A.creationDate` (so none of A's rows predates B).
2. **Envelope values:** B's `startingBalance += A's`. This is the one write allowed to change a FINAL
   starting balance: the trigger that guards it lets it through while the merge's flag row exists
   (`rules-enforcement.md`). B's `budgetCents` and `maxSavingsCents` become the sums (null if either
   is null). The overflow fires when the balance passes budget + cap; each envelope was under its
   own before, so the merged one stays under the sum, and past auto-transfers stay valid.
3. **Allocations:** `reassignAllocations` (today's delete already has it) for `movement_envelope` and
   the periodic allocations: amounts are added where an owner has both, the rest are repointed. Each
   movement's sum is unchanged; a compound child keeps exactly one allocation. The repository
   re-sums every owner with a B allocation (`SPLIT_SUM_MISMATCH`, a set rule).
4. **Transfers:** delete those between A and B (inside one envelope they net to zero, and would
   break `TRANSFER_SAME_ENVELOPE`), then repoint the rest from A to B (through the merge's flag:
   a transfer's envelopes are FINAL, `rules-enforcement.md`, _FINAL fields_).
5. **Overflow targets:** `overflows_to = A` becomes B; B's own becomes null if it was A.
6. **Delete A.** Nothing links to it any more, so the `NO ACTION` foreign keys let it go.
7. **Summaries:** drop A's (with A); B gets one for each month A had one; mark B's from A's
   creation month on `MODIFIED`, so the usual cleaning
   recomputes them (decided 2026-12-06, before the rework). The account's are unchanged: its total
   doesn't move. The rework will replace this step (recompute, or nothing if summaries stop being
   stored). Caveats: their frozen budget/cap snapshots stay B's own, and a later month read alone
   can anchor on a still-`MODIFIED` earlier one (like bug 2, `period-summaries.md`).

## Periodic generation

Cursor = `lastCreatedMonth`, a `YearMonth` (null ⇒ nothing generated). `generateDueForAll` (startup)
walks each active template from `cursor+1` (or the start anchor) forward while `≤ current month`,
generating one instance per month; the current month is skipped until `now ≥ expectedDate`. Before each
one it reads the summaries, so a month isn't anchored on one with unread changes (`KI-1`). Instances
are **tentative**, route through `movementService.create` (so summaries/overflow apply), and copy the
template's tags. `expectedDate(y,m)` clamps `dayOfMonth` to the month length. Reactivation moves the
cursor up to last month (no back-fill, but this month is generated, right away if due). Early/additional instantiation is **confirmed** and rejects future dates.
Skipping the current month (`skipCurrentMonth`) sets the cursor to the current month without creating
an instance; it fails if this month's instance already exists.

**A start in the past** (`create` with `start`, 2026-12-29) runs the same loop at once, from the start
month, so the cursor ends at the last month created. Its instances are **confirmed**, and
the guard below is checked against the last of them before writing anything. With `asTentative` it isn't: the ones
from the month of the account's first tentative movement on are tentative, so none comes before a confirmed month.

**Reconcile-first guard:** `create`/`confirm` of a _confirmed_ movement, and `update` of a confirmed
one or that confirms it, asserts no earlier month of the account holds a tentative (`firstTentativeBefore`), else
`MOVEMENT_TENTATIVE_NOT_LAST` (2026-12-07; before, only the previous month was checked). The
triggers `movement_tentative_not_last_*` check the same on any write.

## Compound re-attribution

Invariant **D1** (`DEC-5`; the D numbers are `CompoundMovement-spec.md`'s): a compound never touches
balances/`netTransfers`/overflow — only the two `compound_adj_*` stat mirrors.
`computeCompoundAdjusted(period, rawMovements)` → `{adjusted, adjustedWithoutAnomalies} | null`:

- `reattributesAtLevel(c, envelopeId) = c.ownerMonth != null && (envelopeId == null || c.isCancelable)` —
  at account level both grouping and cancelable re-attribute; at envelope level only cancelable (a
  grouping's children keep counting in their real envelope, D4). A yearly one re-attributes too, but no
  period owns it, so its children are removed and injected nowhere.
- `getOwnedInPeriod(acct,y,m)` finds compounds anchored here; inject their children — a cancelable set
  as **one net** contribution (skipped if net 0), a grouping as **each child individually** (`amount =
full at account level, envelope share otherwise`).
- Children physically in this period whose compound re-attributes are **removed** from the raw set.
- Computed twice (with/without anomalous); returns `null` when equal to the raw aggregates.

**Cross-period propagation:** owner-month stats depend on children in other months, so any child
mutation (`movement.service` update/delete → `touchCompoundOwner`) or membership/attribute change
(`compound.service` → `refreshCompoundStats`) re-marks the owner periods `MODIFIED` (stats-only).

## Import / export (CSV)

Columns: `name, concept, quantity, date, account, category, envelope, tags, notes, anomalous, template,
group`. `quantity` = signed decimal (comma or dot). `date` = `YYYY-MM-DD` or `YYYY-MM` (→ day 01).
Envelope split = `Food:12.50|Fun:3.00`. Tags = `type/name` items joined by `|` (backslash-escapes
`| : /`). `account` is written on export, ignored on import (imports go to the chosen account).

- **`previewImport`** is pure (persists nothing) → `{drafts, issues}`. Informational issues
  (category/envelope fallback, tag-will-create, template/group unresolved) keep the row; blocking issues
  (missing name/concept, bad amount/date, split-sum mismatch) drop it.
- **`commitImport`** is one transaction reusing `movementService.create`; all-or-nothing; refused if the
  account has tentatives.
- **Backup** uses better-sqlite3's online backup API; **restore** validates then ATTACH-copies in place
  (not a file swap); a non-Financely DB is rejected (`RESTORE_INVALID_FILE`).

## Key invariants

The full list, with codes, the writes that can break each rule and where it's enforced, is in
[rules.md](rules.md) (how each is enforced: [rules-enforcement.md](rules-enforcement.md)).

- `sum(movement_envelope.amount) == movement.quantity_cents`.
- `ending(P) = ending(P−1) + cashFlow(P) + netTransfers(P)`; balances identical with/without any
  compound or anomaly flag (D1).
- One default per scope (partial unique indexes). Compound: ≥2 members, one account, cancelable ⇒ one
  envelope, `ownerMonth` a month (any), `'yearly'` or null.
- Transfers net to zero across an account (internal), so they never affect cash flow — only per-envelope balance.

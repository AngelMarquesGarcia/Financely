# Financely — Functional Overview

A local, single-user desktop budgeting app (Angular + Electron + SQLite). One `.sqlite` file per
install; no network. This document is the high-level map of **what exists, what its rules are, and
what happens automatically vs. by hand**. For internals see [technical-reference.md](technical-reference.md);
every rule with its code is in [rules.md](rules.md), and how each is enforced in
[rules-enforcement.md](rules-enforcement.md).

## Core conventions

- **Money:** integer cents everywhere. Never floats.
- **Month-oriented:** a movement has an exact date, but aggregation is by **month**. The date is
  mostly ordering/metadata; the "period" is `(account, envelope, year, month)`.
- **The app mirrors the bank:** each account stands for a real one, and each movement for one that
  happened in it, so an account's balance at the end of each month must match the bank's. Envelopes,
  splits and compounds only exist in the app, and never change that (`DEC-4`, `DEC-5`). The app can't
  check it: there's no link to the bank.
- **Real vs. statistical:** balances and cash flow always reflect _real_ money. Anomaly and compound
  features only re-slice the _displayed statistics_ — they never move money (`DEC-5`).
- **Defaults:** every account has one non-deletable default envelope; there is one default category
  and one default account. Deleting an entity reassigns or cascades rather than orphaning.

---

## Entities & features

### Account

The top-level money pool; owns envelopes (and, through them, movements).

- **Rules:** unique name; exactly one default account; a `startingBalance` (FINAL); can't delete the
  default.
- **Creation date** (implemented 2026-12-07): the day the account starts. Nothing in it is dated
  before: no movement, no envelope, no transfer, no periodic movement's first instance. Moving it
  earlier is always allowed; later only up to its envelopes' creation dates. Importing older
  movements moves it back to the earliest one.
- **Create:** the account is created with its envelopes (each a name and a starting balance; the
  first is its non-deletable default), the starting balances adding up to the account's. Without
  envelopes, it gets one default envelope (`Unassigned`) holding the whole starting balance. Deleting an
  account cascades → envelopes → movements → allocations/tags. _(Affected by `known-issues.md`,
  KI-11.)_
- **Manual:** CRUD, `setDefault`, view aggregate stats (`getStats`: totals, balance, envelope count,
  with an anomaly-excluded income/expense variant).

### Envelope

A named bucket inside an account ("Food", "Savings"). Every movement lives in ≥1 envelope.

- **Fields:** `startingBalance`, optional `budgetCents` (monthly spending cap), optional
  `maxSavingsCents` (savings cap), optional `overflowsTo` (redirect target), `creationDate`.
- **Creation date** (implemented 2026-12-07): not before its account's (the default envelope gets the
  account's). Nothing allocated to it, no transfer from or to it and no periodic movement's first
  instance using it is dated before. It moves later only up to the earliest of those.
- **Rules:** unique name per account (decided 2026-11-28); one default per account; can't delete the
  default. An envelope never moves to another account, and overflows only into an envelope of its
  own account. The default's `isDefault` only changes through `setDefault`, and the default never
  overflows: no `overflowsTo` and no `maxSavingsCents` (`setDefault` clears both). Its name can
  change. (Implemented 2026-12-07.)
- **Starting balances** (`DEC-22`): an account's and its envelopes' starting balances never change.
  The account is created together with its envelopes (the default and any others, each a name and a
  starting balance; the first is the default), whose starting balances must add up to the account's.
  Any envelope created later starts at 0, even if dated on the account's creation date. To give it
  money, transfer it from another envelope.
- **Delete:** only an envelope nothing links to can be deleted, i.e. one created by mistake. One in
  use is merged instead (`DEC-23`).
- **Merge** (`DEC-23`): envelope A is merged into envelope B of
  the same account, and A disappears. For two envelopes that turned out to be one ("house food" and
  "restaurants", with transfers back and forth between them); merging into the default is how an
  envelope in use goes away. The history stays: every movement and transfer is kept, now under B.
  - B takes A's starting balance, budget and savings cap (added to its own; no cap if either had
    none), its allocations (movement and periodic, merged where one already has a B allocation), its
    transfers (repointed to B), and the overflow targets that pointed at A.
  - Transfers between A and B are deleted: inside one envelope they'd move nothing.
  - Refused if A is the default, if A and B are the same, if they're in different accounts, or if B
    was created after A (A's movements would then predate B).
  - B's period summaries are recomputed.
- **Automatic — overflow redirect:** when income lands and the envelope's running balance exceeds
  `maxSavings + budget`, the surplus is auto-transferred to `overflowsTo` (or the account default).
  Triggered by income create/confirm and upward income edits. No cascade (the target isn't re-checked).
  The transfer is dated the month's first day, or the later envelope's creation date; a target
  created after that month gets nothing.
- **Manual:** CRUD, `setDefault`, set caps/budget/overflow, merge.

### Category

Mandatory "what kind" label on a movement ("Groceries", "Rent"). Flat (no subcategories yet).

- **Fields:** `color`, `emoji`, `isDefault`. App-wide: no link to an envelope (`DEC-37`).
- **Rules:** unique name; one global default; deleting a non-default reassigns its movements to the
  default. Can't delete the default or the last default.
- **Manual only.** No automatic categorization (rules engine deferred).

### Tag

Optional free "context" label ("Japan trip"), orthogonal to category; many per movement.

- **Rules:** `UNIQUE(type, name)`. N:M with movements.
- **Automatic:** unknown tags are auto-created during import.
- **Manual:** CRUD, attach/detach, filter/aggregate by tag.

### Movement

The atomic income/expense record.

- **Fields:** name, bank `concept`, `quantityCents`, `isPositive`, date, category, notes, plus
  `envelopeIdMap` (per-envelope split), `templateId` (periodic origin), `isTentative`, `isAnomalous`,
  `parentId` (compound).
- **Split:** a movement can be split across several envelopes; the allocations must sum to its amount.
  A normal movement is a single-entry split.
- **Anomalous:** a user flag ("bought a car") that excludes it from "without anomalies" statistics —
  never from balances.
- **Automatic:** every create/update/delete keeps the affected period summaries current (see below).
- **Manual:** CRUD (tags included), bulk delete, name autocomplete (the account's most used first), rich filtering (date/amount/text/tags/category/
  envelope/sign), mark anomalous, confirm (if tentative).

### Transfer

A first-class envelope→envelope move within one account.

- **Rules:** same account, distinct envelopes, positive amount. Moves no real cash — affects each
  envelope's running balance (`netTransfers`) but never income/expense/cash-flow.
- **Automatic:** the overflow redirect creates transfers flagged `isAuto`.
- **Manual:** create/delete manual transfers.

### Periodic movement (recurring template)

A blueprint that generates real movements over time. Not itself a movement.

- **Fields:** amount, sign, `dayOfMonth`, category, `envelopeIdMap` (default split), tags, `active`,
  a start anchor, and a generation cursor.
- **Automatic — generation:** on app startup, every active template generates the **tentative**
  instances it's overdue for (each past month, plus the current month once its day has arrived; never
  future). Idempotent via the cursor. `dayOfMonth` is clamped to the month's length. Tags are copied
  onto each instance.
- **Start month** (2026-12-29): this month or an earlier one, chosen on creation and fixed afterwards.
  Starting in the past creates its movements up to today at once, **confirmed**. If the account has a
  tentative movement from an earlier month, which forbids it, the user chooses between creating the
  ones from that month on as tentative and not creating the periodic movement.
- **First instance** (2026-12-07): the start month on its `dayOfMonth` can't be before its account's
  or envelopes' creation dates (so generating it is never refused). A template starting this month on an
  account created today needs a `dayOfMonth` from today on, or an earlier creation date.
- **Manual:** CRUD; pause/reactivate (reactivating moves the cursor up to last month: the dormant gap is
  not back-filled, but this month's instance is generated, right away if it's due); "instantiate this month early" and "add an extra instance" (both born **confirmed**);
  "skip this month" (advances the cursor without creating anything, so this month's instance never
  appears and generation resumes next month; only before it's generated; skipping an already
  generated tentative instance is deleting it).
  Can't delete a template that still has generated instances.

### Tentative / confirmed

Generated instances are born **tentative** (provisional, unreviewed); manual movements are confirmed.

- **Rule (reconcile-first):** a _confirmed_ movement can't be created in a month while the account's
  **previous** month still holds any tentative — you must review last month first.
- **Manual — confirm:** clears the flag; overflow redirect (deferred while tentative) fires on confirm.
  Saving an edit can confirm it too, in one go (it calls the same confirm).
- Tentative amounts still count in balances; a period is flagged `tentative` for display only.

### Compound movement

A lightweight grouping of existing movements (they keep their `parentId`). **Never moves money** —
it only re-attributes the group's _statistics_, into one owner month or out of every month.

- **Two shapes** (`DEC-7`, `DEC-8`): _grouping_ (a trip — children stay individually canonical) and
  _cancelable_ (a dinner repaid by Bizums — the group's **net** is treated as one movement; requires
  one shared envelope).
- **Owner month** (`DEC-9`): where the group's stats collapse to. Defaults to the earliest member's
  month; user-overridable to any month (not necessarily a member's: it breaks nothing), to _yearly_ (it
  counts in no month's statistics, as it belongs to the year) or to none (no re-attribution: each member
  counts in its own month).
- **Anomaly inheritance:** an anomalous compound forces all children anomalous; a child can't opt out
  while the parent is anomalous.
- **Rules:** ≥2 members, all same account; members can't be split/periodic/tentative/already-grouped.
- **Automatic:** dropping below 2 members auto-dissolves the compound (survivor un-parented). Any
  membership/attribute change refreshes the affected periods' compound-adjusted statistics.
- **Manual:** create (from existing and/or on-the-spot movements, with their tags), add/remove members,
  edit (its attributes, or those and its members at once), delete (with or without deleting members).

### Period summary (the aggregation engine)

A stored monthly snapshot per `(account, envelope, year, month)`: totals, averages, count, cash flow,
`endingBalance`, the transfers (count, in, out, net and averages, all 0 for an account), budget/savings
snapshots, notes, plus three alternate stat views
(without-anomalies, compound-adjusted, compound-adjusted-without-anomalies).

- **Ending-balance chain:** `ending(P) = ending(P−1) + cashFlow(P) + netTransfers(P)`, anchored on the
  first period's starting balance.
- **Automatic:** created on first activity in a period, updated on movement/transfer changes, deleted
  when a period's last movement and transfer are gone. Past-period edits mark later periods dirty; the
  chain recomputes lazily on read. Budget/savings caps are **snapshotted** per month (past months stay
  frozen; editing an envelope re-stamps the current month).
- **Manual:** edit the `notes` field (the only user-editable field).

### Filter summary

On-the-fly `BasicSummary` for an **arbitrary** movement filter over a month-range — computed, never
stored (`DEC-6`) (used when the selection isn't a clean whole-envelope-month). Carries no
balance/budget fields.

### Import / Export / Backup

- **Import (CSV, own format):** create-only, all-or-nothing, with a read-only **preview** first.
  Unmatched category → _Uncategorized_, unmatched envelope → _Unassigned_ (both flagged); unknown tags
  auto-created; rows with bad amount/date/name or split-sum mismatch are excluded and reported.
  Refused if the target account has tentatives. _(Bank-CSV column mapping and dedup are not built.)_
- **Export (CSV):** reuses the current movement filter; UTF-8 BOM; refused if any selected movement is
  tentative.
- **Backup / restore:** whole-database, all-or-nothing; restore validates the file first and rejects a
  non-Financely DB.

### Settings

`useDefaultDate` / `defaultDate`, color palette, category-icon list. Stored via electron-store (not SQLite).

---

## What happens automatically (triggers → effect)

| Trigger                          | Automatic effect                                                            |
| -------------------------------- | --------------------------------------------------------------------------- |
| Create account                   | Its envelopes created with it (the first is the default; none given: one)   |
| Movement create/update/delete    | Affected period summary created/updated/deleted; later periods marked dirty |
| Read a dirty period              | Ending-balance chain recomputed lazily                                      |
| Income create / confirm / raised | Over-cap surplus auto-transferred to overflow target                        |
| App startup                      | Overdue periodic instances generated (tentative)                            |
| Periodic created, past start     | Its instances up to today generated (confirmed, or some tentative)          |
| Confirm a tentative              | Flag cleared; deferred overflow applied                                     |
| Envelope budget/cap edited       | Current-month summary snapshot re-stamped                                   |
| Compound drops below 2 members   | Auto-dissolves                                                              |
| Anomalous compound               | All children forced anomalous                                               |
| Import unknown tag               | Tag auto-created                                                            |

Everything else — categorizing, assigning envelopes, confirming, creating compounds/transfers/
templates, marking anomalies, importing/exporting — is **manual**.

---

## Known issues

Tracked in [known-issues.md](../../tracking/known-issues.md) (Backend).

---

## Deferred (decided-but-not-built)

- **Rules engine** — auto-categorization/assignment, tentative inbox from rules, preview, priority,
  rule-from-movement. (The tentative/confirm plumbing already exists.)
- **Bank-CSV import** — column mapping, duplicate detection, reconciliation, per-bank profiles, drag-drop.
- **Visualizations** — treemap, Sankey, balance line, heatmap, stacked bars, waterfall (Plotly). What's next is in [next-steps.md](../../tracking/next-steps.md).
- **Statistics/forecast** — auto-anomaly detection (>2σ), end-of-month forecast, savings goals, budget alerts.
- **Envelope extras** — notional vs. real balance, exclude-envelope-from-total, month-close snapshots/rollover.
- **Data/model** — audit log / soft delete, subcategories (`parent_id`), possible category↔tag unification.
- **Bulk "edit this month's movements by day only".**

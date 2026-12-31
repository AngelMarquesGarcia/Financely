# Financely — IPC API Contract

This document is the exhaustive, frontend-facing contract for every method the Electron main
process exposes to the Angular renderer. It exists so the frontend work that's about to start can
be planned against a precise picture of what the backend actually offers today — every method,
its parameters, its return value, when to call it, and every error it can throw.

For the _why_ behind these entities and rules, read [functional-overview.md](functional-overview.md)
first. For internal algorithms (dirty-state machine, compound re-attribution, periodic generation),
read [technical-reference.md](technical-reference.md). This document only covers the **wire
contract** — what crosses the IPC boundary.

## How to read this document

- Each method is documented as it is called from the renderer: `window.<surface>.<method>(...)`.
  Every call returns a `Promise` (it's `ipcRenderer.invoke` underneath), even where the table below
  just shows the resolved type for brevity.
- **Source of truth locations:** channel names in
  [`electron/ipc/channels.ts`](../../../electron/ipc/channels.ts), renderer-facing signatures in
  [`electron/preload.ts`](../../../electron/preload.ts), the documented interfaces in
  [`shared/interfaces.ts`](../../../shared/interfaces.ts), wire DTOs in
  [`shared/types.ts`](../../../shared/types.ts), error codes in
  [`shared/error-codes.ts`](../../../shared/error-codes.ts).
- **Money:** every `*Cents` field is an integer number of cents. Never floats.
- **Dates:** `Date` objects cross the IPC boundary as real JS `Date` instances (structured clone
  supports `Date` and `Map` natively — the preload layer passes them through untouched). Always
  send actual `Date`/`Map` objects, not ISO strings or plain objects, or validation will reject them
  (`*_DATE_INVALID`, `*_ENVELOPE_REQUIRED`, etc., since a plain object fails `instanceof Map` checks).
- **Month indexing:** `month` fields are **0-indexed** (`Date.getMonth()` convention, 0 = January).
  Add 1 when displaying.
- **`envelopeIdMap` / split allocations:** a real `Map<number, number>` of `envelopeId → amountCents`.
  A non-split movement still uses a one-entry map. Entries must be positive integers and sum exactly
  to the movement's `quantityCents`.

## Error handling contract

Full flow in [`error-handling.md`](../shared/error-handling.md). Every handler is registered with `handle()`
([`electron/ipc/ipc-utils.ts`](../../../electron/ipc/ipc-utils.ts)):

- Every method below resolves to an envelope, `IpcResult<T>`
  ([`shared/ipc-result.ts`](../../../shared/ipc-result.ts)): `{ ok: true, data }` with the return value
  described, or `{ ok: false, code, severity, details?, reason? }`. It never rejects. Each method's
  **Returns** is the `data`. `ElectronService` unwraps it: the data, or an `AppError` with that code,
  severity, details and reason (`error-handling.md`, _Error details_).
- **Each call runs in one database transaction**: a call that fails leaves nothing written.
  Exceptions: `database.backup`, `database.restore` and `dev.fail`.
- **Ids:** every id passed as an argument (not inside an entity) must be a positive integer, or the
  call fails with `ID_INVALID` (details: the entity, `id`, the value), before anything else runs.
- Services throw `new AppError(AppErrorCode.X)`; `code` is one of the `AppErrorCode` values below
  ([`shared/error-codes.ts`](../../../shared/error-codes.ts)), `severity` its default from
  `ERROR_SEVERITY` unless the throw set one.
- A raw `better-sqlite3` constraint failure the service didn't pre-check is mapped to a code: a
  duplicate becomes `DUPLICATE`, a missing required field `FIELD_REQUIRED`, a foreign key pointing at
  a row that doesn't exist `REFERENCE_INVALID`, a database rule its own code (`FIELD_FINAL`…), and
  anything it can't map `CONSTRAINT_VIOLATION`; anything else unexpected becomes `UNKNOWN`. Every failure is logged in the main process
  (`logging.md`).
- **Not found:** a get-by-id call (`movement:getById`, `account:getById`…) fails with that entity's
  `*_NOT_FOUND` when the id doesn't exist: the renderer only knows ids the backend gave it, so a
  missing one means its data is stale (`logging.md`, _Not found_). A backend check on its own data
  that fails is `INTEGRITY_CHECK_FAILED`, which any call can return.
- A new code needs a severity in `ERROR_SEVERITY` and a text in the frontend's `ErrorTextService`;
  both are Records over every code, so a missing one doesn't compile.
- Below, each method's **Errors** list is only the codes explicitly thrown by that call path; a
  malformed/nonexistent foreign key that isn't explicitly validated will surface as
  `REFERENCE_INVALID` instead (noted inline where relevant).

## Table of contents

1. [Movements](#movements-windowmovements)
2. [Periodic movements](#periodic-movements-windowperiodicmovements)
3. [Transfers](#transfers-windowtransfers)
4. [Compound movements](#compound-movements-windowcompoundmovements)
5. [Categories](#categories-windowcategories)
6. [Accounts](#accounts-windowaccounts)
7. [Envelopes](#envelopes-windowenvelopes)
8. [Tags](#tags-windowtags)
9. [Settings](#settings-windowsettings)
10. [Period summaries](#period-summaries-windowperiodsummaries)
11. [Import / Export](#import--export-windowimportexport)
12. [Database](#database-windowdatabase)

---

## Movements (`window.movements`)

The atomic income/expense record. See [`MovementT`](../../../shared/types.ts).

### `create(accountId, name, concept, quantityCents, isPositive, date, categoryId, envelopeIdMap, additionalNotes, isAnomalous, tagIds?)`

`movement:create`

- **What it does:** Creates a movement (manual, confirmed, non-periodic, non-compound) on the given
  account (the frontend fills it from the selected account; required since 2026-12-07, before every
  manual movement went to the default account). Validates the fields and the split, creates or
  dirties every affected envelope-period, and — for confirmed income — fires the overflow-redirect
  check on each affected period. `tagIds` are its tags, saved in the same transaction; none if left out.
- **Returns:** `Promise<number | bigint>` — the new movement's id.
- **Use when:** Any manual movement entry (income or expense) from a form.
- **Errors** (details in `error-handling.md`, _Error details_):
  - `FIELD_REQUIRED` (Movement.accountId, name, date, categoryId, envelopeIdMap) — missing; a blank
    name or an empty `envelopeIdMap`.
  - `REFERENCE_INVALID` (Movement.accountId, categoryId, envelopeIdMap, tags) — no such account, category,
    envelope or tag.
  - `REFERENCE_CROSS_ACCOUNT` (Movement.accountId, Envelope.accountId) — an envelope from another
    account.
  - `FIELD_INVALID` (Movement.quantityCents, envelopeIdMap) — not a whole number of cents, at least
    1; (Movement.date) not a valid `Date`; (Movement.isPositive, isAnomalous) not a boolean;
    (Movement.tags) not a list of ids.
  - `SPLIT_SUM_MISMATCH` (Movement) — the allocations don't add up to `quantityCents`.
  - `DATE_BEFORE_START` (Movement.date, then Account.creationDate or Envelope.creationDate) — the
    date is before the account's creation date or one of its envelopes'.
  - `MOVEMENT_TENTATIVE_NOT_LAST` (Movement.date, and the tentative's id) — an earlier month of the
    account still has an unreviewed tentative movement (any earlier month, not just the previous
    one; this call is always "confirmed": tentatives come from periodic generation and import).
- **Notes:** Creating a split/anomalous _tentative_ movement, or one linked to a template, isn't
  possible through this call — those paths (periodic instantiation, import, compound children) go
  through `MovementService.create`'s extra internal parameters, which aren't exposed over this channel.

### `getAll(filter?)`

`movement:getAll`

- **What it does:** Lists movements, optionally filtered.
- **Parameters:** `filter?: MovementFilter` — `accountId`, `date: {from?, to?}` (ISO strings),
  `amount: {from?, to?}` (cents), `text: {query, condition: 'contains'|'startsWith'|'endsWith'|'exact', field: 'name'|'concept'|'notes'|'all'}`,
  `tags: {ids, matchAll}`, `categoryIds`, `envelopeIds`, `templateIds` (periodic movements), `parentIds`
  (groups), `isPositive`. Omit for all movements; what a field leaves out doesn't filter.
  - **Lists of ids** match movements with any of them; an empty list matches none, so leave it out for "all".
  - **Text** is compared without case or accents, in the four conditions ("cafe" finds "CAFÉ", and "n" finds "ñ").

  **Do not set** `includeAnomalies` — it's stamped by the backend on computed summaries, not a query
  filter; it's part of the shared type only as a cache-key label.

- **Returns:** `Promise<MovementT[]>`.
- **Use when:** Any movement list/table view, with or without the filter panel active.
- **Errors:** none thrown directly (an invalid filter shape is simply ignored/produces no matches at
  the SQL layer).

### `getById(id)`

`movement:getById`

- **Returns:** `Promise<MovementT>`.
- **Errors:** `NOT_FOUND` (Movement).
- **Use when:** Loading a single movement for a detail view or edit form.

### `update(movement, tagIds?)`

`movement:update`

- **What it does:** Full-object update. Re-validates name/amount/date/split. If the movement is a
  compound child, re-checks it still satisfies membership invariants (can't opt out of an anomalous
  parent, can't become split, can't change envelope under a cancelable compound). Recomputes every
  period the movement's old _and_ new split touch; re-chains later balances only if amount, sign,
  month, or split actually changed (a metadata-only edit — category, notes, anomalous flag — refreshes
  the period's mirror without re-chaining). Re-checks overflow redirect if the movement ends up
  confirmed positive income. Refreshes the parent compound's owner-month stats if parented.
- **Tags:** `tagIds` replaces the movement's tags; an empty list removes them, and without it they stay as
  they are.
- **Confirming:** `isTentative: false` on a tentative movement also confirms it, by calling `confirm`
  once the rest is written. All in one transaction: if anything is refused, nothing is saved.
- **⚠️ Known discrepancy:** the handler ([`electron/ipc/movements.handler.ts`](../../../electron/ipc/movements.handler.ts))
  calls `movementService.update(...)` as a statement, **discarding the returned boolean** — the IPC
  call always resolves to `undefined`, not the `boolean` the `Movements` interface declares. Do not
  branch on this call's resolved value; refetch (`getById`/`getAll`) to confirm the write.
- **Errors:**
  - `NOT_FOUND` (Movement) — no movement with that id.
  - The field errors of `create` (now including the category, the envelopes' account and the tags).
  - `FIELD_FINAL` (Movement.accountId, templateId) — changed.
  - `MOVEMENT_NOT_TENTATIVE` (Movement.id) — set `isTentative` back to true on a confirmed movement.
  - `MOVEMENT_TENTATIVE_NOT_LAST` — the movement is confirmed, or this confirms it, and its date falls
    after a month with a tentative.
  - `COMPOUND_ANOMALY_CHILD_CONFLICT` — tried to un-flag `isAnomalous` while the parent compound is anomalous.
  - `COMPOUND_CHILD_SPLIT` — tried to turn a compound child into a multi-envelope split.
  - `COMPOUND_CANCELABLE_MULTI_ENVELOPE` — tried to change a cancelable-compound child's envelope.
- **Known issue (see [known-issues.md](../../tracking/known-issues.md)):** if the movement's _stored_ period has no summary row
  (seed/legacy data), the dirty-mark call throws — this path isn't guarded like `deleteMany` is.

### `delete(id)`

`movement:delete`

- **What it does:** Deletes the movement. Marks its (still-existing) periods dirty. If it was a
  compound child, dissolves the compound if membership drops below 2, and refreshes owner-month stats.
- **Returns:** `Promise<boolean>`.
- **Errors:** `NOT_FOUND` (Movement).

### `deleteMany(ids)`

`movement:deleteMany`

- **What it does:** Atomic bulk delete (single transaction). Guards missing summaries (unlike the
  single-`delete` path). Handles compound dissolution/owner-refresh for every affected parent.
- **Returns:** `Promise<number>` — rows actually removed.
- **Use when:** Multi-select delete from a movements list.
- **Errors:** `ID_INVALID` (Movement.id) — `ids` isn't an array of positive integers.

### `confirm(id)`

`movement:confirm`

- **What it does:** Clears `isTentative` on a generated periodic instance the user has reviewed.
  Re-checks the reconcile-first guard (previous month must not still hold a tentative). Refreshes
  only the period's `tentative` display flag (no aggregate recompute). If the movement is income,
  fires the previously-deferred overflow redirect now that it's confirmed.
- **Returns:** `Promise<boolean>`.
- **Use when:** User approves a row in the "review tentative movements" inbox/list.
- **Errors:**
  - `NOT_FOUND` (Movement).
  - `MOVEMENT_NOT_TENTATIVE` (Movement.id) — already confirmed.
  - `MOVEMENT_TENTATIVE_NOT_LAST` — an earlier month still has a tentative.

### `suggestNames(text, accountId, limit?)`

`movement:suggestNames`

- **Returns:** `Promise<string[]>` — the names of the account's movements that contain `text`, ignoring
  case and accents, each once: the most used first, then the most recent. At most `limit` (20 if omitted);
  none for a blank text. How much a name is used is counted from the movements on each call.
- **Errors:** `ID_INVALID` (Account.id) — `accountId` isn't a positive integer.
- **Use when:** Autocomplete on the movement name field.

### `getFilterSummary(filter)`

`movement:getFilterSummary`

- **What it does:** Computes an on-the-fly `BasicSummary` (cash flow, totals, averages, count) for an
  **arbitrary** filter over a month-granular interval derived from `filter.date` (defaults to the
  current month). Never stored — recomputed every call. Unlike `PeriodSummaryT` it carries no
  balance/budget/transfer fields, since a filter slice (e.g. "movements tagged Japan trip") isn't
  necessarily a whole envelope-month.
- **Parameters:** `filter: MovementFilter` (same shape as `getAll`'s filter). With `envelopeIds`, a split
  movement counts only what went to those envelopes, added up, as one movement; otherwise its whole amount.
- **Returns:** `Promise<FilterSummaryT>` — `{ filters, aggregate: FilterSummaryEntry, children: FilterSummaryEntry[] }`,
  where `aggregate` covers the whole interval and `children` is one entry per month, chronological.
  Each `FilterSummaryEntry` is `{ summary, summaryWithoutAnomalies: BasicSummary | null, tentative: boolean }`.
- **Use when:** Any ad-hoc slice that isn't a clean whole-envelope-month — tag views, category
  breakdowns, cross-account filters, the movements-list filter panel's summary strip.

---

## Periodic movements (`window.periodicMovements`)

Recurring-movement templates. See [`PeriodicMovementT`](../../../shared/types.ts).

### `create(template, tagIds, start?)`

`periodic:create`

- **What it does:** Creates a template. Validates name/amount/day-of-month/references (the
  envelopes in its account), rejects a duplicate name, and checks its first instance (the start month,
  on `dayOfMonth`, clamped) isn't before its account's or envelopes' creation dates. `id`, `active` (forced `true`),
  `startMonth` (from `start`) and the generation cursor `lastCreatedMonth` are backend-managed — omit
  them from `template`.
- **Parameters:** `template: Omit<PeriodicMovementT, 'id'|'active'|'lastCreatedMonth'|'startMonth'>`, `tagIds: number[]`,
  `start?: PeriodicStartT` — `{ month, asTentative? }`. Without it, it starts this month.
  - **Starting this month,** nothing else is created: its first instance comes from `runDue`, tentative.
  - **Starting in a past month,** its instances up to today are created with it, one per month, this
    month's too if its day has come. They're **confirmed**; with `asTentative`, the ones from the month of the
    account's first tentative movement on are tentative (none, if it has none). All or nothing.
- **Returns:** `Promise<number | bigint>` — new template id.
- **Errors:**
  - `FIELD_REQUIRED` (PeriodicMovement.name) — blank name; (PeriodicMovement.envelopeIdMap) — split
    empty.
  - `DUPLICATE` (PeriodicMovement.name) — another template already has this name.
  - `FIELD_INVALID` (PeriodicMovement.quantityCents, isPositive, dayOfMonth, envelopeIdMap) — not a
    positive whole number of cents, not a boolean, outside `[1, 31]`, a share that isn't one.
  - `REFERENCE_INVALID` (PeriodicMovement.accountId, categoryId, envelopeIdMap) — names nothing.
  - `REFERENCE_CROSS_ACCOUNT` (PeriodicMovement.envelopeIdMap) — an envelope of another account.
  - `SPLIT_SUM_MISMATCH` (PeriodicMovement) — the shares don't add up to `quantityCents` (also
    re-checked on the written rows).
  - `FIELD_REQUIRED` / `FIELD_INVALID` (PeriodicMovement.startMonth) — `start` without a month, or not a
    valid one, or one after this month.
  - `MOVEMENT_TENTATIVE_NOT_LAST` (Movement.date, the last one it would create; Movement.id, the
    tentative one) — a past start, without `asTentative`, in an account with a tentative movement in a
    month before the last one it would create. Nothing is created: ask the user whether to create the
    ones from that month on as tentative (call again with `asTentative`) or not to create the periodic movement.
  - `DATE_BEFORE_START` (PeriodicMovement.startMonth, the first instance's date; then
    Account.creationDate or Envelope.creationDate) — the first instance would be dated before the
    account or one of its envelopes was created (generating it would be refused). Start it in a later
    month, on a later day, or move the creation date earlier.

### `getAll()`

`periodic:getAll` — `Promise<PeriodicMovementT[]>`.

### `getById(id)`

`periodic:getById` — `Promise<PeriodicMovementT>`. **Errors:** `NOT_FOUND` (PeriodicMovement).

### `getTagsForPeriodicMovement(id)`

`periodic:getTags` — `Promise<TagT[]>` — the template's default tag set (copied onto every generated instance).

### `update(template, tagIds)`

`periodic:update`

- **What it does:** Same validation as `create`, plus existence and duplicate-name-on-rename checks,
  and the fields `create` manages (`active`; `startMonth` and the cursor `lastCreatedMonth`, each a
  `YearMonth`: year ≥ 1970, month 0–11, the start not after this month; the cursor may be `null`). Moving
  the start creates nothing; the form only shows it. `accountId` is FINAL. Replaces the template's tag set with
  `tagIds`.
- **Returns:** `Promise<boolean>`.
- **Errors:** Same as `create`, plus `NOT_FOUND` (PeriodicMovement) if `template.id` doesn't exist,
  `FIELD_FINAL` (PeriodicMovement.accountId), `FIELD_REQUIRED` / `FIELD_INVALID` on the managed
  fields; `DATE_BEFORE_START` checks the first instance of the new `startMonth` and `dayOfMonth`.

### `delete(id)`

`periodic:delete`

- **What it does:** Hard-deletes the template. Refuses if it has ever generated any instance — use
  `setActive(id, false)` to pause instead; history-preserving.
- **Returns:** `Promise<boolean>`.
- **Errors:** `NOT_FOUND` (PeriodicMovement), `PERIODIC_DELETE_HAS_INSTANCES` (with the count; the
  database refuses it too: `movements.template_id` is `NO ACTION`).

### `setActive(id, active)`

`periodic:setActive`

- **What it does:** Pauses/reactivates generation. Reactivating (`active: true`) **moves the
  cursor up to last month** (never back), so the dormant gap is never back-filled but this month's
  instance is still generated: right away if it's due, by a later `runDue()` otherwise.
- **Returns:** `Promise<boolean>`.
- **Errors:** `NOT_FOUND` (PeriodicMovement), `FIELD_INVALID` (PeriodicMovement.active).

### `runDue()`

`periodic:runDue`

- **What it does:** Frontend-triggered catch-up: generates every overdue **tentative** instance
  across all active templates (past months in full; the current month only once `dayOfMonth` has
  arrived; future months never). Idempotent via each template's cursor. Normally invoked once on app
  startup, but is callable any time (e.g. a manual "refresh" action).
- **Returns:** `Promise<number>` — total instances created across all templates.
- **Errors:** none (a template with a bad reference would already have failed validation at create/update time).

### `instantiateCurrentMonthEarly(id, date?, amountCents?, envelopeIdMap?)`

`periodic:instantiateCurrent`

- **What it does:** Creates this month's instance early, born **confirmed** (not tentative). If the
  cursor already covers the current month (i.e. it was already auto-generated), refuses — there's
  nothing left to create early.
- **Parameters:** `date` defaults to now; `amountCents` overrides the template default for this
  instance only; `envelopeIdMap` overrides the default split (**required** if you're also overriding
  `amountCents` on a multi-envelope template — see errors).
- **Returns:** `Promise<number | bigint>` — new movement id.
- **Errors:**
  - `NOT_FOUND` (PeriodicMovement).
  - `FIELD_INVALID` (Movement.date) — `date` not a valid `Date`.
  - `PERIODIC_DATE_FUTURE` — `date` is in a month after the current one (any day of this month is
    fine).
  - `PERIODIC_ALREADY_INSTANTIATED` — this month's instance already exists.
  - `SPLIT_SUM_MISMATCH` (Movement) — `amountCents` given without `envelopeIdMap` on a template whose
    default split has more than one envelope (the backend can't auto-derive new per-envelope shares).
  - Plus any error `movement:create`'s underlying validation can raise (split/date/etc., via the
    resolved instance).

### `skipCurrentMonth(id)`

`periodic:skipCurrent`

- **What it does:** Marks this month's instance as not happening: advances the generation cursor to
  the current month **without creating a movement**, so `runDue` won't generate it and generation
  resumes next month. Same no-backlog assumption as `instantiateCurrentMonthEarly`.
- **Returns:** `Promise<void>`.
- **Use when:** User clicks "Skip" on an upcoming (not yet generated) periodic in the dashboard's
  tentative & upcoming list. (Skipping an already-generated _tentative_ instance is `movement:delete`.)
- **Errors:** `NOT_FOUND` (PeriodicMovement), `PERIODIC_ALREADY_INSTANTIATED` (this month's instance already exists).

### `createAdditionalInstance(id, date, amountCents?, envelopeIdMap?)`

`periodic:createAdditional`

- **What it does:** Creates an _extra_ confirmed instance for an arbitrary past/current date —
  does **not** advance the generation cursor, so it's safe to call repeatedly (e.g. "I paid the gym
  twice this month").
- **Returns:** `Promise<number | bigint>` — new movement id.
- **Errors:** `NOT_FOUND` (PeriodicMovement), `FIELD_INVALID` (Movement.date), `PERIODIC_DATE_FUTURE` (a later month),
  `SPLIT_SUM_MISMATCH` (same multi-envelope caveat as above).

---

## Transfers (`window.transfers`)

Envelope→envelope internal moves. Never touch income/expense/cash-flow. See [`TransferT`](../../../shared/types.ts).

### `create(fromEnvelopeId, toEnvelopeId, quantityCents, date, notes?)`

`transfer:create`

- **What it does:** Creates a **manual** transfer (`isAuto` is always `false` on this channel — auto
  transfers only come from the overflow redirect, never from user action). Touches both envelopes'
  periods (one loses, one gains).
- **Returns:** `Promise<number | bigint>` — new transfer id.
- **Use when:** User manually moves money between envelopes of the same account (e.g. "move €50 from
  Food to Savings").
- **Errors:**
  - `FIELD_REQUIRED` (Transfer.fromEnvelopeId, toEnvelopeId, date) — missing.
  - `REFERENCE_INVALID` (Transfer.fromEnvelopeId or toEnvelopeId) — no such envelope.
  - `TRANSFER_SAME_ENVELOPE` (Transfer.fromEnvelopeId) — source and destination are the same
    envelope.
  - `REFERENCE_CROSS_ACCOUNT` (Transfer.accountId, Envelope.accountId) — the destination is in
    another account than the source (the transfer's account is the source's).
  - `FIELD_INVALID` (Transfer.quantityCents) — not a whole number of cents, at least 1.
  - `FIELD_INVALID` (Transfer.date) — not a valid `Date`.
  - `DATE_BEFORE_START` (Transfer.date, Envelope.creationDate) — before either envelope's creation
    date.
- **Note:** a transfer is never edited (every field FINAL; the database refuses any update with
  `FIELD_FINAL`). To change one, delete it and create another.

### `getAll()`

`transfer:getAll` — `Promise<TransferT[]>` — every transfer (manual and auto).

### `getForEnvelope(envelopeId)`

`transfer:getForEnvelope` — `Promise<TransferT[]>` — transfers where this envelope is source or destination.

### `delete(id)`

`transfer:delete`

- **What it does:** Deletes the transfer, refreshes the transfers' figures of both periods.
- **Returns:** `Promise<boolean>`.
- **Errors:** `NOT_FOUND` (Transfer).
- **Note:** deleting a transfer created by the auto-overflow redirect does **not** reverse the
  original surplus movement — it's a one-way effect (see [known-issues.md](../../tracking/known-issues.md)).

---

## Compound movements (`window.compoundMovements`)

Lightweight statistical grouping of existing movements — never moves money. Two shapes: _grouping_
(children stay individually canonical) and _cancelable_ (the group's net counts as one movement).
See [`CompoundMovementT`](../../../shared/types.ts) and the design-decision record
[`CompoundMovement-spec.md`](CompoundMovement-spec.md).

### `create(fields, existingChildIds, newChildren)`

`compound:create`

- **What it does:** Creates a compound from ≥2 children — any mix of existing movement ids and
  brand-new on-the-spot movements. All children are forced onto one account (the first existing
  child's account, or the first new child's envelope's account if every child is new). A cancelable compound
  additionally requires every child to share one envelope. Atomic (single transaction).
- **Parameters:**
  - `fields: NewCompoundFields` — `{ name, isCancelable, isAnomalous, notes, ownerMonth? }`, where
    `ownerMonth` is an `OwnerMonth`: a `YearMonth` (`{ year, month }`, month 0-indexed), `'yearly'` or
    `null`. Omit it (`undefined`) to default to the earliest child's month; pass `'yearly'` for one that
    counts in no month; `null` for "no re-attribution" (each child in its own month); or
    a `YearMonth` to pin an explicit owner month (any month, not necessarily a child's: year ≥ 1970,
    month 0–11).
  - `existingChildIds: number[]` — ids of pre-existing movements to fold in.
  - `newChildren: NewCompoundChild[]` — movements to create fresh as members (single-envelope only,
    non-tentative; see [`NewCompoundChild`](../../../shared/types.ts)). Its `tagIds` are its tags,
    none if left out.
- **Returns:** `Promise<number | bigint>` — new compound id.
- **Errors:**
  - `FIELD_REQUIRED` (CompoundMovement.name), `FIELD_INVALID` (CompoundMovement.isCancelable,
    isAnomalous, ownerMonth).
  - `COMPOUND_TOO_FEW_CHILDREN` — fewer than 2 children total (re-checked on the written rows).
  - `NOT_FOUND` (Movement) — an `existingChildIds` entry doesn't exist.
  - `REFERENCE_CROSS_ACCOUNT` (Movement.parentId) — an existing child isn't on the resolved account
    (a new child's envelope on another account: the same code, from the movement create).
  - `REFERENCE_INVALID` (Movement.envelopeIdMap) — every child is new and the first one's envelope
    doesn't exist.
  - `COMPOUND_CHILD_SPLIT` — an existing (or new) child has more than one envelope;
    `FIELD_REQUIRED` (Movement.envelopeIdMap) for a new one with none.
  - `COMPOUND_CHILD_PERIODIC` — an existing child was generated from a periodic template.
  - `COMPOUND_CHILD_TENTATIVE` — an existing child is still tentative (confirm it first).
  - `COMPOUND_CHILD_ALREADY_PARENTED` — an existing child already belongs to another compound.
  - `COMPOUND_CANCELABLE_MULTI_ENVELOPE` — `isCancelable: true` but children don't share one envelope.
  - `FIELD_INVALID` (Movement.date) — a `newChildren` entry has an invalid date.
  - Plus any `movement:create`-style validation error for each `newChildren` entry (name/amount/split/etc.).

### `getAll()`

`compound:getAll` — `Promise<CompoundMovementT[]>`.

### `getById(id)`

`compound:getById` — `Promise<CompoundMovementT>`. **Errors:** `NOT_FOUND` (CompoundMovement).

### `getChildren(id)`

`compound:getChildren` — `Promise<MovementT[]>` — every member movement.

### `addMember(compoundId, movementId)`

`compound:addMember`

- **What it does:** Links an already-existing, unattached movement into the compound. Forces it
  anomalous if the compound is anomalous. Refreshes the compound's owner-month stats.
- **Returns:** `Promise<void>`.
- **Errors:** `NOT_FOUND` (CompoundMovement, Movement), plus the same eligibility errors as `create`
  (`REFERENCE_CROSS_ACCOUNT`, `COMPOUND_CHILD_SPLIT`, `COMPOUND_CHILD_PERIODIC`,
  `COMPOUND_CHILD_TENTATIVE`, `COMPOUND_CHILD_ALREADY_PARENTED`, and — if cancelable —
  `COMPOUND_CANCELABLE_MULTI_ENVELOPE` when the movement's envelope doesn't match the existing members'.

### `createMember(compoundId, child)`

`compound:createMember`

- **What it does:** Creates a brand-new movement directly as a compound member.
- **Returns:** `Promise<number | bigint>` — new movement id.
- **Errors:** `NOT_FOUND` (CompoundMovement), `COMPOUND_CHILD_SPLIT`, `FIELD_INVALID` (Movement.date),
  `COMPOUND_CANCELABLE_MULTI_ENVELOPE` (cancelable envelope mismatch), plus standard movement validation.

### `removeMember(compoundId, movementId)`

`compound:removeMember`

- **What it does:** Un-parents one member. If membership then drops below 2, the whole compound
  **auto-dissolves** (the lone survivor, if any, is also un-parented and keeps its own `isAnomalous`
  value). If the removed member was the owner-month anchor, re-anchors to the new earliest month.
- **Returns:** `Promise<void>`.
- **Errors:** `NOT_FOUND` (CompoundMovement, Movement), `COMPOUND_CHILD_NOT_MEMBER` (movement isn't
  actually a member of this compound).

### `addMembers(compoundId, movementIds)`, `createMembers(compoundId, children)`, `removeMembers(compoundId, movementIds)`

`compound:addMembers`, `compound:createMembers`, `compound:removeMembers`

- **What they do:** the three above for several movements at once: all of them, or none if one is
  refused. In a cancelable compound the new ones are checked against each other too. `removeMembers`
  dissolves it if fewer than two are left.
- **Returns:** `Promise<void>`; `createMembers`, the new ids in the same order.
- **Errors:** those of the method for one, and `ID_INVALID` if the ids aren't a list of ids.

### `update(compound)`

`compound:update`

- **What it does:** Updates `name`/`notes`/`isCancelable`/`isAnomalous`/owner month, and only those: its
  members have their own methods. `accountId` is
  FINAL (`FIELD_FINAL` if it differs from the stored one). Newly-anomalous forces all children
  anomalous (before the compound is written). Refreshes both the (possibly changed) owner-month periods and children's periods.
- **Returns:** `Promise<boolean>`.
- **Errors:** `NOT_FOUND` (CompoundMovement), `FIELD_FINAL` (CompoundMovement.accountId), the
  field errors of `create` (`FIELD_REQUIRED`, `FIELD_INVALID`),
  `COMPOUND_CANCELABLE_MULTI_ENVELOPE` (turning `isCancelable` on when children don't share an
  envelope).

### `saveEdit(compound, members)`

`compound:saveEdit`

- **What it does:** Saves a whole edit at once, all or nothing: `update` with `compound`, and the members
  that leave, join or are created. What has to be right is the result: every member can be replaced
  without dissolving it, and it can become cancelable while the one in another envelope leaves. The ones
  that leave aren't marked anomalous with it.
- **Parameters:** `members: CompoundMembersEdit` — `{ addIds, newChildren, removeIds }`, each a list, empty
  for none.
- **The owner month** is the one given: it isn't moved, even if no member is in it (`removeMember` does).
- **Returns:** `Promise<void>`.
- **Errors:** those of `update`, `addMember`, `createMember` and `removeMember`, and
  `COMPOUND_TOO_FEW_CHILDREN` if fewer than two would be left (it isn't dissolved).

### `delete(id, deleteChildren)`

`compound:delete`

- **What it does:** Deletes the compound row. `deleteChildren: true` also deletes every member
  movement (through the normal movement-delete path); `false` leaves them as ordinary, un-parented
  movements (each keeping its own `isAnomalous` flag). Refreshes the former owner-month stats either way.
- **Returns:** `Promise<boolean>`.
- **Errors:** `NOT_FOUND` (CompoundMovement).

---

## Categories (`window.categories`)

Mandatory "what kind" label. Flat (no subcategories). See [`CategoryT`](../../../shared/types.ts).

### `create(name, color?, emoji?)`

`category:create` — `Promise<number | bigint>`. Categories are app-wide, not tied to an envelope
(the `envelopeId` link was removed 2026-12-07).

- **Errors:** `FIELD_REQUIRED` (empty name), `DUPLICATE` (a name in use).

### `getAll()`

`category:getAll` — `Promise<CategoryT[]>` (includes `movementCount` per category).

### `getById(id)`

`category:getById` — `Promise<CategoryT>`. **Errors:** `NOT_FOUND`.

### `update(category)`

`category:update` — `Promise<boolean>`.

- **Errors:** `NOT_FOUND`, then as `create`. (Unlike envelopes, updating the **default** category's
  fields — e.g. renaming "Uncategorized" — is allowed; only _deleting_ it is blocked.)

### `delete(id)`

`category:delete`

- **What it does:** Reassigns every movement in this category to the default category, then deletes
  it (one transaction).
- **Returns:** `Promise<boolean>`.
- **Errors:** `NOT_FOUND`; `DEFAULT_DELETE` (this category is the default — can't delete it),
  `DEFAULT_MISSING` (no default category to reassign into — can't occur: the `defaults` row can't
  be deleted).

### `setDefault(id)`

`category:setDefault` — `Promise<void>`. Makes `id` the default category (the `defaults` row holds
exactly one). Errors: `NOT_FOUND` (no category with that id).

---

## Accounts (`window.accounts`)

The top-level money pool. See [`AccountT`](../../../shared/types.ts).

### `create(name, creationDate, startingBalance, envelopes, description?)`

`account:create`

- **What it does:** Creates the account **with its envelopes**, in one transaction, all created on
  `creationDate`. `envelopes` is a list of `NewEnvelopeT` (`{ name, startingBalance }`); **the first
  one is the account's default** (non-deletable). Without envelopes (omitted, `null` or an empty
  list), the account gets one default envelope, `Unassigned`, holding the whole starting balance. Their starting balances must add up to the
  account's `startingBalance` (2026-12-07). Starting balances are FINAL: an envelope created later
  starts at 0. `creationDate` (required, a `Date`) is the day the account starts: nothing in it can be
  dated before (`DATE_BEFORE_START`).
- **Returns:** `Promise<number>` — new account id.
- **Errors:**
  - `FIELD_REQUIRED` — empty name, no creation date, no starting balance; (Envelope.name) an envelope without a name.
  - `DUPLICATE` — (Account.name) a name in use; (Envelope.name) two envelopes with one name.
  - `FIELD_INVALID` — a starting balance (the account's or an envelope's) that isn't whole cents, an
    invalid creation date; (Account.envelopes) `envelopes` that isn't a list.
  - `SPLIT_SUM_MISMATCH` (Account, Account.startingBalance, reason: the envelopes' sum) — the
    envelopes' starting balances don't add up to the account's (re-checked on the written rows).

### `getAll()`

`account:getAll` — `Promise<AccountT[]>`.

### `getById(id)`

`account:getById` — `Promise<AccountT>`. **Errors:** `NOT_FOUND`.

### `update(account)`

`account:update` — `Promise<boolean>`.

- **Errors:** `NOT_FOUND`; `FIELD_FINAL` (Account.startingBalance) — changed; then as `create`'s
  field errors. (Renaming/editing the default account itself is allowed —
  only its _deletion_ is blocked; contrast with envelopes, where the default only accepts budget / savings-cap edits.)
  `DATE_BEFORE_START` (Envelope.creationDate, Account.creationDate): the creation date moved past
  one of its envelopes' (move those first). Moving it earlier is always allowed.

### `delete(id)`

`account:delete`

- **What it does:** Deletes the account. **Cascades**: its envelopes, their movements, allocations,
  and tag links all go with it (`ON DELETE CASCADE` in the schema) — this is destructive and has no
  undo beyond a full database restore.
- **Returns:** `Promise<boolean>`.
- **Errors:** `NOT_FOUND`; `DEFAULT_DELETE` — can't delete the default account (set another one as default first).

### `setDefault(id)`

`account:setDefault` — `Promise<void>`. Makes `id` the default account (the `defaults` row holds
exactly one). Errors: `NOT_FOUND` (no account with that id).

### `getStats()`

`account:getStats`

- **What it does:** Aggregate stats across **all** accounts combined (SQL aggregates, no N+1).
- **Returns:** `Promise<AccountStats>` — `{ totalIncomeCents, totalExpenseCents, totalIncomeWithoutAnomaliesCents, totalExpenseWithoutAnomaliesCents, balanceCents, envelopeCount }`. `balanceCents` is always all-inclusive (anomalies never affect real balances).
- **Use when:** A dashboard/overview header showing whole-app totals.

---

## Envelopes (`window.envelopes`)

A named bucket inside an account. See [`EnvelopeT`](../../../shared/types.ts).

### `create(name, accountId, creationDate, startingBalance?, budgetCents?, maxSavingsCents?, overflowsTo?)`

`envelope:create`

`creationDate` (required, a `Date`): the day it starts, not before its account's. `startingBalance`
must be 0 (or left out): only the envelopes created with their account have one.

- **Returns:** `Promise<number | bigint>` — new envelope id.
- **Errors:**
  - `FIELD_REQUIRED` — an empty `name`, no `accountId`, or no `creationDate`.
  - `REFERENCE_INVALID` — an `accountId` or `overflowsTo` that names nothing.
  - `FIELD_INVALID` — `startingBalance` not whole cents; `budgetCents` or `maxSavingsCents` given and
    negative or not whole cents; an invalid `creationDate`.
  - `DATE_BEFORE_START` (Envelope.creationDate, Account.creationDate) — before its account's
    creation date (the same day is fine).
  - `ENVELOPE_STARTING_BALANCE_NOT_ZERO` (Envelope.startingBalance) — a starting balance other
    than 0.
  - `DUPLICATE` — the name is in use in that account (names are unique per account).
  - `REFERENCE_CROSS_ACCOUNT` — `overflowsTo` is an envelope of another account.

### `getAll()`

`envelope:getAll` — `Promise<EnvelopeT[]>`.

### `getById(id)`

`envelope:getById` — `Promise<EnvelopeT>`. **Errors:** `NOT_FOUND`.

### `update(envelope)`

`envelope:update`

- **What it does:** Updates an envelope's fields. On success, re-stamps the budget/max-savings
  snapshot onto the **current month's** summary only (past months stay frozen at their old cap;
  future existing months are _not_ retroactively re-stamped either — see [known-issues.md](../../tracking/known-issues.md)).
- **Returns:** `Promise<boolean>`.
- **Errors:**
  - `NOT_FOUND`.
  - `FIELD_FINAL` — the update changes `accountId` or `startingBalance`, or `isDefault` (use
    `setDefault` instead). Compared against the stored row.
  - As `create`, plus `ENVELOPE_OVERFLOWS_TO_SELF` (`overflowsTo === envelope.id`) and
    `ENVELOPE_DEFAULT_CAN_OVERFLOW` (the default envelope with a `maxSavingsCents` or an
    `overflowsTo`: it never overflows). The default's name and budget can change.
  - `DATE_BEFORE_START` — the creation date moved before its account's (Envelope.creationDate,
    Account.creationDate), or past the earliest thing dated in it: a movement (Movement.date), a
    transfer (Transfer.date) or a periodic movement's first instance (PeriodicMovement.startMonth),
    then Envelope.creationDate.

### `delete(id)`

`envelope:delete`

- **What it does:** Deletes an envelope nothing links to (one created by mistake), with its summaries;
  overflow targets pointing at it become null. It reassigns nothing (`DEC-23`, built
  2026-12-07): an envelope in use is merged instead (`merge` below).
- **Returns:** `Promise<boolean>`.
- **Errors:**
  - `NOT_FOUND` — no envelope with that id.
  - `DEFAULT_DELETE` — can't delete an account's default envelope.
  - `ENVELOPE_IN_USE` (Envelope.id, reason: the counts of movements, periodic movements and
    transfers) — something links to it. The database refuses it too.

### `merge(fromId, intoId)`

`envelope:merge` (`DEC-23`; codes as in `rules.md`)

- **What it does:** merges envelope `fromId` (A) into `intoId` (B), in one transaction, then
  deletes A:
  - B's `startingBalance`, `budgetCents` and `maxSavingsCents` become the sums of both (a null cap or
    budget on either side makes B's null).
  - A's allocations, movement and periodic, move to B; where one already has a B allocation, the
    amounts are added.
  - Transfers from or to A point at B; transfers between A and B are deleted.
  - `overflowsTo` pointing at A points at B; B's own becomes null if it pointed at A.
  - A's period summaries go; B gets one for each month A had one, and B's from A's creation month
    on are marked `MODIFIED` (recomputed on read). Only B's current month takes the summed budget and
    cap; earlier months keep B's own (`technical-reference.md`, _Envelope merge_).
- **Returns:** `Promise<boolean>`.
- **Errors:**
  - `NOT_FOUND` — either envelope doesn't exist.
  - `ENVELOPE_MERGE_INTO_SELF` — A and B are the same envelope.
  - `DEFAULT_DELETE` — A is the default envelope (B can be).
  - `REFERENCE_CROSS_ACCOUNT` — B is in another account.
  - `DATE_BEFORE_START` — B was created after A.

### `setDefault(id)`

`envelope:setDefault` — `Promise<void>`. One default per account (the database guarantees exactly
one: `rules-enforcement.md`, _Defaults_). Clears the new default's `maxSavingsCents` and
`overflowsTo` first (a default never overflows). **Errors:** `NOT_FOUND`.

---

## Tags (`window.tags`)

Optional free "context" label, many-per-movement. See [`TagT`](../../../shared/types.ts).

### `create(type, name, color)`

`tag:create` — `Promise<number | bigint>`.

- **Errors:** `FIELD_REQUIRED` (an empty type, name or colour), `DUPLICATE` (the `(type, name)`
  pair is in use; the details carry both values).

### `getAll()`

`tag:getAll` — `Promise<TagT[]>`.

### `getById(id)`

`tag:getById` — `Promise<TagT>`. **Errors:** `NOT_FOUND`.

### `update(tag)`

`tag:update` — `Promise<boolean>`.

- **Errors:** `NOT_FOUND`, then as `create`.

### `delete(id)`

`tag:delete` — `Promise<boolean>`. No existence check — deleting a nonexistent id resolves normally with no effect (repository-level no-op, not an error).

### `addToMovement(tagId, movementId)`

`tag:addToMovement` — `Promise<void>`. Idempotent N:M link insert. **Errors:** `NOT_FOUND` (the tag
or the movement).

### `removeFromMovement(tagId, movementId)`

`tag:removeFromMovement` — `Promise<void>`. **Errors:** `NOT_FOUND` (the tag or the movement).

### `getForMovement(movementId)`

`tag:getForMovement` — `Promise<TagT[]>` — tags on one movement.

### `getForMovements(movementIds)`

`tag:getForMovements`

- **Returns:** `Promise<Record<number, TagT[]>>` — bulk read; **movement ids with zero tags are
  absent from the result object** (not present as an empty array) — check with `in` / `?.` accordingly.
- **Use when:** Rendering tag chips across a movements list without N+1 calls.

---

## Settings (`window.settings`)

App preferences, stored via `electron-store` (**not** SQLite — survives a DB wipe/restore). See
[`AppSettings`](../../../shared/types.ts).

### `getAll()`

`settings:get` — `Promise<AppSettings>` — `{ useDefaultDate, defaultDate, colorOrder, categoryIcons }`. Defaults are seeded from [`shared/defaults.ts`](../../../shared/defaults.ts) on first read.

### `save(partial)`

`settings:set`

- **What it does:** Merges `partial` into the stored settings, key by key (unspecified keys untouched).
- **Parameters:** `partial: Partial<AppSettings>`.
- **Returns:** `Promise<void>`.
- **Errors:** none — no validation is performed on the values (e.g. `colorOrder` isn't checked
  against the actual palette).

---

## Period summaries (`window.periodSummaries`)

Stored monthly `(account, envelope|null, year, month)` snapshots — the aggregation engine. Normally
**fully automatic**: created/updated/deleted as a side effect of movement/transfer mutations (see
functional-overview's automatic-effects table). The methods below are the direct read/write surface;
several are for advanced/maintenance use rather than routine UI flows. See [`PeriodSummaryT`](../../../shared/types.ts).

### `create(period)`

`periodSummary:create`

- **What it does:** Manually builds and inserts a summary for a period **from its existing
  movements/transfers**. This is _not_ how summaries normally come into being (that's automatic via
  `periodTouched` on every movement/transfer write) — this channel exists for maintenance/backfill
  scenarios, not routine frontend flows.
- **Parameters:** `period: PeriodT` — `{ accountId, envelopeId, year, month }`.
- **Returns:** `Promise<number | bigint>`.
- **Errors:**
  - `NOT_FOUND` (Account) — the period's account doesn't exist.
  - `NOT_FOUND` (Envelope) — the period's envelope doesn't exist, or belongs to another account.
  - `PERIODSUMMARY_ALREADY_EXISTS` — a summary for this period already exists.
  - `PERIODSUMMARY_PERIOD_EMPTY` — the period has no movements and no transfers to summarize.

### `upsert(summary)`

`periodSummary:upsert`

- **What it does:** Inserts or overwrites a summary **verbatim** — the full `PeriodSummaryT` object
  you pass is stored as-is, with **no recomputation or validation** of the aggregates against actual
  movement data. Matches on `(accountId, envelopeId, year, month)`.
- **Returns:** `Promise<number | bigint>` (insert path) — the update path resolves `1` regardless of the row's actual id.
- **Use with care:** a caller supplying stale/wrong aggregate figures will silently corrupt that
  period's displayed stats and the downstream ending-balance chain until the next automatic recompute.

### `getAll()`

`periodSummary:getAll`

- **What it does:** Returns every period summary, lazily cleaning any that are `MODIFIED`/`DIRTY`
  in place first (see the dirty-state machine in technical-reference.md). A summary that turns out to
  be an orphan (its last movement was deleted) self-deletes during cleaning and is simply omitted —
  not reported as an error.
- **Returns:** `Promise<PeriodSummaryT[]>`.

### `getLatest(envelopeId)`

`periodSummary:getLatest`

- **Returns:** `Promise<PeriodSummaryT | undefined>` — the envelope's most recent summary, cleaned.
  `undefined` when the envelope has no summary yet (no activity) — callers should fall back to the
  envelope's `startingBalance` in that case.
- **Use when:** Showing an envelope's current balance/stats card.

### `getByPeriod(accountId, envelopeId, year, month)`

`periodSummary:getByPeriod`

- **Returns:** `Promise<PeriodSummaryT | null>` — cleaned on read if dirty; `null` when the period
  has no summary (no activity, or it's an orphan that just self-deleted while cleaning).
- **Use when:** A specific month view for an account or envelope (`envelopeId: null` = account-level rollup).
- **Errors:** `NOT_FOUND` (Account, Envelope) — the period's account or envelope doesn't
  exist (the envelope also when it belongs to another account).

### `update(summary)`

`periodSummary:update`

- **What it does:** Raw overwrite of a period summary row with whatever full `PeriodSummaryT` you
  pass — same "no recompute, no validation" caveat as `upsert`. **This is also the only way to edit
  the user-facing `notes` field** (there is no dedicated notes-only channel despite
  `PeriodSummaryService.editNotes()` existing internally — it isn't wired to any IPC channel): fetch
  the summary via `getByPeriod`, mutate `.notes` client-side, and send the whole object back through
  `update`.
- **Returns:** `Promise<boolean>`.

### `delete(accountId, envelopeId, year, month)`

`periodSummary:delete`

- **What it does:** Deletes the summary row directly. Normally summaries self-delete when their last
  movement/transfer is gone (via the automatic path) — this is a manual/maintenance escape hatch,
  not a routine action (deleting a summary that still has underlying activity will just have it
  recreated on the next `periodTouched`).
- **Returns:** `Promise<boolean>`.

---

## Import / Export (`window.importExport`)

CSV import/export of movements (Financely's own light format — not bank-CSV column mapping, which
is deferred). See [`MovementDraftT` / `ImportResultT`](../../../shared/types.ts) and the format spec in
technical-reference.md.

### `previewImport(targetAccountId)`

`importExport:preview`

- **What it does:** Opens a native file picker (anchored to the calling window), reads the chosen
  CSV, and parses it into committable drafts **without persisting anything**. Unmatched
  category/envelope names fall back to the defaults (flagged as informational issues); unknown tags
  are flagged `id: null` (created only at commit); rows with a missing name/concept, bad amount/date,
  or split-sum mismatch are dropped from `drafts` and reported as blocking issues.
- **Returns:** `Promise<ImportResultT | null>` — `{ drafts: MovementDraftT[], issues: ImportIssueT[] }`,
  or `null` if the user cancelled the file picker.
- **Use when:** The user picks "Import CSV" — always show the preview/issues UI before calling `commitImport`.
- **Errors:**
  - `IMPORT_ACCOUNT_HAS_TENTATIVE` — the target account still has unreviewed tentative movements.
    Note the ordering (see [known-issues.md](../../tracking/known-issues.md)): the native file picker opens _before_
    this guard runs (the guard is the first thing `previewImport` checks, but the IPC handler already
    opened the dialog and read the file by the time it calls into the service) — so the user can pick
    a file only to have it immediately rejected. Confirm/clear tentatives before offering the import flow.
  - `IMPORT_MISSING_COLUMNS` — the CSV lacks one of the required columns (`concept`, `quantity`, `date`).

### `commitImport(drafts, targetAccountId)`

`importExport:commit`

- **What it does:** Persists the (possibly user-edited) preview drafts as real movements, in one
  all-or-nothing transaction, oldest-first (keeps the reconcile-first guard chain sane).
  Auto-creates any `id: null` tags. Re-attaches `templateName`/`groupName` by name **only if they
  still exist** — membership invariants (`CompoundMovement-spec.md`, D2/D6/D12) are _not_
  re-validated for compound re-attachment on import.
- **Creation dates:** if the account was created after the earliest imported movement, its creation
  date moves back to that movement's date; each envelope the import uses moves back to the earliest
  movement it gets. Part of the same transaction, before the movements are written.
- **Returns:** `Promise<number>` — movements created.
- **Errors:** `IMPORT_ACCOUNT_HAS_TENTATIVE` (re-checked at commit time too).

### `exportMovements(filter?)`

`importExport:export`

- **What it does:** Serializes movements matching `filter` (omit = all) to CSV (UTF-8 with BOM, for
  Excel compatibility), then opens a native save dialog. The CSV is built **before** the dialog opens
  (so a tentative-in-selection rejection surfaces before the user picks a save location).
- **Returns:** `Promise<string | null>` — the written file path, or `null` if the user cancelled the save dialog.
- **Errors:** `EXPORT_CONTAINS_TENTATIVE` — any movement in the selection is still tentative (confirm
  or exclude it first).

---

## Database (`window.database`)

Whole-database backup/restore, plus two **dev/testing-only** actions. `dropAllTables` and
`seedExampleData` must never be surfaced as normal user-facing actions in the shipped UI.

### `backup()`

`database:backup`

- **What it does:** Opens a native save dialog, then writes a full backup via better-sqlite3's
  online backup API (safe while the app is running/writing).
- **Returns:** `Promise<string | null>` — the written path, or `null` if the user cancelled.
- **Errors:** `BACKUP_FAILED` — the underlying backup call threw (disk full, permissions, etc.).

### `restore()`

`database:restore`

- **What it does:** Opens a native open dialog, validates the chosen file actually looks like a
  Financely database (has the expected `meta`/`movements` tables), then **replaces ALL current data**
  in place (ATTACH + transaction copy — the live connection is never swapped, so cached repository
  handles stay valid). All-or-nothing.
- **Returns:** `Promise<boolean>` — `true` if restored, `false` if the user cancelled the file picker.
- **Errors:** `RESTORE_INVALID_FILE` — the chosen file isn't a recognizable Financely database.
- **⚠️ Destructive:** irreversibly overwrites every table's current contents. The UI must confirm with
  the user before calling this.

### `dropAllTables()`

`database:dropAllTables` — **TESTING/DEV ONLY.**

- **What it does:** Drops every data table, then immediately recreates an empty schema with the
  minimal seeded defaults (default account/envelope/category) so the app stays functional.
- **Returns:** `Promise<void>`.
- **⚠️ Destructive and irreversible** (short of a prior backup). Must not be reachable from normal
  end-user UI.

### `seedExampleData()`

`database:seedExampleData` — **TESTING/DEV ONLY.**

- **What it does:** Writes the example data (`electron/services/example-data.service.ts`) through the
  services: two accounts, their envelopes, categories, tags, transfers, periodic movements, groups and
  the last 14 months of movements, one month left empty. Dated relative to today and the same every
  time; nothing confirmed is in the future. It ends with the periodic catch-up, so this month's
  tentative movements are there without a restart.
- **Returns:** `Promise<void>`.
- **Errors:** `DUPLICATE` — the database isn't empty: it has a movement (the example data's included), a
  budget in the default envelope, or a category, tag, envelope… with one of its names. Nothing is
  written.
- **Note:** Only for an empty database: call `dropAllTables()` first.

---

## Dev (`window.dev`)

**DEV ONLY.** The handler is registered only when the app isn't packaged (`main.ts`), so in an
installed app the call has no handler.

### `fail(kind)`

`dev:fail`

- **What it does:** Fails on purpose, so every path in `error-handling.md` and `logging.md` can be
  tried by hand (the `/test/logging-and-errors` page). `kind` (`DevFailure`): `app-error` and
  `app-error-as-error` (an `AppError` of fault `user`, with its default severity `warning` or
  overridden to `error`), `app-error-shape` (fault `frontend`, severity `error`), `app-error-with-message`
  (`INTEGRITY_CHECK_FAILED` with a message), `app-error-with-cause` (`BACKUP_FAILED` with a caught
  error as its cause), `constraint` (a simulated SQLite UNIQUE error, mapped to `DUPLICATE`), `db-rule` (a real update the
  database's trigger refuses, `FIELD_FINAL` on `Movement.accountId`; rolled back either way),
  `unexpected` and `unexpected-async` (a plain `Error`, sync or after an await), `outside-request`
  and `outside-request-rejection` (the call succeeds; an error is thrown, or a promise rejected,
  afterwards in the main process).
- **Returns:** `Promise<void>` for the `outside-request` kinds; every other kind fails.
- **Errors:** `PERIODIC_DELETE_HAS_INSTANCES`, `ID_INVALID`, `INTEGRITY_CHECK_FAILED`,
  `BACKUP_FAILED`, `DUPLICATE`, `FIELD_FINAL` or `UNKNOWN`, depending on `kind`.

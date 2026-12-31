# Decisions

> **Purpose:** why things are the way they are: the decisions that took some weighing, with their
> reasons and the alternatives. Other docs say what's true now and cite the id (`DEC-n`) instead of
> repeating the reasons.
>
> - **Only real decisions.** There was a reasonable alternative, it was weighed, and someone might
>   later ask "why not the other way?" or undo it without knowing. What's obvious or easily worked out
>   doesn't go in ("an account's name is unique"), unless there's a deeper reason behind it.
> - **[Main](#main)** has the ones worth explaining. **[Minor](#minor)** has the ones whose reason fits
>   in a line.
> - **Ids are shared by both sections:** a new entry takes the next number after the highest; ids
>   aren't reused or renumbered.
> - **Entries aren't rewritten when a decision changes.** The old one's status becomes _superseded by_
>   the new id, and the new one says what changed. Fixing a mistake or a link is fine.
> - **Not here:** pending decisions (`tracking/next-steps.md`), when and how each came about
>   (`tracking/change_history.md`), details that only matter inside one feature (its spec).
>
> Full definitions: `docs-guide.md`. To find the decisions about something, search for its area
> (Envelope, Rules, Overlays…).

Gathered on 2026-12-16 from the docs, the change history and the conversations where they were taken.
Where the reason wasn't written down at the time, the entry says so.

**Status:** _active_, _under review_, _superseded by_ another, or _withdrawn_.

```markdown
### DEC-n · Area · What was decided, in a few words

**Date:** YYYY-MM-DD · **Status:** active

**Decision:** what applies now, in a line or two.

**Why:** the reason that tipped it.

**Alternatives:** each one, and why not.

**Details:** the doc that describes it, if there is one.

---
```

---

## Main

### DEC-1 · CI · `npm install` for `angular/`, not `npm ci`

**Date:** 2026-05-02 · **Status:** active

**Decision:** the three GitHub workflows install the frontend's packages with `npm install`.

**Why:** `npm ci` only accepts packages that are already in the lock file. Vitest brings in Rollup,
which has different native packages for Windows and Linux, and a lock file generated on Windows lacks
the Linux ones (`@emnapi/core`, `@emnapi/runtime`). The workflows run on Linux, so they failed.
`npm install` fetches what's missing.

**Alternatives:**

- `npm ci`, which would guarantee the exact versions of the lock file: npm has no way to generate one
  for both systems from Windows. It would work if the lock file were generated on Linux.

---

### DEC-2 · Summaries · A summary is stored for each month

**Date:** 2026-06 · **Status:** under review (period summaries rework)

**Decision:** each month of an account or envelope has a stored summary, marked stale when something
changes and brought up to date when it's read.

**Why:** not recorded at the time. What it gives today: a month's ending balance depends on every month
before it, and having them stored avoids going through the whole history.

**Alternatives:**

- Computing it on each read: simpler, and probably fast enough (a few hundred movements a month at
  most). Most of the engine's complexity, and its known bugs, come from keeping stored summaries up to
  date. It's the first question of the rework.

**Details:** `functional/backend/period-summaries.md`, _Rework ideas_.

---

### DEC-3 · Backend · Plain types to cross IPC, classes for the logic

**Date:** 2026-06-24 · **Status:** active

**Decision:** each entity has a plain type (`MovementT`) and, for its logic, a class (`Movement`). The
IPC handlers convert what they receive into classes before calling a service.

**Why:** IPC copies data and loses the methods, so something plain has to cross. Converting in one
place keeps it out of the services.

**Alternatives:**

- Only plain types, as before: names clashed (`Period` the type and the class), and services converted
  in the middle of their logic.

**Details:** `README.md`, _Dual-representation pattern_.

---

### DEC-4 · Movement · A split is stored in the movement

**Date:** 2026-07-03 · **Status:** active

**Decision:** a movement split between envelopes is still one movement, with an amount for each envelope
(the `movement_envelope` table). The amounts add up to the movement's.

**Why:** movements mirror what happened in the bank, where it was a single movement. Envelopes only exist
in the app, so splitting it between them is an internal matter: it shows what the money was for without
changing what happened. Compounds follow the same idea: every movement is recorded as the bank shows it,
even those that cancel each other out, and the grouping is a layer on top to view them better.

**Alternatives:**

- Several movements, one for each envelope: the app would show movements that the bank doesn't.
- The movement enters one envelope and generates transfers to the others. It would suit a salary that
  repeats every month, but the envelopes would no longer show their share as part of that movement.

**Details:** `functional/backend/CompoundMovement-spec.md`, section 5 (in Spanish).

---

### DEC-5 · Statistics · The balance always matches the bank's

**Date:** 2026-07-04 · **Status:** active

**Decision:** marking a movement as anomalous, or adding it to a compound, only changes the statistics.
Balances, net transfers and the overflow always use every movement, in its real month.

**Why:** each account in the app mirrors a real one, so its balance at the end of each month must match the
bank's. The app can't check it (it has no access to the bank), but the user can, and it's how they know
that nothing is missing. Statistics describe habits, so they can be adjusted to be more useful.

**Alternatives:**

- Moving a compound's movements to a single month: each month's closing balance would stop matching the
  bank's.

**Details:** `functional/backend/rules.md`, _Account_; `CompoundMovement-spec.md`, D1.

---

### DEC-6 · Statistics · Only accounts and envelopes have stored summaries

**Date:** 2026-07-06 · **Status:** active

**Decision:** the statistics of a tag, a category or any other filter are computed when asked for
(`FilterSummary`) and never stored.

**Why:** only accounts and envelopes have a balance to carry from one month to the next. A filter is just
a selection of movements. It also means nobody has to create a compound just to see the totals of a few
movements.

**Alternatives:**

- Widening the stored summaries to cover tags and categories, with a column for what each one is about.
  Ruled out in favour of splitting by what needs storing; no other reason was recorded.

---

### DEC-7 · Compound · A grouping can span several envelopes

**Date:** 2026-07-07 · **Status:** active

**Decision:** the movements grouped in a compound (a trip's, for example) can come from different envelopes.
Each envelope counts its own in their real month; only the account's statistics bring them together.

**Why:** the user decides what the money in each envelope is spent on, and the app trusts what they enter.
They can pay for a trip's petrol from "trips", or pay for each part of the trip from its own envelope. A
compound only says that those movements are worth viewing together, not where the money came from. Allowing
any envelope gives more freedom at no real cost.

An envelope is a pot of money, not a category, so each one counts what left it that month. If that distorts
its averages, the whole compound can be marked as anomalous.

**Alternatives:**

- Requiring a single envelope: tidier, since an envelope wouldn't show loose movements that belong to a
  trip, but it would decide for the user where the money comes from.
- An envelope for each compound, which the others transfer to: too much logic, and the movements would
  look like transfers.

**Details:** `CompoundMovement-spec.md`, D3, D4, D8 and sections 7 and 8.

---

### DEC-8 · Compound · A cancelable set has a single envelope

**Date:** 2026-07-07 · **Status:** active

**Decision:** when the movements cancel each other out (a dinner your friends pay you back for), they all
belong to the same envelope.

**Why:** what counts is their net, and it needs one envelope to count in. A refund usually goes back to the
envelope that paid.

**Alternatives:**

- Allowing several, as in a grouping (`DEC-7`): there would be no clear place for the net. The rare case
  is left to the user.

**Details:** `CompoundMovement-spec.md`, D6.

---

### DEC-9 · Compound · Its statistics count in one month

**Date:** 2026-07-07, changed 2026-11-24 · **Status:** active

**Decision:** a compound has an owner month, and its statistics count there even if its movements fall in
several. By default it's the earliest one; the user can pick any month, or none.

**Why:** paying 120 on the 31st and getting 100 back the next day is an expense of 20, not a month at −120
and another at +100. Some precision is lost on a trip that spans two months, and that's accepted.

**Alternatives:**

- Counting each movement in its own month: the case above.
- Only allowing months where the compound has a movement (the rule until 2026-11-24): breaking it causes
  no harm, so it was removed (`DEC-17`).

**Details:** `CompoundMovement-spec.md`, D5 and D11. Counting in the year: `DEC-48`. The form only offers the months of its
movements.

---

### DEC-10 · Compound · Adjusted statistics stored whole, not as differences

**Date:** 2026-07-07 · **Status:** active

**Decision:** each summary stores full copies of its statistics with the compounds applied, with and
without anomalies.

**Why:** storing only the difference was much harder to get right when a movement is anomalous and in a
compound, and its effect falls in another month.

**Alternatives:**

- Storing the differences: it was the plan, and was changed while building it. It saves space, but with a
  few thousand summaries at most that doesn't matter.

**Details:** `CompoundMovement-spec.md`, D7.

---

### DEC-11 · Frontend · Rebuilt from scratch, with the author's design

**Date:** 2026-07-21, method agreed 2026-09-30 · **Status:** active

**Decision:** the new frontend starts empty. The author sketches each screen; the old frontend
(`angular_old/`) and the prototype made with Claude Design (`claude_design/`) are only references, and
pieces are brought over one at a time, on request.

**Why:** so that the design is the author's, not the AI's. The old frontend was built to try out the
backend, not as the final one.

**Alternatives:**

- Building on the old frontend, or adopting the whole prototype: faster, but the design wouldn't be the
  author's.

**Details:** `methodology.md`.

---

### DEC-12 · Frontend · spartan/ui as the component library

**Date:** 2026-10-06 · **Status:** active

**Decision:** components come from spartan/ui, styled with Tailwind. Its behaviour is an npm package; its
styled code is copied into the project (`angular/src/app/shared/ui/`) and is ours to edit.

**Why:** owning that code allows building exactly what's wanted, instead of settling for "good enough". It's
also simpler to use and brings in less that isn't needed.

**Alternatives:**

- **PrimeNG:** the fastest way to finished screens, with a very complete table and charts. But deep changes
  mean fighting its theme engine, and leaving it later would mean rewriting every screen.
- **Angular CDK** alone: full control, but every component would have to be built.
- **Angular Material:** brings its own look, which would clash with Tailwind.
- **Bootstrap** (as in ATRA): ruled out along with the others; the reason wasn't recorded.

**The cost:** improvements to the copied code have to be merged in by hand, and it only supports recent
versions of Angular (the reason for upgrading from 19 to 22).

---

### DEC-13 · Overlays · No `ModalService`

**Date:** 2026-11-14 · **Status:** active, open to change

**Decision:** components open modals directly with spartan's dialog service, and wrap their content in
`<app-modal>`, which has the look and the rules.

**Why:** tooltips and popovers are declared in the template and need no service, which left only modals. For
those, it would have been a thin layer over spartan's. ATRA worked the same way with NgbModal.

**Alternatives:**

- A thin service of our own: it can still be added if the same code keeps repeating.
- Opening modals through `NotificationService`: they follow different rules (a confirmation can open on top
  of a modal), and mixing them would be confusing.

**Details:** `functional/frontend/overlays.md`, `functional/frontend/modals.md`.

---

### DEC-14 · Errors · A failed call returns a result, instead of rejecting

**Date:** 2026-11-16 · **Status:** active

**Decision:** every IPC call answers `{ ok: true, data }` or `{ ok: false, code, severity… }`.
`ElectronService` turns the second one back into an error.

**Why:** when a handler throws, Electron only passes on the text of the message. The code had to be extracted
from a string, and nothing else could come with it.

**Alternatives:**

- Letting the handler throw, as before: fragile, and with no room for the severity or the details.

**Details:** `functional/shared/error-handling.md`.

---

### DEC-15 · Errors · Whoever makes the call shows its error

**Date:** 2026-11-16 · **Status:** active

**Decision:** the code that makes a call decides how to show its error. The global handler only takes care of
errors nobody handled.

**Why:** the caller knows where it fits best: in the form, in a notification, or nowhere.

**Alternatives:**

- A single point that shows every error, as in ATRA: requests that also handled their own error ended up with
  two notifications.

**Details:** `functional/shared/error-handling.md`.

---

### DEC-16 · Errors · Severity depends on whose fault it is

**Date:** 2026-11-19 · **Status:** active

**Decision:** if the user can fix it (a duplicate name), it's a warning. If the frontend sent something it
shouldn't have, or the backend failed, it's an error.

**Why:** an error then means there's a bug to look at, and bugs in the frontend don't go unnoticed. When in
doubt, the frontend is blamed: a false alarm costs a look, a missed bug costs more.

**Alternatives:**

- Asking only whether the user can fix it by doing something else (until then): a missing field was a warning
  too, although the form should never have let it through.
- Matching each code to an HTTP status: the error's details say more.

**Details:** `functional/shared/logging.md`, _Fault_.

---

### DEC-17 · Rules · Integrity, not intent

**Date:** 2026-11-24 · **Status:** active

**Decision:** a rule prevents what would break the app or leave the data inconsistent. Something odd that
breaks nothing is allowed, with a warning in the frontend at most.

**Why:** covering every case that makes no sense is endless, makes the code more complex and gets in the way
of valid uses nobody thought of (an account in debt, with a negative starting balance).

**Alternatives:**

- Also checking that the data makes sense: worst when the check is expensive.

**Details:** `functional/backend/rules.md`, _Integrity, not intent_.

---

### DEC-18 · Rules · Rules about a set are checked again after writing

**Date:** 2026-11-24, confirmed 2026-12-06 · **Status:** active

**Decision:** for rules such as "the parts add up to the total", the service checks what it receives, and the
repository adds up again what it has written, in the same transaction.

**Why:** SQLite checks row by row, so it can't see this kind of rule. Without the second check, an error in the
code that writes would go unnoticed.

**Alternatives:**

- Only checking in the service: one place to change, but it doesn't see what's actually written.
- Checking everything just before the transaction ends: possible later, with triggers that record which rows
  changed.

**Details:** `functional/backend/rules-enforcement.md`, _The weak spot: set rules_.

---

### DEC-19 · Backend · One transaction per request

**Date:** 2026-11-25 · **Status:** active

**Decision:** every IPC request runs in a transaction: if something fails, nothing it wrote stays.

**Why:** when the database refuses a write, it only undoes that one. What the request had written before would
stay, half done.

**Alternatives:**

- Each service opening its own, as before: easy to forget (creating a movement didn't have one).

**Exceptions:** the backup, which is asynchronous, and the restore, which opens its own.

**Details:** `functional/backend/rules-enforcement.md`, _Transactions_.

---

### DEC-20 · Rules · The database guarantees there's always a default

**Date:** 2026-11-25 · **Status:** active

**Decision:** the default account and category are in a table with a single row (`defaults`). Each account's
default envelope is guaranteed by a foreign key that's checked when the transaction ends.

**Why:** much of the app relies on there being exactly one default. This way there can't be two, or none, even
for a moment after saving.

**Alternatives:**

- An `is_default` column with a unique index, as before: it prevents two, but not having none.
- The same solution for all three: an envelope's default is per account, and categories have nothing above them
  to point from.
- Keeping an `is_default` copy up to date with triggers, to avoid a lookup: the default would be stored in two
  places, and the lookup costs nothing.

**Details:** `functional/backend/rules-enforcement.md`, _Defaults_.

---

### DEC-21 · Errors · Generic codes with details

**Date:** 2026-11-28 · **Status:** active

**Decision:** rules that repeat across entities share a code (`FIELD_REQUIRED`, `DUPLICATE`…), and the error
says which entity, field and value. Rules of a single entity keep their own.

**Why:** SQLite's errors already name the field, so most of them can be translated without writing a trigger for
each rule. And the same kind of error always reads the same.

**Alternatives:**

- A code per field, as before (`ACCOUNT_NAME_REQUIRED`): a long list that says the same thing many times.
- Writing the details only in the message: each place would word it differently.
- Several error classes: the class is lost when crossing IPC.

**Details:** `functional/shared/error-handling.md`, _Error details_; `functional/backend/rules.md`, _Rules
inventory_.

---

### DEC-22 · Envelope · Starting balances never change

**Date:** 2026-11-28 · **Status:** active

**Decision:** an account is created together with its envelopes, whose starting balances add up to the
account's. An envelope created later starts at 0.

**Why:** if they didn't add up, the account's balance would stop matching that of its envelopes. Fixing them at
creation means checking it only once. A starting balance is there for whoever already had savings when they
started using the app; after that, money arrives through transfers or movements.

**Alternatives:**

- Letting them change: the sum would have to be checked, and the other envelopes adjusted, on every change.
- Forbidding later envelopes dated on the account's first day: unnecessary if they always start at 0.

**Details:** `functional/backend/functional-overview.md`, _Envelope_.

---

### DEC-23 · Envelope · One in use is merged, not deleted

**Date:** 2026-11-28 · **Status:** active

**Decision:** an envelope can only be deleted if nothing uses it. Otherwise it's merged into another one of the
same account, which keeps its movements, transfers and balances.

**Why:** the app exists to keep a history of spending, and an envelope's movements can't go with it: they're real,
so the app would stop matching the bank (`DEC-5`), and every movement needs an envelope. They have to move to
another one.

Sending them to the default envelope mixes them with everything else there, and what the envelope stood for is
lost. If they're going to be mixed anyway, it's better to let the user choose with which. Two envelopes may turn
out to be so similar that keeping both isn't worth it; joining them loses a distinction, but keeps some of the
meaning, because the user decided they were close enough.

Deleting is still possible in practice: it's merging into the default envelope.

**Alternatives:**

- Always moving its movements to the default envelope, as before: the meaning was lost, as above. It also had a
  bug: the envelope's transfers were deleted, which changed the other envelopes' balances, and its starting
  balance was lost.
- Deleting its movements too: the balances would stop matching the bank's.
- Only refusing to delete it: there would be no way to get rid of an envelope that turned out to be unnecessary.

**Details:** `functional/backend/technical-reference.md`, _Envelope merge_.

---

### DEC-24 · Rules · Both the service and the database check

**Date:** 2026-12-03 · **Status:** active

**Decision:** the database checks every rule it can, and the service checks them too, before writing. The service
only skips one for a reason (it's expensive, or the data doesn't come from the user).

**Why:** nothing that writes can skip the database's check. But these are the domain's rules, and the database
could change; the service can also say exactly what's wrong, which SQLite often can't.

**Alternatives:**

- Only the services, as before: one method that forgets a check is enough to store bad data.
- Only the database: less code, but vaguer errors, and the rules tied to SQLite.

**Details:** `functional/backend/rules-enforcement.md`, _Principle_.

---

### DEC-25 · Workflow · An orchestrator and work sessions, taking turns

**Date:** 2026-12-09 · **Status:** active

**Decision:** one session chooses and reviews the tasks, and another one does each of them. They pass the work on
through files, and only the orchestrator writes to `next-steps.md` and `known-issues.md`.

**Why:** the orchestrator has a wider view of the app, which helps to choose the next task and to spot problems the
work session can't see. With one writer, and taking turns, they don't overwrite each other.

**Alternatives:**

- Both writing everywhere: considered first. The findings are now gathered in `current-work.md`, so they can be
  reviewed before they're added.
- Sessions messaging each other: the user wants to follow what's passed on.

**Details:** `methodology.md`, _Sessions_.

---

### DEC-44 · Charts · TanStack Charts, behind wrapper components of our own

**Date:** 2026-12-18 · **Status:** active

**Decision:** charts are drawn with TanStack Charts (`@tanstack/charts`), used directly. Every chart the app shows is
one of our components, which takes Financely's data, holds its selectors and builds the chart.

**Why:** it covers the charts planned and the ones wanted later (sankey and treemap are built in; candlestick and
waterfall have examples), and it lets us write our own marks for what it lacks, inside the same library. It reads
CSS variables, so the themes work as they are. An established library is easier to defend in the report than charts
of our own.

**Alternatives:**

- spartan's chart: a thin layer over TanStack (its theme variables and a tooltip style) with only one generic
  component. Using TanStack directly costs the same and adds nothing to keep up with; the tooltip variables are set in
  `tailwind.css`.
- Our own SVG charts (as the old ones): no dependency and full control, but every new type, the scales, the axes and
  the tooltips would be ours to write and keep, and the data format ours to design.
- ECharts, ApexCharts, Chart.js, ngx-charts: canvas or colours given as literal values, so the themes need extra
  work; ApexCharts is under a dual licence, and ngx-charts didn't work out in ATRA. ECharts has every type wanted.
- TanStack is young (1.0 in October 2026): if its API keeps changing, ECharts is the fallback.

**Details:** `functional/frontend/charts.md`.

---

### DEC-48 · Compound · A group can count in the year, or in each movement's month

**Date:** 2026-12-29 · **Status:** active

**Decision:** besides a month (`DEC-9`), a group can be yearly, which leaves it out of the monthly statistics, or have no
month, so each movement counts in its own. In the app, "Yearly" and "Each month".

**Why:** the spec said that a group with no owner month belongs to the year, as a holiday does; the code counted each
movement in its own month. They're two different needs, and both are valid.

**Alternatives:**

- Keeping only one of them, as the spec or as the code said.
- Making yearly groups anomalous, so they're left out: not needed, since they already are.

**Details:** `CompoundMovement-spec.md`, §6. A yearly summary, where they'd count, doesn't exist yet, and one that isn't
cancelable still counts in its envelopes' months: both are pending (`tracking/next-steps.md`, _Yearly summaries_;
`functional/backend/period-summaries.md`, _From the component library_).

---

## Minor

| Id     | Date       | Area       | Decision                                                                                                                  | Why                                                                                                                                                                                                                 |
| ------ | ---------- | ---------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DEC-26 | 2026-06    | Backend    | `SCHEMA_VERSION` stays at 1, with no migrations                                                                           | There's no real data to keep yet. They start once the app is in real use.                                                                                                                                           |
| DEC-27 | 2026-06-27 | Summaries  | Past months keep the budget and savings cap they had                                                                      | Changing an envelope's budget today shouldn't change how a past month turned out.                                                                                                                                   |
| DEC-28 | 2026-06-27 | Transfer   | Only income triggers the overflow, not transfers                                                                          | Otherwise one overflow could set off another, in a chain.                                                                                                                                                           |
| DEC-29 | 2026-07-04 | Statistics | An anomalous expense doesn't use up the month's budget, unless the user asks. It always takes from its envelope's balance | It's paid from savings, not from what's set aside for the month; but it happened, so seeing it is up to the user. Taking it from the default envelope would change that one's balance because of others' movements. |
| DEC-30 | 2026-07-09 | Backend    | Restoring a backup copies its data in, instead of replacing the file                                                      | The repositories keep the open connection from the start; with another file it would be stale.                                                                                                                      |
| DEC-31 | 2026-11-13 | Overlays   | Toasts and popups only inform: no buttons                                                                                 | They never run code. The cost is that they can't offer "Undo"; open to change if a real use comes up.                                                                                                               |
| DEC-32 | 2026-11-14 | Overlays   | A component's own modal is an `<ng-template>` at the end of its HTML                                                      | Wrapped around its button, as spartan does it, the page is harder to read.                                                                                                                                          |
| DEC-33 | 2026-11-15 | Overlays   | The popover extends spartan's, instead of wrapping it                                                                     | It only lacked opening to the sides, which is one method. A test warns if spartan removes it.                                                                                                                       |
| DEC-34 | 2026-11-19 | Errors     | An id that isn't found means out-of-date data, and whose it is decides the code                                           | Nobody types an id, so it's never a typo. From the caller, `NOT_FOUND`; from a stored row, `INTEGRITY_CHECK_FAILED`.                                                                                                |
| DEC-35 | 2026-11-19 | Account    | The user picks the creation date of accounts and envelopes                                                                | They can be entered long after they started. Nothing in them is dated before it.                                                                                                                                    |
| DEC-36 | 2026-11-24 | Movement   | A movement's tags are written separately (superseded by `DEC-51`)                                                         | A movement doesn't hold its tags, so saving it doesn't touch them.                                                                                                                                                  |
| DEC-37 | 2026-11-25 | Category   | Categories don't belong to an envelope                                                                                    | Only the old frontend used the link, to group them. They're for the whole app.                                                                                                                                      |
| DEC-38 | 2026-12-03 | Rules      | Foreign keys that prevent a delete are `NO ACTION`, not `RESTRICT`                                                        | With `RESTRICT`, deleting an account worked or failed depending on the order its tables were created in (tried).                                                                                                    |
| DEC-39 | 2026-12-06 | Rules      | Ids are checked when they arrive (`ID_INVALID`)                                                                           | No current call sends a bad one, but a future one could, and it takes a few lines.                                                                                                                                  |
| DEC-40 | 2026-12-06 | Periodic   | An instance created by hand can have any date this month, but not a later month                                           | In a later month, the app would take the months in between as already generated.                                                                                                                                    |
| DEC-41 | 2026-12-07 | Backend    | New entities are passed without an id, not with `id: null`                                                                | `id: null` was meant for a single `save` method per repository, and that idea was dropped.                                                                                                                          |
| DEC-42 | 2026-12-15 | Workflow   | A task's branch is squashed into `develop`, and kept                                                                      | `develop` stays clean and the small commits aren't lost.                                                                                                                                                            |
| DEC-43 | 2026-12-16 | Docs       | Decisions are in this file, in markdown                                                                                   | Spread over the docs, the reasons were repeated or lost. As JSON lines they'd be hard to read and edit by hand.                                                                                                     |
| DEC-45 | 2026-12-22 | Charts     | A split movement counts once in each of its envelopes, also in the bar's total                                            | It's one real movement, but splitting it is how the user says it was several, one per envelope. And the total matches the bar's height.                                                                             |
| DEC-46 | 2026-12-23 | Testing    | Trying the pages in a browser runs the real backend on Node, not a hand-written copy                                      | A copy would repeat the rules and the summaries' calculations, and need every change twice.                                                                                                                         |
| DEC-47 | 2026-12-29 | Overlays   | A modal can open over another, and only the top one closes                                                                | It was "one modal at a time", to avoid tracking several. spartan already stacks them, and it only forced closing one to open the next.                                                                              |
| DEC-49 | 2026-12-29 | Periodic   | A start in a past month creates its movements up to today, confirmed. The start month can't be changed later              | They already happened, and the form says how many before saving. Changing the start later wouldn't create any (only the form blocks it).                                                                            |
| DEC-50 | 2026-12-29 | Movement   | Saving the edit of a tentative movement confirms it, through `confirm`                                                    | Whoever edits it has reviewed it. Going through `confirm` keeps one way to do it, at the cost of writing the row twice.                                                                                             |
| DEC-51 | 2026-12-29 | Movement   | `update` is for an entity's own attributes, not its links; tags are the exception. Replaces `DEC-36`                      | The form saves both, and with two calls the second could fail and leave half of it saved.                                                                                                                           |
| DEC-52 | 2026-12-29 | Compound   | A group and its movements are saved in one request (`saveEdit`)                                                           | Several requests could leave half of it saved, or break a rule in between, such as being left with one movement.                                                                                                    |
| DEC-53 | 2026-12-28 | Movement   | Text searches ignore case and accents, also "exact"                                                                       | `LIKE` only ignores the case of A-Z, so it's our own SQLite function (`fold_text`). The cost: "ñ" also matches "n".                                                                                                 |
| DEC-54 | 2026-12-30 | Summaries  | The period summary stores the transfers' figures like the movements', not only the net                                    | Both are shown the same way, and storing is how summaries work until the rework.                                                                                                                                    |

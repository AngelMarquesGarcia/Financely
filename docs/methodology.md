# Methodology

> **Purpose:** how we work: sessions, the workflow for each kind of task (new screen, new
> component, new functionality, rework, backlog) and the skills that help at each step, plus the rules of thumb.
> How it was done in earlier phases is kept at the end, as a record.
>
> Which doc holds what: `docs-guide.md`. The skills: `skills.md`.

---

## Sessions

There are two types: **work sessions**, which do one task each, and the **orchestrator**, which
chooses and defines the tasks, and reviews the results. A session is a work session unless the user
starts it with `/orchestrator`.

### Orchestrator and work sessions

They take turns; they don't work at the same time.

1. The orchestrator proposes the next task. Once the user agrees, it writes the brief,
   `docs/temp/handoff-<task>.md`. `/next`.
2. The user opens a work session, which reads the brief, does the task and commits it. `/start`.
3. Closing, the work session writes its report, `docs/temp/report-<task>.md`: what was done, the
   decisions taken, how it was tested, doubts, and what it found for next-steps and known-issues.
   It's the last thing in that conversation: if anything is still open, the session says so and
   waits; the report is written once nothing is, and isn't changed afterwards, except to add the next part
   of the same task while it hasn't been reviewed. `/close`.
4. The orchestrator reviews the work, updates the tracking docs, deletes the brief and the report,
   and empties `current-work.md`. It also goes through what the report says about the workflow, and
   the user decides what changes here or in the skills. `/review-session`. Then back to 1.

|             | Orchestrator                                                                | Work session                                                          |
| ----------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Writes**  | `next-steps.md`, `known-issues.md`, `decisions.md`, the docs' order, briefs | Code, specs and usage docs, `current-work.md`, change history, report |
| **Commits** | Its docs, only while no work session has uncommitted changes                | Its own work                                                          |

- **The review is a real check,** not a read of the report: the implementation and its docs against
  the rest of the project, the test suites, the feature running in the app, and a search for errors,
  oversights and pitfalls that only show with the wider context.
- **Between a brief and its report, the orchestrator doesn't touch code or specs.** Once it has the
  report, it fixes the minor issues it finds only if the user asks; anything bigger becomes a task.
- **A work session doesn't write to `next-steps.md` or `known-issues.md`.** What it finds goes to
  current-work (_For next-steps_, _For known-issues_), and is copied to the report. The user decides
  each item in the review, and the orchestrator applies it. The same goes for `decisions.md` (_For
  decisions_), except the decisions of a spec, which are added when it's agreed.
- **When the user tells a work session to write to known issues or next steps,** it writes to its section in
  current-work, not to the orchestrator's version. If there's confusion, it's logged into current-work so it isn't lost,
  and the session asks for confirmation. If the user insists on the actual next-steps, the work session writes there and
  makes a note in the brief. If no answer is given, or the user confirms that current-work was their intent, nothing more
  is done.
- **The orchestrator's memory is the docs, not its conversation,** which gets summarised as it
  grows. It must be possible to start a new one at any time from the docs and `docs/temp/`.
- **Nothing is carried by hand:** the sessions share the folder, so the user only says which file to
  read.

### Rules for every session

- **One task per work session.** It starts from its brief (or a task the user picks from
  `tracking/next-steps.md`, _Order_) and ends when the task is done or handed off. `/start`,
  `/close`.
- **A big task is split into parts** (for the dashboard: stat cards, charts, lists), listed in its
  brief and ticked there as they're done. The user chooses whether each part gets its own session or
  they're done one after the other in the same one. With a good split the brief rarely changes later;
  if something unforeseen comes in, it's added as a part. There's one report per task: each part adds its section to
  it.
- **`tracking/current-work.md`** is the session's memory: the task, its notes, the tasks linked to
  it and the issues to fix before closing. It starts empty each session. At the close, whatever is
  still open is listed to the user, who decides what happens to each. In _Decisions_, an option that
  was tried and discarded is replaced by what was chosen.
- **Coming back after a break,** `/catch-up` sums up the task, why it's being done, the problems
  found, where it was left and what comes next. It's only as good as current-work, so that's kept up
  to date as the work goes.
- **Things found mid-work** go where `docs-guide.md` says (_Current work or next steps?_): linked to
  the task, to current-work; detached, to next-steps; detached but small, ask. Postponed problems go
  to known-issues. In a work session the last two wait in current-work, as above. `/note`.
- **Temporary files** (implementation plans, handoffs, reports, a second session's current-work, notes to
  keep a discussion out of the chat) go to `docs/temp/`, which is gitignored. They're never
  committed.
- **A task needing another session** (e.g. a screen that needs a new functionality): the current
  session writes a handoff (`docs/temp/handoff-<topic>.md`: the state of its task, what the new
  session must do, what's been discussed and decided, open questions, uncommitted files, where to
  resume) and pauses. The new session's `/start` reads it; its report (what was built, interface
  changes) lets the first session resume. `/handoff`.
- **One session at a time**, preferably: sessions share the working folder, so two running together
  would edit the same docs and one commit could pick up the other's changes. If two do run, the
  second uses `docs/temp/current-work-<topic>.md`.
- **Commits** only when the user asks, grouped by task. The pre-commit hook runs every test suite,
  and on `develop` it also bumps the version. `/commit`.
- **Pushing** always needs the user's confirmation first. Branches, commits and squash merges are
  local and don't need it.

### Branches

Some tasks are done on their own branch, so they can have many small commits while `develop` stays
clean. The orchestrator may suggest one; the user decides. Without one, the work is committed to
`develop`.

1. The orchestrator creates the branch from `develop` (`feature/<task>`) and names it in the brief.
   `/next`.
2. The work session commits only to that branch, in small commits. `/start` checks it's the current
   one.
3. The orchestrator reviews the branch; any fixes are committed to it too. `/review-session`.
4. When the user approves, it's squash-merged into `develop` as one commit (`git merge --squash`),
   whose message names the branch.
5. The branch is kept, as the detailed history. It isn't worked on again: git doesn't know a squashed
   branch was merged, so more work on the same topic starts a new one.

---

## Workflows

The user approves at the marked **gates** before the work goes on. The skills under each step help
with it or run it (`skills.md`).

### New screen

1. **Layout.** From the user's sketches, using the established components, themes and styles
   (spartan first, theme tokens, standalone components). Iterate until the user likes the baseline.
   Skills: `/screen`.
2. **Logic.** **Gate:** say which case the screen is.
   - **No specific logic** (only calls to existing endpoints): implemented right away.
   - **Specific logic**, owned by the frontend or the backend: discuss what it needs, and where and
     how it's implemented (should the backend change to accommodate it? if it stays in the frontend,
     where, and with what interface?). Implement once settled. A persistent doc only if it's a big
     functionality or changes the backend a lot; details can be worked out in `docs/temp/` to keep
     the chat clear. Backend work that's small and linked stays in this session; anything bigger
     becomes a new functionality in another session (`/handoff`).

   Skills: `/screen`, `/backend-feature`, `/handoff`, `/note`.

3. **Review and test** the screen and its functionality, running: console, behaviour, every theme,
   and the 1080p screen as well as the 4K one. Skills: `/check`.
4. **Docs.** Each new shared component already has its usage doc and test page, written when it was
   finished; check they're still true. Internal logic documented if it needs it; the progress documented. Screen decisions with no doc of their own go to the change
   history, or to `decisions.md` if someone might later question them. Skills: `/docs-check`,
   `/close`.
5. **Commit.** Skills: `/commit`.

### New component

For the component library: a component built on its own, before the page or modal that will use it.

1. **Review the sketch.** **Gate:** with the user, keep it, change it or drop it, piece by piece. A piece with no
   sketch isn't built: ask for one, or leave it for the page that holds it.
   What's already built takes precedence, though it can be revisited. Agree its inputs, its events,
   what the sketch leaves open (empty, long names, what's clickable) and which variants to try.
   Skills: `/screen`.
2. **Variants.** Build it with made-up data on its `/test/<area>` page, in several variants (_Rules of
   thumb_). **Gate:** the user picks one, or several.
3. **Finish it.** Delete the discarded variants. Tests, usage doc with its pitfalls, and the test page
   with every variant kept, in every theme. The doc goes before the final check: saying how it behaves finds
   bugs. Skills: `/check`.

It only receives data and emits events: the calls to the backend belong to the page or modal that
uses it. If it needs something the backend doesn't have, that's agreed in step 1, and it stays in the
session if it's small. Skills: `/backend-feature`, `/handoff`.

### New functionality

The user makes every decision. Claude expands on their ideas, checks them against the code, proposes
solutions, and raises the issues and edge cases they may have missed.

1. **Spec.** A doc for the change: the issue, the discussion, decisions taken and pending, options
   considered and their reasons, an overview of the implementation. No code is changed until the plan
   is agreed, unless the user asks for a specific change. Created in `functional/<area>/`
   with a status line (_Draft_, _Agreed_, _Implemented_, _Superseded_). Skills: `/spec`.
2. **Discuss** until every issue is closed, recording the issues found and their solutions in the
   spec. Something can be left for later, but only if the user decides so. **Gate:** the user agrees
   the spec is closed (status _Agreed_). The decisions worth explaining then get their entry in
   `decisions.md`. Skills: `/spec`.
3. **Plan.** The implementation plan in a temporary file (`docs/temp/<feature>-plan.md`): which files
   change and how. The spec gets an overview of it: which parts of the app change and how. A plan
   spanning several sessions survives between them; each `/start` picks up the next unchecked step.
   **Gate:** the user reviews the plan. Skills: `/write-plan`.
4. **Execute** the plan. An agreed decision isn't changed along the way: if it looks wrong, raise it
   before writing the alternative, not after. Skills: `/backend-feature`, `/screen`, `/note`.
5. **Test** with the automatic tests and by running the app (`npm run start:sandbox`). Then give the
   user the steps to test it by hand, and the list of the files worth reviewing. Skills:
   `/check`.
6. **Refine:** fix the issues found and the things that turned out less clean than planned. Every
   change is reflected in the spec, and the reference docs are updated (`API_CONTRACT.md`,
   `technical-reference.md`, `rules.md`, `rules-enforcement.md`…). Skills: `/check`, `/docs-check`.
7. **Decide what happens to the spec.** Usually kept (status _Implemented_), maybe moved to a more
   specific folder (`functional/backend/entities/`, `functional/backend/summaries/`…); dropped, case
   by case, when it isn't worth keeping. The plan file is deleted.
8. **Record** the progress in the change history. Skills: `/close`.
9. **Commit**, once everything is settled. Skills: `/commit`.

### Rework

1. **A doc** to hold the discussion. Skills: `/spec`.
2. **Analyse the problem:**
   - how it works today;
   - what the problem is: what need the current solution doesn't meet, or how it fails.

   The analysis is worth keeping after the rework, as a record (e.g.
   `functional/backend/period-summaries.md`). Skills: `/spec`.

3. **Propose a solution** and iterate on it (as step 2 of a new functionality, with its gate).
   Skills: `/spec`.
4. **Steps 3–9 of a new functionality.**

### Backlog

Small fixes from `tracking/known-issues.md` and _Work queued_: pick a few, fix, `/check`; the change
history gets a line ("fixed a few small issues to reduce the backlog"). Skills: `/start`, `/check`,
`/close`, `/commit`.

---

## Rules of thumb

- **The design is the author's.** Screens start from the author's sketches, not the AI's.
- **spartan/ui first.** Before hand-building a component, check whether spartan has it or a building
  block for it. Its helm files (`angular/src/app/shared/ui/`) are ours and carry the theme;
  components are added only when a screen or a component of the library needs them.
- **Try variants before choosing a look.** For each frontend component, build a few variants (layout, density, what's
  shown, emphasis) or make it adjustable through inputs, with controls on its test page, so the user
  can see them side by side and in different settings. They pick one, or keep several: a variant that
  stays is an input, or its own component if it's built very differently, and the usage doc says when
  to use each. The rest are deleted: only the final version is committed. How many depends on the component: a small one may need none.
- **Reuse only when asked.** The Claude Design prototype (`claude_design/`) and the old frontend
  (`angular_old/`) are ported piece by piece, only on request, never bulk-copied. Check
  `tracking/known-issues.md`, _Deprecated (angular_old)_ (`KI-22`), before copying from the old
  frontend.
- **Agree before building.** Terminology, rules and interfaces are discussed and written down first,
  and implemented after review. Terms in code, docs and conversation mean what the docs say.
- **Design file as the visual source of truth.** Looks are settled in the Claude Design style guide
  (`functional/frontend/claude-design-style-guide/`), then copied to `angular/src/tailwind.css` as
  tokens. Components use roles and `type-*` utilities, never raw values;
  `functional/frontend/style-guide.md` says the same in text.
- **Dev-only test pages.** Each shared area gets a page under `/test/<area>` (e.g. `/test/overlays`)
  to try every variant and behaviour, in every theme.
- **Tests with the code.** Jest per backend service, Vitest in the renderer; the pre-commit hook runs
  them all, so nothing is committed with failing tests. A bug's test is seen failing before the fix.
- **Agreed decisions stay agreed.** If one turns out questionable while building, stop and say so
  before changing it. Small mechanical differences are fine; anything a reviewer would call a design
  change isn't.
- **Look up the decisions before working something out.** Before building a calculation, search `decisions.md`
  for what it's about (budget, anomalous…). When the spec and the code disagree, ask the user which one is right.
- **Docs travel with the code.** A change isn't finished until the docs that describe it match it, in
  the same commit; `/commit` checks it first. When something is renamed, search `docs/` for the old name right then. Each shared area has a usage doc (how to write one, pitfalls); rules
  go to the area's doc, decisions worth explaining to `decisions.md`; everything else where
  `docs-guide.md` says.
- **Periodic audits.** Every few features, a review of the whole project: bugs, bad practices, dead
  code, inconsistencies, redundancy and gaps, by severity. `/audit`.

---

## Earlier phases

How the project was built before these workflows (2026-12-09). The day-by-day record is in
`tracking/change_history.md`.

### Backend (April – July 2026)

Goal: a complete, tested domain behind the IPC boundary, before investing in the real frontend.

1. **Plan and spec first.** The features and their order lived in a development plan and a unified
   spec (_Especificación unificada_) in the author's notes vault, by version (v0.1, v0.2…). Features
   with non-obvious rules got their own spec, written before the code, with the use cases, the
   options considered, the options discarded and why (e.g.
   `functional/backend/CompoundMovement-spec.md`). Decisions taken while implementing were numbered
   and recorded (compound movements: D1–D16).
2. **One feature at a time, through every layer.** Shared types and domain classes (`shared/`) →
   schema → repository → service with its validation (`AppErrorCode`) → IPC handler and preload.
   Each feature also got a simple screen in the old frontend (now `angular_old/`), only to exercise
   it.
3. **Tests with the code.** Jest tests per service (unit tests with mocks, integration tests against
   a temporary SQLite database). The Husky pre-commit hook runs every test suite, so nothing is
   committed with failing tests.
4. **Periodic audits.** Every few features, a review of the whole project against the plan: bugs,
   bad practices, dead code, inconsistencies, redundancy and gaps, classified by severity
   (Critical/High/Medium/Low). Fixes were planned in phases and executed in order; deferred findings
   went to the next steps.
5. **Record as you go.** Each session's changes and decisions went into the change history, with
   what was left over as next steps and known issues.
6. **Close with reference docs.** When the backend was declared functionally complete (2026-07-10),
   its state was written down as the reference for the frontend:
   `functional/backend/functional-overview.md` (what exists and its rules),
   `functional/backend/technical-reference.md` (internals) and `functional/backend/API_CONTRACT.md`
   (every IPC method).

Backend changes after that point are small and driven by the frontend's needs (e.g. skipping a
periodic's month, editing the default envelope's budget), and they update those three docs.

### Frontend (September – December 2026)

Goal: a frontend whose design belongs to the author, built from reusable pieces, consistent by
construction.

**Building a screen** (agreed on 2026-09-30):

1. **Pick one screen.** The first was the main dashboard.
2. **The author sketches it**, by hand: the layout and each component.
3. **Build each component standalone** in `angular/`, following the structure in the docs.
4. **Assemble the screen** from those components.

**Building a service:** close to the backend's way. The project's needs were discussed first; the
interface (methods, parameters, results, rules) was then agreed and refined over several rounds;
implementation started only once every gap was closed and the interface had been reviewed and
understood. `NotificationService` was built this way (`functional/frontend/overlays.md`,
`functional/frontend/notification-service.md`).

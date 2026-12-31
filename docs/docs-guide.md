# Docs guide

What each doc is for, what it holds and what it doesn't. Check it before writing to a doc, so each
one stays true to its purpose and content doesn't get mixed between them. Each doc also states its
own purpose and rules at the top; this guide gathers them in one place, for people and for Claude.
When a definition changes, update it here and in the doc's own header.

The short version, in [README.md](README.md)'s documentation table.

---

## Where does it go?

| You have…                                                     | It goes to                                    |
| ------------------------------------------------------------- | --------------------------------------------- |
| A bug, gap or issue to fix **this session**                   | `tracking/current-work.md`                    |
| A task **linked to the current one** (or agreed for it)       | `tracking/current-work.md`                    |
| A bug, gap or issue whose fix is **postponed**                | `tracking/known-issues.md` (with a `KI-n` id) |
| A task **detached** from the current one, for later           | `tracking/next-steps.md`                      |
| A decision someone might later question, and why              | `decisions.md` (with a `DEC-n` id)            |
| A decision still to be taken                                  | `tracking/next-steps.md`, _Decisions pending_ |
| What was done, and how it came about                          | `tracking/change_history.md`                  |
| How something works or how to use it (once its design closes) | `functional/` (the area's doc)                |
| A pitfall of a shared area                                    | that area's usage doc in `functional/`        |
| A plan, a handoff, a report, notes for a discussion           | `temp/` (gitignored)                          |
| How we work                                                   | `methodology.md`                              |
| A skill, what it's for and when it runs                       | `skills.md`                                   |
| A standing instruction for Claude                             | `CLAUDE.md`                                   |
| A rule or pitfall for Claude, in one side of the app          | `electron/CLAUDE.md` or `angular/CLAUDE.md`   |
| Project structure, stack, scripts, setup                      | `README.md`                                   |

### Current work or next steps?

The line between the two is the current task's context, not when the work happens.

- **Linked to the current task** (it only makes sense with what we're doing, or the task needs it):
  `current-work.md`, even if it has to wait for a few other steps first. Example: while enforcing the
  rules, creation dates for accounts and envelopes. Many rules describe them, and the change is minor
  (a few attributes, endpoints and checks).
- **Detached from it**, or something for after the current task is sorted: `next-steps.md`. Example:
  while enforcing the rules, the period summaries rework. It will change a few of the summaries'
  rules, but it's a different problem.
- **Detached but small** (it wouldn't need a session of its own): ask the user whether to take it up
  in this session, reminding them of this distinction. If yes, `current-work.md`; if not,
  `next-steps.md`. Example: while enforcing the rules, deleting an envelope by merging it into
  another (more or less one endpoint).

### Who writes to next-steps and known-issues?

The orchestrator session (`methodology.md`, _Sessions_). In a work session, anything meant for either
goes to `current-work.md` first, under _For next-steps_ or _For known-issues_. It's passed on in the
session's report; the user decides each item in the review, and the orchestrator adds what was
approved. The same if the user asks a work session to "add it to next steps", unless they insist on the
real one (`methodology.md`, _Orchestrator and work sessions_).

---

## Project docs (`docs/`)

### `README.md`

**Purpose:** the project's welcome page. What the project is about, its structure, its main
functionalities and entities, the technologies in use, setup, scripts, testing, quality, workflows,
build and conventions. Holds the table of every doc.

### `CLAUDE.md` (project root)

**Purpose:** instructions for Claude: project context, the session types, rules, the user's standing
requests and how to talk with them. It's in the project root, not in `docs/`, so every session opened
there loads it from the start.

- **Short** (under 200 lines): the longer it is, the less it's followed. Nothing that can be found by
  reading the code, no procedures (those are skills).
- **Something that must never happen** is better as a permission rule or a hook than as a line here
  (e.g. `.claude/settings.json` asks before every `git push`).

### `electron/CLAUDE.md`, `angular/CLAUDE.md`

**Purpose:** what to know before working on each side: its rules, its pitfalls, what to keep up to
date, and which doc to read. Loaded only when a file in that folder is read or edited, so the root one
stays short.

- They point to the docs rather than repeat them.
- Only these two for now. One is split into deeper folders only if it gets too long or a rule keeps
  being missed.

### `methodology.md`

**Purpose:** how we work: sessions, the workflow for each kind of task (new screen, new
functionality, rework, backlog) with the skills for each step, the rules of thumb, and the earlier
phases as a record.

### `docs-guide.md`

This file. **Purpose:** the definitions of the docs, in one place.

### `decisions.md`

**Purpose:** why things are the way they are: the decisions that took some weighing, with their
reasons and the alternatives. In one place and with an id (`DEC-n`), so the other docs can cite it
instead of repeating the reasons.

- **What goes in:** there was a reasonable alternative, it was weighed, and someone might later ask
  "why not the other way?" or undo it without knowing. What's obvious or easily worked out doesn't,
  unless there's a deeper reason behind it. When in doubt, leave it out or ask.
- **_Main_ or _Minor_:** an entry of its own if the reasons or the alternatives need explaining; a row
  in the _Minor_ table if the reason fits in a line.
- **When:** while a decision is being worked on, it's in the task's spec or in `current-work.md`. It's
  added here once it's firm: when the spec is agreed, or in the review of the session
  (`/review-session`).
- **Entries aren't rewritten** when a decision changes: a new one supersedes it. Ids aren't reused.
- **The rest of the docs** say what's true now, with the id: "an envelope in use can't be deleted
  (`DEC-23`)".

### `skills.md`

**Purpose:** the project's skills at a glance: what each is for, when it runs and who starts it. To
know what exists and spot gaps a new skill could fill.

---

## `functional/`

**Purpose:** what the app offers and how exactly it works: entities and their rules, the IPC API,
and the services or pieces with non-trivial logic, plus usage docs for shared areas (how to write
one, pitfalls). When a new functionality's definition is closed, it gets a doc here.

Sorted by where the logic lives:

- `backend/`: the domain, the IPC API, the rules and their enforcement, period summaries, compound
  movements.
- `frontend/`: overlays, notifications, modals, tooltips and popovers, the dashboard's cards, movements,
  charts, the style guide and its design file.
- `shared/`: what spans both sides: the request flow, error handling, logging.

**When to add a doc:** when a spec is created, or when a shared area needs a usage doc. Otherwise,
add to the one that already covers it. **Subfolders** only once a folder gets hard to scan.

---

## `temp/`

**Purpose:** temporary files: implementation plans, handoffs and closing reports between sessions, a
second session's current-work, notes that keep a long discussion out of the chat.

- **Gitignored, never committed.** A file is deleted when its work is done (a plan, once executed; a
  brief and its report, once the orchestrator has reviewed the work).

---

## `tracking/`

What was done, what's being done, and what's left.

### `change_history.md`

**Purpose:** a more detailed history than the commits: what was done, when and how it came about, the
decisions included. In the long run, a diary for writing the report: it gives the timeline.

- **In Spanish**, since the report is.
- **One entry per unit of work or task**, more or less (ideally one per day of work, which isn't
  viable). Not one per commit.
- **Anything that took back and forth or decisions is recorded**, citing the decisions by id: their
  full reasons and alternatives are in `decisions.md`. Minor work gets a line or nothing ("fixed a
  few small issues to reduce the backlog before the next step").
- **Append-only.** Older entries are never modified.

### `before_report/`

**Purpose:** notes on how the project was set up, and other apps and resources to use as a reference
for visual components. Useful for inspiration and for some sections of the report: check it before
writing the report.

### `current-work.md`

**Purpose:** an explicit, user-accessible memory of the task being worked on in the current session:
its details, the tasks linked to it (even those that wait for a few other steps), and the issues
found during it that are to be fixed before the session closes.

- **Ephemeral and gitignored.** Starts each session empty (only its header).
- Holds a summary of the task, notes and comments on it, the tasks linked to it, and the gaps, bugs
  and small issues found during the session that we mean to address in it. A detached task goes here
  only if the user agrees to take it up this session (_Current work or next steps?_ above).
- **Closing a session:** what's left of the task is listed to the user, who decides each item. What's meant
  for `known-issues.md`, `next-steps.md` or `decisions.md` goes to the report, to be decided in the
  review.
- _Decisions_ holds what's decided along the way until it's in the doc it belongs to; `/close` checks
  that none is left behind.
- _For next-steps_, _For known-issues_ and _For decisions_ hold what's meant for those docs until the
  review. Added
  only when there's something to put in them.
- The user may edit it too: it's a reference that survives the conversation, so deferred tasks
  aren't lost.

### `known-issues.md`

**Purpose:** a record of the issues, bugs, gaps and problems found but whose fix was postponed. Some
will be fixed eventually; some are accepted as mostly harmless and won't be.

- Each entry gets an id (`KI-n`) for reference: a new entry takes the next number; ids aren't reused
  or renumbered.
- **A fixed issue is removed**, so the file doesn't bloat, unless the user says otherwise. If it
  explains a decision someone might undo, that goes to `decisions.md`.

### `next-steps.md`

**Purpose:** the next steps: tasks to be done once the current task is complete. With one session
per task, what the next sessions will work on.

- **_Order_ is the main section:** what to do after the current task, in order. Each item is
  expanded below it: a brief explanation and a link when it has its own doc (e.g. the period
  summaries rework); explained in full when it doesn't. Iterative, generic items ("reduce the
  backlog") don't need a detailed entry.
- **Detached from the current task.** What's linked to the current task goes to `current-work.md`
  (_Current work or next steps?_ above).
- **Optional metrics**, set by the user only (left out when not given): _priority_ (how important
  it is), _impact_ (how much it changes the app), _scale_ (the size of the work: a simple fix, a
  feature, a rework).
- **Not bugs, gaps or issues:** those go to `known-issues.md`. A generic "reduce the backlog" or "bug
  fixes" entry stands in for them. If the user asks for one to go here, remind them of the purpose
  of `known-issues.md`, `next-steps.md` and `current-work.md`; if they still want it here, do it.
- **_Decisions pending_** holds the ones still to be taken. Once taken, they leave: the ones worth
  explaining go to `decisions.md`.

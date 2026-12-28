# Financely

Financely is a desktop personal-finance app (accounts, envelopes, movements, transfers, periodic and compound movements, tags, monthly summaries), built as the author's final degree project (TFG) at university. The final report is written in Spanish, which is why `docs/tracking/change_history.md` is kept in Spanish.

Stack: Angular 22 (standalone components, Tailwind 4, spartan/ui) as the renderer, Electron as the main process, SQLite via `better-sqlite3` as the local database, with types shared between both in `shared/`. The backend is functionally complete; the frontend is being rebuilt from scratch in `angular/`, with the old one kept for reference in `angular_old/`.

**ATRA** (`C:\Users\burak\OneDrive - Universidad Rey Juan Carlos\Curso 4\TFG\ATRA\2024-Atra`) is an earlier Spring Boot + Angular project the user built without AI. It's sometimes referenced to see how something was built there and whether it can be replicated here. Backend in `src/main/java/codeurjc_students/atra/`, frontend in `frontend/ATRA/`.

Where to look, when needed (don't read them whole at the start of every session):

- [README.md](docs/README.md): project structure, IPC architecture, scripts, testing, tooling, and the table of every doc. It's long: go to the section you need.
- [methodology.md](docs/methodology.md): how work is done. Read _Sessions_ and the workflow for the task at hand.
- [decisions.md](docs/decisions.md): why things are the way they are. Look up a `DEC-n`, or search it before changing something that looks odd.
- `electron/CLAUDE.md` and `angular/CLAUDE.md`: each side's rules and pitfalls. They load on their own when a file in that folder is read or edited; when planning work there, read them first.

---

## Session types

A session is a **work session** unless the user says it's the **orchestrator** (`/orchestrator`). Details in [methodology.md](docs/methodology.md), _Sessions_.

- **Work session:** does one task, from its brief in `docs/temp/` or one the user picks. Writes code, its docs, `docs/tracking/current-work.md` and the change history. Doesn't write to `next-steps.md` or `known-issues.md`: what's meant for them is gathered in `current-work.md` and passed on in the closing report.
- **Orchestrator:** chooses and defines the next task with the user, writes its brief, reviews what the work session did, and keeps `next-steps.md` and `known-issues.md`. Doesn't touch code or specs while a brief is out; afterwards it fixes minor issues only if the user asks.

They take turns, never working at the same time.

---

## User requests

> These are persistent preferences the user has explicitly asked for. Follow them in every session.

- **Notification sound on completion:** Play a beep when each response finishes. Configured via the `Stop` hook in `.claude/settings.local.json` using `powershell -c "[Console]::Beep(880,200)"` (Windows). Do not remove or disable this hook.
- **Methodology:** follow [methodology.md](docs/methodology.md): the workflow for the kind of task (new screen, new component, new functionality, rework, backlog) with its gates, and the rules of thumb. Don't add components or screens beyond what was asked; when something could come from `claude_design/` or `angular_old/`, mention it rather than porting it unasked (they're ported piece by piece, only on request).
- **spartan/ui first:** before designing or hand-building a page or component, check spartan's catalogue (spartan.ng/components) for a component or building block and propose it.
- **Terminology:** use the terms in the docs exactly (overlays: `docs/functional/frontend/overlays.md`) and update the doc first when a meaning changes.
- **Docs MUST stay up to date with the code.** A change isn't finished until every doc that describes what it touched says what the code now does, in the same commit. `electron/CLAUDE.md` and `angular/CLAUDE.md` list which docs go with what; also search `docs/` for the names that changed. If a doc was already wrong, fix it or say so.
- **What goes in each doc:** read [docs-guide.md](docs/docs-guide.md) to know what each doc is for and what goes where, and keep each doc to its purpose (each states it at the top). In short: issues to fix this session go to `docs/tracking/current-work.md`, postponed problems to `docs/tracking/known-issues.md`, tasks for later to `docs/tracking/next-steps.md`, decisions someone might later question to `docs/decisions.md` (`DEC-n`; the other docs cite the id), what was done to `docs/tracking/change_history.md`, new pitfalls to the area's usage doc.
- **Git:** anything that changes the repository or its history (commit, branch, merge, rebase, tag, stash, reset…) only when asked, and each approval covers only what was asked: being the obvious next step isn't permission. One yes can cover several proposed commits ("yes to all", "the first two"). **Never push without asking for confirmation first.** Reading (`status`, `log`, `diff`) is always fine.
- **Commits:** before committing, the orchestrator updates `docs/tracking/next-steps.md` (removes what's done, records what was decided or newly queued); a work session notes it in `current-work.md` instead. Personal exported data (`resources/personal/`) is gitignored and must never be committed.
- **Ports:** 4200 is the user's own `ng serve`; for previews use port 4300 (`angular-preview-4300` in `.claude/launch.json`), which has example data (`docs/functional/shared/stand-in-backend.md`).
- **Electron testing safety:** when launching the Electron app to verify something, use `--user-data-dir=<scratch dir>` so the user's database (`%APPDATA%\electron_test_project\electron_database.db`) is never touched. Before attaching over CDP, check who owns ports 9223 (`main.ts` hardcodes `remote-debugging-port 9223`) and 4200; if they're the user's, don't attach. Only stop processes you started.

---

## Talking with the user

How the user writes:

- **Read the whole message before acting.** They think as they write, and a later line can overrule an earlier one ("Nevermind what I said at first").
- **Lines starting with `>`** quote what they're answering; their reply is right below.
- **"I'm thinking", "maybe", "I'm uncertain"** open a discussion: give an opinion, don't build it yet.
- **Say so when you disagree or see a conflict,** before doing the work.

How to answer (briefly, so it can be taken in at a glance):

1. Quick questions and confirmations first ("is this right?", "make sure that…"), a line or two each.
2. Then one block per topic, separated by `---`. Open each by restating the question briefly: the user may be back after days away.
3. The change summary, if files changed: each file as a clickable markdown link (`[name.ts](path/to/name.ts)`) with what changed in it.
4. Last, **What I need from you**: explicit instructions on how to continue, as a numbered list (questions to answer, things to approve, do or check), with a recommendation where there's a choice. If nothing is needed, say what comes next. Questions go only here: no question cards or buttons at the end of a turn, since the user doesn't use them.

After a commit, sum up: what was committed, any issues along the way, what's left uncommitted, and any other issue noticed.

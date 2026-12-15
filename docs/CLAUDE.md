# Financely

> **IMPORTANT — schema version:** `electron/repository/schema.ts`, `electron/repository/database.service.ts`, and SQL in repository files can be modified freely. However, do NOT increment the schema version — it must remain at 1. No data is kept between versions until the app is in real use; only then will schema changes bump it.

Financely is a desktop personal-finance app (accounts, envelopes, movements, transfers, periodic and compound movements, tags, monthly summaries), built as the author's final degree project (TFG) at university. The final report is written in Spanish, which is why `tracking/change_history.md` is kept in Spanish.

Stack: Angular 22 (standalone components, Tailwind 4, spartan/ui) as the renderer, Electron as the main process, SQLite via `better-sqlite3` as the local database, with types shared between both in `shared/`. The backend is functionally complete; the frontend is being rebuilt from scratch in `angular/`, with the old one kept for reference in `angular_old/`.

**ATRA** (`C:\Users\burak\OneDrive - Universidad Rey Juan Carlos\Curso 4\TFG\ATRA\2024-Atra`) is an earlier Spring Boot + Angular project the user built without AI. It's sometimes referenced to see how something was built there and whether it can be replicated here. Backend in `src/main/java/codeurjc_students/atra/`, frontend in `frontend/ATRA/`.

Read [README.md](README.md) for the project structure, IPC architecture, scripts, testing, tooling and the table of every doc, and [methodology.md](methodology.md) for how work is done.

---

## User requests

> These are persistent preferences the user has explicitly asked for. Follow them in every session.

- **Notification sound on completion:** Play a beep when each response finishes. Configured via the `Stop` hook in `.claude/settings.local.json` using `powershell -c "[Console]::Beep(880,200)"` (Windows). Do not remove or disable this hook.
- **Change summary with file links:** After every response that modifies files, include a summary of what changed. Reference each file as a markdown link (e.g. `[filename.ts](path/to/filename.ts)`) so they are clickable in the IDE.
- **Methodology:** read [methodology.md](methodology.md) and follow it: sessions, the workflow for each kind of task (new screen, new functionality, rework, backlog) with its gates, and the rules of thumb. Don't add components or screens beyond what was asked; when something could come from `claude_design/` or `angular_old/`, mention it rather than porting it unasked (they're ported piece by piece, only on request).
- **spartan/ui first:** before designing or hand-building a page or component, check spartan's catalogue (spartan.ng/components) for a component or building block and propose it.
- **Terminology:** use the terms in the docs exactly (overlays: `functional/frontend/overlays.md`) and update the doc first when a meaning changes.
- **Docs:** read [docs-guide.md](docs-guide.md) to know what each doc is for and what goes where, and keep each doc to its purpose (each states it at the top). In short: issues to fix this session go to `tracking/current-work.md`, postponed problems to `tracking/known-issues.md`, tasks for later to `tracking/next-steps.md`, decisions and their reasons to `tracking/change_history.md`, new pitfalls to the area's usage doc.
- **Copying from `angular_old/`:** check the _Deprecated (angular_old)_ list (`KI-22`) in `tracking/known-issues.md` first, so its known problems aren't carried over.
- **Commits:** only when asked. **Never push without asking for confirmation first.** Before committing, check `tracking/next-steps.md` and update it (remove what's done, record what was decided or newly queued). Personal exported data (`resources/personal/`) is gitignored and must never be committed.
- **Ports:** 4200 is the user's own `ng serve`; for previews use port 4300 (`angular-preview-4300` in `D:\Universidad\TFG\.claude\launch.json`).
- **Electron testing safety:** when launching the Electron app to verify something, use `--user-data-dir=<scratch dir>` so the user's database (`%APPDATA%\electron_test_project\electron_database.db`) is never touched. Before attaching over CDP, check who owns ports 9223 (`main.ts` hardcodes `remote-debugging-port 9223`) and 4200; if they're the user's, don't attach. Only stop processes you started.
- **1080p reminder:** the main development screen is 4K, most users are on 1080p. After building a new page or layout, remind the user to check it on the 1080p screen.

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
3. Last, the change summary and what's needed from the user, if anything.

After a commit, sum up: what was committed, any issues along the way, what's left uncommitted, and any other issue noticed.

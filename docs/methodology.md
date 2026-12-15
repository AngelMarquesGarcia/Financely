# Methodology

How Financely is built. The backend phase (April–July 2026) and the frontend phase (from late
September 2026) were run differently; both are recorded here. The day-by-day record is in
`tracking/change_history.md`.

---

## Backend (April – July 2026)

Goal: a complete, tested domain behind the IPC boundary, before investing in the real frontend.

1. **Plan and spec first.** The features and their order lived in a development plan and a unified
   spec (_Especificación unificada_) in the author's notes vault, by version (v0.1, v0.2…). Features
   with non-obvious rules got their own spec, written before the code, with the use cases, the
   options considered, the options discarded and why (e.g. `functional/backend/CompoundMovement-spec.md`).
   Decisions taken while implementing were numbered and recorded (compound movements: D1–D16).
2. **One feature at a time, through every layer.** Shared types and domain classes (`shared/`) →
   schema → repository → service with its validation (`AppErrorCode`) → IPC handler and preload.
   Each feature also got a simple screen in the old frontend (now `angular_old/`), only to exercise it.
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
   its state was written down as the reference for the frontend: `functional/backend/functional-overview.md`
   (what exists and its rules), `functional/backend/technical-reference.md` (internals) and
   `functional/backend/API_CONTRACT.md` (every IPC method).

Backend changes after that point are small and driven by the frontend's needs (e.g. skipping a
periodic's month, editing the default envelope's budget), and they update those three docs.

---

## Frontend (from September 2026)

Goal: a frontend whose design belongs to the author, built from reusable pieces, consistent by
construction.

### Building a screen

Agreed on 2026-09-30.

1. **Pick one screen.** The first was the main dashboard.
2. **The author sketches it**, by hand: the layout and each component. The design must be the
   author's, not the AI's.
3. **Build each component standalone** in `angular/`, following the structure in the docs.
4. **Assemble the screen** from those components.

Existing material is reused **piece by piece, only when asked**: the Claude Design prototype
(`claude_design/`) and the old frontend (`angular_old/`). Never bulk-copied. Items in
`tracking/next-steps.md` marked _Deprecated (angular_old)_ describe known problems in the old code;
check them before copying anything from it.

### Building a service

Close to the backend's way. The project's needs are discussed first; the interface (methods,
parameters, results, rules) is then agreed and refined over several rounds; implementation starts only
once every gap is closed and the interface has been reviewed and understood. `NotificationService` was
built this way (`functional/frontend/overlays.md`, `functional/frontend/notification-service.md`).

### Rules of thumb

- **spartan/ui first.** Before hand-building a component, check whether spartan has it or a building
  block for it. Its helm files (`angular/src/app/shared/ui/`) are ours and carry the theme; components
  are added only when a screen needs them.
- **Agree before building.** For shared pieces (overlays so far), terminology, rules and API
  signatures are discussed and written down first (`functional/frontend/overlays.md`, then the usage doc), and
  implemented after review. Terms in code, docs and conversation mean what the docs say.
- **Design file as the visual source of truth.** Looks are settled in the Claude Design style guide
  (`functional/frontend/claude-design-style-guide/`), then copied to `angular/src/tailwind.css` as tokens.
  Components use roles and `type-*` utilities, never raw values; `functional/frontend/style-guide.md` says the
  same in text.
- **Dev-only test pages.** Each shared area gets a page under `/test/<area>` (e.g. `/test/overlays`)
  to try every variant and behaviour, in every theme.
- **Verify in the browser.** Changes are checked running (console errors, behaviour, every theme), and
  every new page or layout is checked on a 1080p screen as well as the 4K development screen.
- **Docs travel with the code.** Each shared area has a usage doc (how to write one, pitfalls); rules
  and decisions go to the area's doc; problems found go to `tracking/known-issues.md`; pending work to
  `tracking/next-steps.md`.
- **Commits** are made when the author asks, grouped by feature; the pre-commit hook runs every test
  suite and bumps the version.

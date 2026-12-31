# Financely

A desktop personal-finance app: accounts, envelopes (budgets), movements, transfers, periodic and compound movements, tags and monthly summaries. Built with **Angular** as the renderer, **Electron** as the main process, and **SQLite** (via `better-sqlite3`) as the local database. It is the author's final degree project (TFG).

The project started from an Angular + Electron + SQLite template. The backend is functionally complete (July 2026); the frontend is being rebuilt from scratch in `angular/` with Tailwind and spartan/ui, following `methodology.md`. The old frontend, kept for reference, is in `angular_old/`.

---

## Documentation

Project-wide docs sit in `docs/`; the rest are sorted into `functional/` (what the app offers and how
it works, by `backend/`, `frontend/` and `shared/`) and `tracking/` (what was done, what's being done
and what's left). A more detailed explanation of each doc, and of what goes where, is in
[docs-guide.md](docs-guide.md).

| Doc                          | What it has                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`                  | This file: project structure, stack, setup, scripts, IPC architecture, testing, quality, workflows, build, conventions                                        |
| `CLAUDE.md`                  | (project root) Instructions for Claude: project context, session types, rules and the user's standing requests                                                |
| `<side>/CLAUDE.md`           | (`electron/`, `angular/`) Each side's rules and pitfalls for Claude; loaded when working there                                                                |
| `methodology.md`             | How we work: sessions, workflows per kind of task with their skills, rules of thumb                                                                           |
| `docs-guide.md`              | What each doc is for, what it holds and what it doesn't; where something goes                                                                                 |
| `decisions.md`               | Why things are the way they are: the decisions that took some weighing (`DEC-n`), with their reasons and alternatives                                         |
| `skills.md`                  | The project's skills: what each is for, when it runs, who starts it                                                                                           |
| `temp/`                      | Temporary files: plans, handoffs, discussion notes (gitignored)                                                                                               |
| **functional/backend/**      |                                                                                                                                                               |
| `functional-overview.md`     | Backend domain: entities, their rules, what happens automatically, deferred features                                                                          |
| `technical-reference.md`     | Backend internals: data flow, schema, period summary engine, splits, overflow, periodic generation, compound re-attribution, CSV, invariants                  |
| `rules.md`                   | The rules: each entity's fields with their rules, then every code with its rule (the inventory); _integrity, not intent_; today's codes → new; open questions |
| `rules-enforcement.md`       | How the rules are enforced and what to watch for: set rules (the weak spot), per-code checks, SQLite behaviour and error mapping, defaults, write paths       |
| `API_CONTRACT.md`            | The IPC API: every `window.*` method with its parameters, behaviour and errors                                                                                |
| `period-summaries.md`        | How period summaries are created, kept up to date (dirty states, lazy cleaning) and deleted, with sequence diagrams, known bugs and the rework                |
| `CompoundMovement-spec.md`   | Spec for compound movements: concept, use cases, decisions, implementation (Spanish)                                                                          |
| **functional/frontend/**     |                                                                                                                                                               |
| `overlays.md`                | Overlays: components, terminology, rules and implementation                                                                                                   |
| `notification-service.md`    | `NotificationService` API: presets, Prompt builder, toasts and popups, pitfalls                                                                               |
| `modals.md`                  | How to write a modal: `BrnDialogService` plus the `<app-modal>` frame                                                                                         |
| `charts.md`                  | How to show a chart: the wrappers, TanStack's data contract, theme and pitfalls                                                                               |
| `movements.md`               | How to show and edit movements: the lists, the card, their marks, the picker, the detail and the form                                                         |
| `groups.md`                  | How to show, create and edit a group (compound movement), and add a movement to one: the detail, the form and the picker                                      |
| `periodic-movements.md`      | How to show, create and edit a periodic movement: the detail with its calendar, and the form                                                                  |
| `dashboard-cards.md`         | How to use the stat cards (big, simple, collapsible) and the envelope table                                                                                   |
| `summaries.md`               | How to show what some movements add up to: the basic summary, its title from the filters, and an envelope's month                                             |
| `selectors.md`               | How to pick a month, an envelope, several tags…, and the movement filters                                                                                     |
| `tooltips-popovers.md`       | How to write tooltips, popovers and hover cards                                                                                                               |
| `style-guide.md`             | Visual rules for the Café and Neon themes: tokens, every colour role per theme, type, spacing, shape, components, writing                                     |
| `claude-design-style-guide/` | The design file (`.dc.html`, its standalone build and `support.js`): the visual source of truth                                                               |
| **functional/shared/**       |                                                                                                                                                               |
| `communication-flow.md`      | Step by step (and as a sequence diagram), what happens when the renderer calls the backend                                                                    |
| `error-handling.md`          | How errors travel from backend to user: result shape, severity, who catches what, possible notices                                                            |
| `logging.md`                 | How the app logs: outputs, flags, format, levels, error faults, which errors get recorded, the loggers                                                        |
| `stand-in-backend.md`        | The real backend in a plain browser, with example data: how to start it, how it works, how it differs from the app                                            |
| **tracking/**                |                                                                                                                                                               |
| `change_history.md`          | History of the work: what was done, when and how it came about; one entry per unit of work, append-only (Spanish; the diary for the report)                   |
| `before_report/`             | Setup sources, similar apps and visual references: for inspiration and for writing the report                                                                 |
| `current-work.md`            | The current session's task and the issues to fix before it closes (ephemeral, gitignored)                                                                     |
| `known-issues.md`            | Bugs, gaps and problems whose fix was postponed (`KI-n`)                                                                                                      |
| `next-steps.md`              | What to do after the current task: _Order_, each step expanded, pending decisions, queued work                                                                |

---

## Project structure

The project is organized as a **parent project orchestrating two child projects** that share a folder of common types:

```
financely/
├── angular/              # Renderer (frontend, being rebuilt) — its own package.json
├── angular_old/          # Previous frontend, reference only (`npm run start:old`); to be deleted
├── claude_design/        # Claude Design prototype and handoff, reference only
├── electron/             # Main process (backend) — its own package.json
├── shared/               # Types and interfaces shared across both children
├── e2e/                  # Playwright end-to-end tests
├── CLAUDE.md             # Instructions for Claude
├── docs/                 # Documentation (see the table above)
├── resources/            # Sample data; resources/personal/ is gitignored and never committed
├── dist/                 # All compilation and packaging output (gitignored)
├── .github/workflows/    # CI/CD pipelines
├── .husky/               # Git hooks (pre-commit)
├── .vscode/              # Workspace-level debug/task configurations
├── package.json          # Parent: orchestration scripts and packaging tooling
├── electron-builder.yml
├── playwright.config.ts
├── eslint.config.mjs     # Unified ESLint flat config
├── .prettierrc
└── .prettierignore
```

The parent `package.json` contains no source code — only orchestration scripts, packaging tooling (`electron-builder`), Husky, and quality tools (ESLint, Prettier). Each child can be developed and tested in isolation.

### `angular/` — Renderer

```
angular/
├── src/
│   ├── app/
│   │   ├── core/                                 # App-wide singletons
│   │   │   ├── errors/                           # Global ErrorHandler
│   │   │   ├── logging/                          # The renderer Logger, navigation logging
│   │   │   ├── notifications/                    # NotificationService: alert/confirm/prompt dialogs, toasts, popups
│   │   │   ├── services/
│   │   │   │   ├── electron.service.ts           # RxJS wrapper over the IPC API
│   │   │   │   └── error-text.service.ts         # AppErrorCode → human-readable message
│   │   │   └── theme.ts                          # Theme and brand colour switching (data-theme)
│   │   ├── features/                             # One folder per page
│   │   │   ├── dashboard/                        # Main dashboard
│   │   │   └── test/                             # Dev-only test pages, /test/<area> (e.g. overlays/)
│   │   ├── shared/
│   │   │   ├── components/                       # Our reusable components
│   │   │   │   ├── modal/                        # <app-modal> frame (see functional/frontend/modals.md)
│   │   │   │   ├── donut-chart/, stacked-bar-chart/      # Charts, on TanStack Charts (see functional/frontend/charts.md)
│   │   │   │   ├── movement-list/, movement-compact-list/, movement-card/, movement-picker/, movement-detail/, movement-form/
│   │   │   │   ├── periodic-detail/, periodic-calendar/, periodic-form/   # See functional/frontend/periodic-movements.md
│   │   │   │   ├── compound-detail/, compound-form/, compound-picker/      # See functional/frontend/groups.md
│   │   │   │   ├── money-fields/                         # Amount and envelope fields, shared by both forms
│   │   │   │   ├── envelope-summary/, stat-card/, simple-stat-card/, collapsible-stat-card/   # See functional/frontend/dashboard-cards.md
│   │   │   │   ├── basic-summary/, period-summary/, figures-table/, amount/   # See functional/frontend/summaries.md
│   │   │   │   ├── cut-text/, tag/
│   │   │   │   ├── chart-settings/                       # The gear in a chart's header: its look options
│   │   │   │   ├── select-menu/, search-select/, multi-select/, month-select/   # Selectors (see functional/frontend/selectors.md)
│   │   │   │   ├── movement-filters/                     # Every filter for movements
│   │   │   │   └── tentative-upcoming-list/
│   │   │   ├── ui/                               # spartan/ui helm files (ours, themed): button, dialog, popover, tooltip, sonner…
│   │   │   ├── pipes/
│   │   │   │   └── money.pipe.ts                 # Formats cents → "22.50 €"
│   │   │   ├── chart-data.ts                     # Movements → totals for the charts
│   │   │   ├── chart-look.ts                     # What the charts share: look options, theme, legends
│   │   │   └── utils.ts
│   │   ├── types/
│   │   │   └── global.d.ts                       # Window augmentation typing the contextBridge surface
│   │   └── app.component.ts, app.config.ts, app.routes.ts
│   ├── testing/
│   │   └── fixtures.ts                           # Shared test fixtures
│   ├── environments/
│   ├── tailwind.css                              # Theme tokens (palettes, roles per theme): see functional/frontend/style-guide.md
│   └── vitest.setup.ts                           # Vitest environment bootstrap
├── angular.json                                  # Build outputs to ../dist/renderer
├── components.json                               # spartan CLI config
├── vitest.config.ts
├── tsconfig.json, tsconfig.app.json, tsconfig.spec.json
└── package.json
```

Angular 22, **standalone components only** (no NgModule), Tailwind 4 and spartan/ui. Component specs live next to their source (`*.spec.ts` co-located, the Angular convention). Shared test fixtures go under `src/testing/`.

**Where to put new things:**

| What                                             | Where                       |
| ------------------------------------------------ | --------------------------- |
| New feature (page/route)                         | `app/features/<name>/`      |
| App-wide singleton service                       | `app/core/services/`        |
| Reusable UI component/pipe/directive             | `app/shared/`               |
| spartan/ui component (`ng g @spartan-ng/cli:ui`) | `app/shared/ui/`            |
| Dev-only test page                               | `app/features/test/<area>/` |
| Cross-feature service (not a feature)            | `app/services/`             |
| Test mock or fixture                             | `src/testing/`              |

### `electron/` — Main process

```
electron/
├── ipc/
│   ├── channels.ts                       # IPC channel name constants
│   ├── register-handlers.ts              # Registers them all, for main.ts and the stand-in backend
│   ├── ipc-utils.ts                      # handle(): registers handlers, wraps results in IpcResult
│   ├── movements.handler.ts
│   ├── categories.handler.ts
│   ├── accounts.handler.ts
│   ├── envelopes.handler.ts
│   ├── period-summaries.handler.ts
│   ├── periodic-movements.handler.ts     # Recurring movement templates
│   ├── transfers.handler.ts              # Internal envelope-to-envelope transfers
│   ├── compound-movements.handler.ts     # Compound movements (grouping / cancelable)
│   ├── tags.handler.ts
│   ├── settings.handler.ts
│   ├── import-export.handler.ts          # CSV import/export (native dialog + fs)
│   └── database.handler.ts               # Backup/restore + drop/seed (testing)
├── repository/
│   ├── database.service.ts               # SQLite; non-destructive migrate(), dropAllTables (dev), backup/restore
│   ├── schema.ts                         # DDL (per-table schema strings)
│   ├── date-utils.ts                     # Date ↔ ISO YYYY-MM-DD conversion (TZ-stable)
│   ├── movement-repository.service.ts    # Incl. per-envelope allocation (movement_envelope table)
│   ├── category-repository.service.ts
│   ├── account-repository.service.ts
│   ├── envelope-repository.service.ts
│   ├── period-summary-repository.service.ts
│   ├── periodic-movement-repository.service.ts
│   ├── transfer-repository.service.ts
│   ├── compound-movement-repository.service.ts
│   └── tag-repository.service.ts
├── services/
│   ├── movement.service.ts               # Validation + delegates to repository
│   ├── category.service.ts
│   ├── account.service.ts
│   ├── envelope.service.ts               # Budget, savings cap (maxSavings), overflow redirect
│   ├── period-summary.service.ts         # PeriodSummary creation, recalculation, dirty-chain propagation
│   ├── basic-summary.ts                  # computeBasicSummary() — shared aggregation core
│   ├── filter-summary.service.ts         # On-the-fly FilterSummary (tags/categories/arbitrary filter)
│   ├── periodic-movement.service.ts      # Recurring templates → tentative instances
│   ├── transfer.service.ts               # Internal transfers + over-cap savings redirect
│   ├── compound-movement.service.ts      # Compound movements (D2/D6/D11/D12/D16 validations)
│   ├── compound-summary.ts               # computeCompoundAdjusted() — stats re-attribution
│   ├── tag.service.ts
│   ├── settings.service.ts               # electron-store (AppSettings)
│   ├── import-export.service.ts          # CSV movement import/export (PapaParse)
│   └── example-data.service.ts           # DEV: the example data, written through the other services
├── __tests__/                            # Jest integration tests (real better-sqlite3)
│   ├── jest.setup.ts                     # Global mock for better-sqlite3
│   ├── helpers/
│   │   ├── fixture.ts                    # The tests' own rows (not the app's example data)
│   │   └── reset-db.ts
│   ├── shared/
│   │   └── domain.test.ts                # Domain classes (getPeriods, etc.)
│   └── services/
│       ├── account.service.test.ts       # Integration: auto-envelope, DEFAULT_DELETE, cascade
│       ├── category.service.test.ts      # Integration: delete, setDefault behavior
│       ├── envelope.service.test.ts      # Integration: delete, setDefault, createAccount side effect
│       ├── movement.service.test.ts      # Integration: validation, CRUD, getAllMovements filters
│       ├── period-summary.service.test.ts
│       ├── filter-summary.service.test.ts
│       ├── periodic-movement.service.test.ts
│       ├── transfer.service.test.ts
│       ├── compound-movement.service.test.ts
│       ├── database.service.test.ts
│       ├── example-data.service.test.ts  # The example data, seeded on several dates
│       ├── import-export.service.test.ts
│       ├── settings.service.test.ts      # Unit: defaults, partial merge, persistence (electron-store mock)
│       └── tag.service.test.ts           # Integration: CRUD, addTag idempotence, junction rows
├── config/
│   ├── environment.ts
│   └── paths.ts
├── stand-in/                             # DEV: this backend on plain Node, for a browser (functional/shared/stand-in-backend.md)
├── constants.ts                          # Table name constants (tables object)
├── logging.ts                            # Logging: flags (readLogConfig), electron-log setup, the main Logger
├── log-format.ts                         # How stacks and errors (with causes) are written to the log
├── main.ts                               # Entry point of the main process
├── preload.ts                            # Bridges IPC to the renderer (contextBridge)
├── esbuild.config.mjs                    # Bundles main (app.js, plus a main.js loader that enables source maps) + preload → dist/main/
├── tsconfig.json                         # noEmit: true (type-check only)
├── tsconfig.test.json                    # tsconfig for Jest
└── package.json
```

The main process is bundled by **esbuild**, not `tsc` — TypeScript here is type-checking-only. Output goes to `dist/main/main.js` and `dist/main/preload.js`. Backend tests live under `__tests__/` (mirrored structure, Jest convention) and are not co-located.

**Where to put new things:**

| What                       | Where                                                                |
| -------------------------- | -------------------------------------------------------------------- |
| New IPC channel            | Add to `ipc/channels.ts`                                             |
| New IPC handler            | `ipc/<feature>.handler.ts`, registered in `ipc/register-handlers.ts` |
| Business logic / DB access | `services/<feature>.service.ts`                                      |
| Backend test               | `__tests__/services/<name>.test.ts` (IPC wrapper: `__tests__/ipc/`)  |
| Backend test mock          | `__tests__/mocks/`                                                   |

### `shared/` — Shared types

```
shared/
├── types.ts        # IPC wire types (plain, serializable): MovementT, CategoryT, AccountT, EnvelopeT, TagT, PeriodT, PeriodSummaryT, PeriodicMovementT, TransferT, CompoundMovementT, FilterSummaryT/FilterSummaryEntry, AccountStats, BasicSummary, AppSettings, MovementFilter, DirtyState
├── domain.ts       # Domain classes with methods: Period, Movement, PeriodSummary, PeriodicMovement, Transfer, CompoundMovement, Account, Category, Envelope, Tag — each with a static from(d: XyzT): Xyz factory
├── defaults.ts     # DEFAULT_COLOR_ORDER and DEFAULT_CATEGORY_ICONS — single source of truth for both frontend and backend
├── money.ts        # parseSignedMoney / formatSignedMoney — sign-aware money helpers (CSV import/export)
├── text.ts         # foldText — a text without case or accents, to compare it by its letters
├── interfaces.ts   # IPC contracts: Movements, Categories, Accounts, Envelopes, Tags, Settings, PeriodSummaries, PeriodicMovements, Transfers, CompoundMovements, ImportExport, Database
└── error-codes.ts  # AppErrorCode const + AppError class — backend throws, frontend resolves to text
```

Imported by both children: the renderer's `electron.service.ts` and the backend's services and handlers. Anything that crosses the IPC boundary should be typed here.

**Dual-representation pattern:** `*T` types (`MovementT`, `PeriodT`, etc.) are plain serializable DTOs — the IPC wire format. Domain classes (`Movement`, `Period`, etc. in `domain.ts`) add methods. Structured clone keeps the data (`Date`s and `Map`s included) but strips the methods, so each side rebuilds the classes where data comes in: in the backend, **handlers** receive T-types from IPC, convert via `XyzClass.from(arg)`, and call services with domain class instances (services never see wire types in their entity parameters; repositories still return plain T rows, `tracking/next-steps.md`); in the renderer, **`ElectronService`** rebuilds every entity it returns (`list.map(Xyz.from)`), so components get the classes with their methods. An edited copy keeps the methods only if rebuilt: `Xyz.from({ ...x, field })`.

**Key domain type — `PeriodSummaryT`:** a stored snapshot of financial activity for a single `(accountId, envelopeId, year, month)` combination (`null` `envelopeId` = account-level). The `month` field is **0-indexed** (JavaScript `Date.getMonth()` convention); display layers add 1. Fields include all `BasicSummary` aggregates (cash flow, income/expense totals, averages, how many movements and how many of them are income) plus: `endingBalanceCents` — a running chain where `ending_balance(P) = ending_balance(P-1) + cashFlow(P)`, anchored by the account's or envelope's `startingBalance` on the first period; `netTransfersCents` — net of the period's internal transfers, folded into the ending balance; `transfersInCents`, `transfersOutCents`, `avgTransfer…Cents`, `transferCount` and `transferInCount` — the same figures for transfers as `BasicSummary` has for movements (all 0 at account level); `budgetCents` / `maxSavingsCents` — snapshots of the envelope's budget and savings cap; `notes` — the only user-editable field; `tentative` — the period holds at least one tentative movement (display-only); `dirtyState: DirtyState` (`'CLEAN' | 'MODIFIED' | 'DIRTY'`) — `MODIFIED` triggers full recomputation of aggregates from movements; `DIRTY` propagates the ending-balance chain forward without re-reading movements. It also stores **statistics mirrors** (which never affect the balance chain): `summaryWithoutAnomalies` (aggregates excluding anomalous movements, or `null` when none), and `summaryCompoundAdjusted` / `summaryCompoundAdjustedWithoutAnomalies` (aggregates with compound-movement re-attribution applied). Multi-period (multi-month) views are assembled on the fly from stored single-month entries. The `PeriodSummary` lifecycle is automatic: created on the first movement in a period, updated on any movement change, deleted when the last movement is removed. Slices that are not a money pool (tags, categories, arbitrary filters) are computed on the fly as a `FilterSummary`, never stored.

### `e2e/` — End-to-end tests

```
e2e/
├── tests/                    # Playwright specs (*.spec.ts)
└── fixtures/                 # Shared Playwright fixtures
```

### `dist/` — Output (gitignored)

```
dist/
├── main/          # main.js + preload.js (esbuild)
├── renderer/      # Compiled Angular app (ng build)
└── build/         # Packaged installers (electron-builder)
```

---

## Tech stack

| Layer                | Tool                                                        | Version | Configured in                                           |
| -------------------- | ----------------------------------------------------------- | ------- | ------------------------------------------------------- |
| Renderer framework   | Angular (standalone)                                        | 22      | `angular/angular.json`                                  |
| Desktop runtime      | Electron                                                    | 40      | `electron/main.ts`, root `package.json`                 |
| Database             | `better-sqlite3`                                            | 12.x    | `electron/repository/database.service.ts`               |
| Native rebuild       | `@electron/rebuild`                                         | 4.x     | Run after install (see Setup)                           |
| Renderer dev server  | Angular CLI (`ng serve`)                                    | 22      | `angular/angular.json`                                  |
| Styling              | Tailwind CSS                                                | 4.x     | `angular/src/tailwind.css`                              |
| Component library    | spartan/ui (brain + helm)                                   | 1.x     | `angular/components.json`, `angular/src/app/shared/ui/` |
| Backend bundler      | esbuild                                                     | 0.25.x  | `electron/esbuild.config.mjs`                           |
| Packager             | electron-builder                                            | 26.x    | `electron-builder.yml`                                  |
| Language             | TypeScript                                                  | 6.x     | `*/tsconfig.json`                                       |
| Renderer test runner | Vitest + `@analogjs/vite-plugin-angular`                    | 4.x     | `angular/vitest.config.ts`                              |
| Backend test runner  | Jest + `ts-jest`                                            | 30.x    | `electron/package.json` (`jest` key)                    |
| E2E test runner      | Playwright                                                  | 1.x     | `playwright.config.ts`                                  |
| Linter               | ESLint flat config + `typescript-eslint` + `angular-eslint` | 10.x    | `eslint.config.mjs`                                     |
| Formatter            | Prettier                                                    | 3.x     | `.prettierrc`, `.prettierignore`                        |
| Git hooks            | Husky                                                       | 9.x     | `.husky/`                                               |
| CI/CD                | GitHub Actions                                              | —       | `.github/workflows/`                                    |

---

## Setup

```bash
# 1. Install root dependencies
npm install

# 2. Install renderer and backend dependencies
npm --prefix angular install
npm --prefix electron install

# 3. Rebuild better-sqlite3 against Electron's Node ABI
#    Required because better-sqlite3 is a native module.
npx @electron/rebuild --force
```

Husky's `prepare` script wires up Git hooks automatically on `npm install` in the root.

---

## Scripts

### Root (orchestration)

| Script                                             | What it does                                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm start`                                        | Compile Electron, then run Angular dev server + Electron in parallel                                 |
| `npm run start:old`                                | Same, with the old frontend (`angular_old/`)                                                         |
| `npm run start:local`                              | Compile both, then start Electron pointing at the local file:// build                                |
| `npm run start:electron-local`                     | Same as above but skips recompiling Electron                                                         |
| `npm run start:sandbox`                            | Like `npm start`, on a throwaway database in `sandbox/` (gitignored)                                 |
| `npm run start:browser`                            | The app in a plain browser on port 4300, with example data (`functional/shared/stand-in-backend.md`) |
| `npm run start:stand-in` / `start:angular-browser` | The two halves of `start:browser`                                                                    |
| `npm run sandbox:reset`                            | Delete `sandbox/`, so the next sandbox run starts empty                                              |
| `npm run compile`                                  | Build Angular (dev) + Electron                                                                       |
| `npm run compile:angular`                          | Only Angular dev build                                                                               |
| `npm run compile:electron`                         | Only esbuild for the main process                                                                    |
| `npm run compile-and-build`                        | `compile` + run electron-builder (installer)                                                         |
| `npm test`                                         | Run Angular unit tests + Electron unit tests                                                         |
| `npm run test:all`                                 | Above + Playwright E2E                                                                               |
| `npm run e2e`                                      | Playwright only                                                                                      |
| `npm run e2e:ui` / `e2e:debug`                     | Playwright in UI / debug mode                                                                        |
| `npm run lint`                                     | ESLint over the whole repo                                                                           |
| `npm run lint:angular` / `:electron`               | Scoped ESLint                                                                                        |
| `npm run lint:fix`                                 | ESLint with `--fix`                                                                                  |
| `npm run format` / `format:check`                  | Prettier write / check                                                                               |
| `npm run install:all`                              | `npm install` in the root, `angular/` and `electron/`                                                |
| `npm run rebuild`                                  | Rebuild `better-sqlite3` against Electron (`@electron/rebuild`)                                      |
| `npm run audit-fix:all`                            | `npm audit fix` in all three                                                                         |

### `angular/` (renderer)

| Script                  | What it does                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `npm start`             | `ng serve` on port 4200                                                             |
| `npm run start:dev`     | `ng serve -c development`                                                           |
| `npm run start:browser` | `ng serve` on port 4300 with the stand-in backend's half; run it through the root's |
| `npm run build:dev`     | Dev build → `../dist/renderer`                                                      |
| `npm run build:prod`    | Production build → `../dist/renderer`                                               |
| `npm test`              | Vitest in watch mode                                                                |
| `npm run test:run`      | Vitest one-shot                                                                     |
| `npm run test:ui`       | Vitest with the web UI                                                              |

### `electron/` (main process)

| Script                  | What it does                                           |
| ----------------------- | ------------------------------------------------------ |
| `npm run build`         | esbuild one-shot → `../dist/main`                      |
| `npm run build:watch`   | esbuild watch mode                                     |
| `npm run type-check`    | `tsc --noEmit`                                         |
| `npm start`             | `electron .`                                           |
| `npm run start:serve`   | `electron . --serve` (loads from `localhost:4200`)     |
| `npm run start:local`   | `electron . --local` (loads from `dist/renderer`)      |
| `npm run start:sandbox` | `electron . --serve --sandbox-db` (data in `sandbox/`) |
| `npm test`              | Jest one-shot                                          |
| `npm run test:watch`    | Jest watch                                             |
| `npm run test:coverage` | Jest with coverage report                              |

### Most-used commands

```bash
npm start              # full dev environment (renderer + main, with hot reload on the renderer)
npm run start:sandbox  # the same on a throwaway database (sandbox/), to try things without touching yours
npm run start:browser  # the app in a plain browser (port 4300), with example data
npm test               # all unit tests
npm run e2e            # E2E suite
npm run lint           # full repo lint
npm run format         # apply Prettier
```

---

## Electron / IPC architecture

The renderer is sandboxed: it cannot touch Node.js or the filesystem directly. All communication with the main process flows through Electron's IPC, with the **preload script** acting as the security boundary. What happens step by step during a call, with a sequence diagram, is in `functional/shared/communication-flow.md`; failures and logging in `functional/shared/error-handling.md`.

```
[ Angular component ]
        │ subscribe()
        ▼
[ ElectronService ]            angular/src/app/core/services/electron.service.ts
        │ unwraps the IpcResult envelope, returns an RxJS Observable
        ▼
[ window.movements / .categories / .accounts / .envelopes / .tags / .settings / .periodSummaries / .periodicMovements / .transfers / .compoundMovements / .importExport / .database ]   (contextBridge)
        │ ipcRenderer.invoke(Channels.X, payload)
        ▼
─────────── IPC boundary (preload.ts → main.ts) ───────────
        │ handle(Channels.X, …) → ipcMain.handle, wraps the result in IpcResult
        ▼
[ IPC handler ]                electron/ipc/<feature>.handler.ts
        │ delegates to a service
        ▼
[ Service ]                    electron/services/<feature>.service.ts
        │ validation + business logic
        ▼
[ Repository ]                 electron/repository/<feature>-repository.service.ts
        │ prepared statements
        ▼
[ DatabaseService ]            electron/repository/database.service.ts
        │ better-sqlite3 instance, migrate()
        ▼
[ SQLite (better-sqlite3) ]
```

**The role of each piece:**

- **`main.ts`** — The Electron entry point. Creates the `BrowserWindow`, registers the IPC handlers (`registerHandlers()`, `ipc/register-handlers.ts`), bootstraps the database. Decides whether to load the dev server (`http://localhost:4200`) or the packaged `index.html` (based on `--local` / `app.isPackaged`).
- **`preload.ts`** — Runs in a privileged context with access to both `ipcRenderer` and the renderer's `window`. Uses `contextBridge.exposeInMainWorld()` to publish a typed surface (`window.movements`, `window.categories`, etc.) and nothing else. The renderer cannot reach IPC any other way.
- **`ipc/channels.ts`** — Single source of truth for channel names. Both `preload.ts` and the handlers import from here, so there is no string typo class of bug.
- **`ipc/*.handler.ts`** — Bind a channel to a service function. Each handler receives `IpcMainInvokeEvent` plus the typed payload, calls the service, returns the result. Handlers should remain thin — keep logic in services.
- **`ipc/ipc-utils.ts`** — `handle(channel, fn)` is the only way to register a handler: it runs the handler in one database transaction (opt out with `{ transaction: false }`), wraps the result in an `IpcResult` envelope and turns thrown errors into `{ ok: false, code, severity, details?, reason? }` (SQLite constraint errors → the code they map to, via `repository/sqlite-errors.ts`; anything unexpected → `UNKNOWN`, logged). `validId`/`validIds` check every id argument (`ID_INVALID`). See `functional/shared/error-handling.md`.
- **`services/*.service.ts`** — Validation and business logic (delete-with-reassign, default enforcement, input validation). No Electron dependency; easy to test.
- **`repository/*.service.ts`** — SQL queries only. Services delegate all DB access here. The repository layer exposes typed methods; raw `Database` access is only needed for transactions.
- **`shared/interfaces.ts`** — Defines the IPC contract (`Movements`, `Categories`, `Accounts`, `Envelopes`, `Tags`, `Settings`…) as the renderer receives it: every method resolves to an `IpcResult<T>` envelope (`shared/ipc-result.ts`). The renderer imports these to type `window.*` (via `angular/src/app/types/global.d.ts`). Nothing checks that a handler really returns that type: it's kept in sync by hand.
- **`angular/.../core/services/error-text.service.ts`** — Turns an `AppErrorCode` into readable text. `ElectronService` unwraps every envelope (the data, or an `AppError`); callers handle errors, and `core/errors/app-error-handler.ts` catches what they don't. See `functional/shared/error-handling.md`.

**Adding a new IPC call:**

1. Add a constant to `electron/ipc/channels.ts`.
2. Add the method to the relevant interface in `shared/interfaces.ts` (or create a new one), returning `Promise<IpcResult<…>>`.
3. Expose it via `contextBridge` in `electron/preload.ts`.
4. Register a handler with `handle(channel, fn)` in `electron/ipc/<feature>.handler.ts` and call its `register…Handlers()` from `ipc/register-handlers.ts`.
5. Use it from the renderer through `ElectronService`, wrapping the call in `this.call(…)`.

---

## Testing

Three distinct test runners cover three layers. Each lives where its code lives.

### Renderer — Vitest

- **Runner**: Vitest 4 + `@analogjs/vite-plugin-angular` (compiles Angular components — resolves `templateUrl` / `styleUrl` at test time).
- **Environment**: `happy-dom`.
- **Config**: `angular/vitest.config.ts`.
- **Setup**: `angular/src/vitest.setup.ts` initializes Angular's `TestBed` with the dynamic browser platform and pulls in `@testing-library/jest-dom` matchers.
- **Convention**: tests are **co-located** alongside their source file, e.g. `app.component.spec.ts` next to `app.component.ts`.
- **Shared fixtures / mocks**: `angular/src/testing/` (`fixtures.ts`).
- **What's covered today**: `NotificationService` and the Prompt builder, the modal frame, the popover's `side`, the theme switch, `ErrorTextService`, error handling (envelope unwrap, global handler, `notifyError`), the renderer `Logger`, utils and chart data, the charts' settings and how they're saved, the dashboard's data shaping, the selectors, the movement filters and the movement picker, and a spartan wiring smoke test. Looks are checked by hand on the `/test/<area>` pages, not by tests.

Run them with:

```bash
npm --prefix angular run test       # watch mode
npm --prefix angular run test:run   # one-shot (used by CI and pre-commit)
npm --prefix angular run test:ui    # with the Vitest UI
```

### Backend — Jest

- **Runner**: Jest 30 + `ts-jest` (TypeScript transform).
- **Environment**: `node`.
- **Config**: `jest` key in `electron/package.json`.
- **Setup**: `electron/__tests__/jest.setup.ts` — mocks `better-sqlite3` globally, since the native module cannot load in unit tests.
- **Convention**: tests live under `electron/__tests__/`, mirroring the source structure (e.g. `__tests__/services/category.service.test.ts`).
- **Integration tests**: service-level tests that need a real database use `jest.unmock('better-sqlite3')` at the top of the file to override the global mock, create a temp directory via `os.tmpdir()`, mock `electron`'s `app.getPath` to return it, and call `DatabaseService.getInstance().migrate()` in both `beforeAll` and `beforeEach` to reset state. This pattern is used by `category.service.test.ts` and `envelope.service.test.ts`.
- **Random changes**: `summaries-random.test.ts` makes random changes from a seed and compares every period summary with the raw movements. A failure always repeats, and its message lists the last changes. To look further, set `RANDOM_SEED` and `RANDOM_STEPS`.
- **Mocks**: Module-level mocks for native deps (`electron`, `better-sqlite3`) belong in `jest.setup.ts`. Per-test mocks use `jest.mock()` with `@jest/globals` imports (ts-jest does not auto-inject Jest globals here — import them explicitly).

Run them with:

```bash
npm --prefix electron run test
npm --prefix electron run test:watch
npm --prefix electron run test:coverage
```

### End-to-end — Playwright

- **Runner**: Playwright 1.x (Chromium project only).
- **Config**: `playwright.config.ts`.
- **Test directory**: `e2e/tests/`.
- **Fixtures**: `e2e/fixtures/`. Custom fixtures extend `@playwright/test`'s `base` (see `app.fixture.ts`).
- **Web server**: Playwright auto-starts `npm --prefix angular run start` and waits for `http://localhost:4200` (driven by the `webServer` block in the config). E2E currently exercises the renderer in a browser, **not** the packaged Electron app. CI runs serially with retries; local runs use `reuseExistingServer`.

Run them with:

```bash
npm run e2e            # headless
npm run e2e:ui         # Playwright UI
npm run e2e:debug      # step debugger
```

### All tests at once

```bash
npm test         # renderer + backend
npm run test:all # renderer + backend + E2E
```

---

## Quality

### ESLint

`eslint.config.mjs` (flat config, ESLint 10). Three target groups, configured in this order:

1. **Backend & shared (`electron/**/_.ts`, `shared/\*\*/_.ts`)**: `typescript-eslint` recommended.
2. **Angular TypeScript (`angular/src/**/_.ts`)**: `typescript-eslint`recommended +`angular-eslint` `tsRecommended`, plus selector-style rules (component selectors are kebab-case `app-_`, directive selectors are camelCase `app\*`). Inline templates are processed via `angular.processInlineTemplates`.
3. **Angular HTML (`angular/src/**/\*.html`)**: `angular-eslint` `templateRecommended`+`templateAccessibility`.
4. **`eslint-config-prettier`** is applied last so ESLint never argues with Prettier about formatting.

Globally ignored: `dist/`, `angular/.angular/`, all `*.js` and `*.mjs`.

```bash
npm run lint           # full repo
npm run lint:angular   # angular/src only
npm run lint:electron  # electron/ only
npm run lint:fix       # auto-fix
```

### Prettier

`.prettierrc`: single quotes, trailing commas everywhere, `printWidth: 100`, LF line endings. HTML override raises width to 120. `.prettierignore` keeps build output out.

```bash
npm run format         # write
npm run format:check   # verify only (used by hooks/CI when needed)
```

---

## Workflows and Git hooks

### Husky pre-commit hook (`.husky/pre-commit`)

Runs locally before every commit:

```sh
npm --prefix angular run test:run
npm --prefix electron run test
# only on develop:
npm version patch --no-git-tag-version   # root, angular/ and electron/ get the same version
git add package.json …                   # and the lock files
```

**Every commit** runs the unit tests; only commits on `develop` bump the patch version, so a feature branch squash-merged into it counts as one patch. The bumped `package.json` is staged into the same commit, so there are no separate "chore: bump version" commits in history. The hook is installed automatically by Husky on `npm install` (root `package.json` has `"prepare": "husky"`).

When a hook step fails, the commit is aborted — fix the failing tests and try again.

Husky detects CI (`CI=true`) and disables hooks there, so the bot commits made by GitHub Actions don't trigger another bump.

### GitHub Actions

Three workflows under `.github/workflows/`:

#### 1. `on_commit_lint_test_update_patch.yml` — every push to non-main branches

Runs unit tests on every push to feature branches:

- Checkout, install root + Angular + Electron deps.
- Run Angular Vitest (`test:run`).
- Run Electron Jest.

Lightweight gate that catches breakages before they reach a PR.

#### 2. `on_pr_e2e_update_minor.yml` — every PR targeting `main`

Heavier gate that gives PRs a green stamp:

- Checkout the PR head, install deps.
- Install Playwright Chromium.
- Run E2E (`npm run e2e`).
- Run ESLint.
- `npm version minor --no-git-tag-version`.
- Commit and push the bump back to the PR branch (`chore: bump minor version [skip ci]`).

So: every PR ends with one minor bump commit. Acceptable noise — one commit per PR, rather than per push.

#### 3. `on_push_main_from_feature_build.yml` — push to `main`

Builds and releases:

- Windows runner.
- Install everything, rebuild `better-sqlite3` against Electron with `@electron/rebuild --force`.
- `npm run compile` (Angular + Electron).
- `npx electron-builder --win` (NSIS + ZIP, output in `dist/build/`).
- Read the version from `package.json` via PowerShell.
- `softprops/action-gh-release@v2` creates a GitHub Release tagged `v<version>` with the built `.exe` attached.

### Versioning model summary

| Trigger             | Action           | By          |
| ------------------- | ---------------- | ----------- |
| Commit on `develop` | Bump **patch**   | Husky       |
| PR to `main`        | Bump **minor**   | CI bot      |
| Push to `main`      | Tag + GH Release | CI workflow |

Major bumps are intentional and manual.

---

## Debugging

Three sets of VSCode configurations exist: workspace-level (`.vscode/`), renderer-level (`angular/.vscode/`), and backend-level (`electron/.vscode/`). The latter two are for when those subfolders are opened as standalone workspaces; day-to-day development uses the workspace-level configs.

The renderer exposes a Chrome DevTools remote debugging port at `9223`, opened in `main.ts` via `app.commandLine.appendSwitch('remote-debugging-port', '9223')`. All renderer debug configurations attach to that port.

### Workspace-level (`.vscode/`) — primary configs

- **`launch.json`** defines:
  - `Electron Main` — builds the main process (`predebug:electron` pre-task), then launches `dist/main/main.js` via Electron with `--serve` (loads from `localhost:4200`).
  - `Attach to Electron Renderer` — starts the Angular dev server (`predebug:angular` pre-task), then attaches Chrome to port `9223`. Runs `stop angular` on exit.
  - **Compound `Debug Full App`** — launches both simultaneously with `stopAll: true`. Note: both start in parallel, so Electron may attempt to load `localhost:4200` before Angular's dev server is ready — a manual reload in the app window resolves this.
- **`tasks.json`** defines:
  - `npm: predebug:angular` — background task running `ng serve -c development`, with a problem matcher waiting for `bundle generation complete`.
  - `stop angular` — runs `npx kill-port 4200` to release the port after a debug session.

### Renderer-level (`angular/.vscode/`)

- `launch.json` provides `ng serve electron` (Chrome attach on `9223`, starts `npm start` as pre-task) and `ng serve chrome` (launches Chrome on `9222` against `localhost:4200`). The former requires Electron to already be running with remote debugging enabled.
- `tasks.json` mirrors the background `npm: start` task and the `stop angular` cleanup.

### Backend-level (`electron/.vscode/`)

- `launch.json` provides `Electron Serve` (`--serve`, loads from dev server) and `Electron Local` (`--local`, loads from `dist/renderer`). Both build the main process first (`npm: build` pre-task) and point to `dist/main/main.js`.
- `tasks.json` is a placeholder.

---

## Build and packaging

`electron-builder.yml` packages from the project root:

- App ID: `com.financely.app`.
- Product name: `Financely`.
- ASAR enabled.
- Includes `dist/main/**`, `dist/renderer/**`, `package.json`, and `node_modules/**`.
- Output: `dist/build/`.
- Windows targets: NSIS installer + ZIP.

Run a local production build with:

```bash
npm run compile-and-build
```

CI does this automatically on every push to `main` and attaches the output to a GitHub Release.

---

## Conventions and gotchas

Project-wide only. Pitfalls specific to one area (notifications, modals, tooltips and popovers…) are in that area's usage doc under `functional/`.

- **`better-sqlite3` is a native module.** It must be rebuilt against Electron's Node ABI after any `npm install` or Electron version bump: `npx @electron/rebuild --force`. The build workflow does this automatically; locally, do it manually.
- **`better-sqlite3` is also pinned at the root** (not just in `electron/`). This is intentional — `@electron/rebuild` is run from the root and needs to find the module in the root `node_modules/`.
- **Standalone components only.** No `NgModule` declarations.
- **Tests are co-located in Angular, mirrored in Electron.** Don't mix conventions — it's the established split per ecosystem.
- **`@testing-library/angular` is currently unused** but kept in devDependencies for future test utilities.
- **The IPC `Channels` constants are the only place channel names are typed as strings.** Always import from `electron/ipc/channels.ts` instead of repeating the literal anywhere.
- **`resources/personal/` holds personal exported data.** It is gitignored and must never be committed; the samples in `resources/` stay tracked.

---

## Future concerns

Things that are not a problem today but are worth keeping in mind as the project grows.

### Multiple windows

The app currently creates a single `BrowserWindow` inline in `main.ts`. If a second window is ever needed (a settings panel, a tray popup, a splash screen, etc.), `createWindow` should be extracted into an `electron/window/` folder, with one file per window — e.g. `window/mainWindow.ts`, `window/settingsWindow.ts` — each exporting a typed `create*` function. Each window runs its own renderer process and communicates back through IPC in the same way as the main window.

### Database schema migrations

`DatabaseService.migrate()` is called once on app start. It creates all tables idempotently (`CREATE TABLE IF NOT EXISTS`), reads `schema_version` from the `meta` table, and runs only the migration blocks whose number is higher than the stored version.

**`SCHEMA_VERSION` stays at 1 and must not be changed for now** (`DEC-26`)**.** Until the app is in
real use, no data is kept from one version to the next, so schema changes are made directly in
`schema.ts`, `database.service.ts` and the repositories' SQL. Once the app holds real data, later
schema changes will bump `SCHEMA_VERSION`, add an `if (current < N)` block with the DDL, and write
the new version to `meta`; existing migration blocks are then never modified, since they have
already run on live databases.

---

## Known issues

Tracked in [tracking/known-issues.md](tracking/known-issues.md). Why things are the way they are
(e.g. why CI uses `npm install` rather than `npm ci` for `angular/`, `DEC-1`) is in
[decisions.md](decisions.md).

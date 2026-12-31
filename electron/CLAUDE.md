# Backend (`electron/`)

> Rules and pitfalls for working in this folder, on top of the root `CLAUDE.md`. Loaded when a file here is read or edited. Only what the code doesn't show; the detail is in the docs it points to. Paths are from the project root.

## Never

- **Don't bump `SCHEMA_VERSION`.** It stays at 1 until the app is in real use. `schema.ts`, `database.service.ts` and the repositories' SQL can be changed freely: there are no migrations, and a database whose tables don't match stops the app at startup, asking to delete it.

## Layers

Handler → service → repository; nothing skips a layer or goes back up (only the `db:` and `dev:` channels talk to `DatabaseService` directly).

- **`ipc/`:** thin. Registers with `handle()` (never `ipcMain.handle`), checks the ids it receives (`validId`) and that they exist (`existing`), turns wire types into domain classes, calls one service. Channel names only in `channels.ts`; a new handler file goes in `register-handlers.ts`.
- **`services/`:** the rules. Check everything they can before writing, with the code and the field (`checks.ts`), and throw `AppError`.
- **`repository/`:** all the SQL, and the Date ↔ ISO conversion (`date-utils.ts`). Re-checks the sets of rows it writes (below).

Money is whole cents everywhere.

## Before changing anything that writes

Read the entity in `docs/functional/backend/rules.md` and, in `rules-enforcement.md`, _The weak spot: set rules_ and _Writing order_.

- **Both check:** a rule goes in the service and, when SQLite can see it, in the database too (`CHECK`, trigger or index).
- **Set rules** ("allocations add up to the amount", "at least one") can't be seen by the database. Every method that writes such a set must re-check it in the same transaction, as `recheckAllocations` does. This is the easiest thing to miss.
- **Integrity, not intent:** a rule guards what would break, not what looks odd. Question any rule that's only about sense, or that's expensive to check.
- **Transactions:** `handle()` runs each request in one, so a throw undoes all of it. Async handlers can't use it (`{ transaction: false }`).

## Keep docs up to date with the code

Mandatory, in the same commit as the change:

| Changed                        | Update                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------- |
| A method that writes           | `rules-enforcement.md`, _Write paths_                                               |
| A rule or an error code        | `rules.md`; `rules-enforcement.md`, _Per code_; the text in `error-text.service.ts` |
| A channel or its parameters    | `channels.ts`, `preload.ts`, `shared/interfaces.ts`, `API_CONTRACT.md`              |
| The schema or the domain logic | `technical-reference.md`; `functional-overview.md` if what the user sees changes    |
| An entity, a field or a rule   | The example data (`services/example-data.service.ts`), so the new thing can be seen |
| The tables                     | The tests' rows (`__tests__/helpers/fixture.ts`): raw SQL that skips the services   |

## Period summaries

The engine has known bugs and a rework pending. Read `period-summaries.md` before touching it or relying on it.

## Tests

**In a plain browser:** `npm run start:browser` runs this backend on Node (`docs/functional/shared/stand-in-backend.md`). Something new used from `electron` also goes in `stand-in/electron-server.ts`.

`npm --prefix electron run test` and `npm --prefix electron run type-check`. Service tests use a real database: `better-sqlite3` is mocked globally, so start the file with `jest.unmock('better-sqlite3')`, as the existing ones do. `summaries-random.test.ts` checks every summary after random changes: if it fails, the seed and the last changes are in its message. A new kind of change that moves money goes in its `change`.

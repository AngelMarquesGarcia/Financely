---
name: backend-feature
description: The checklist for backend changes in electron/ and shared/, layer by layer, so none is missed. Use for any change that adds or alters an entity, a field, a rule, an IPC channel or a write.
argument-hint: '[change]'
---

# Backend change

What: $ARGUMENTS

Read `electron/CLAUDE.md` first: it has the rules for each layer. This is the order, and what's easy to forget. Skip the steps that don't apply, and say which.

If the change is more than small, it needs an agreed spec and plan before this (`/spec`, `/write-plan`).

1. **Rules.** Read the entity in `docs/functional/backend/rules.md`, and _Set rules_ and _Writing order_ in `rules-enforcement.md`. Write any new rule there first.
2. **Shared.** The wire type in `shared/types.ts` and the domain class in `shared/domain.ts`, with its `from()`. New error code: `shared/error-codes.ts`, with its severity.
3. **Schema** (`electron/repository/schema.ts`; the version is in `database.service.ts`). Named `CHECK`s and triggers for what SQLite can see; decide each foreign key's `ON DELETE`. `SCHEMA_VERSION` stays 1. Update the tests' rows (`__tests__/helpers/fixture.ts`), which are raw SQL, and the example data (`services/example-data.service.ts`), so the new thing can be seen.
   - **Tell the user when the tables change:** their database will no longer match, and the app will ask them to delete it.
4. **Repository.** All the SQL. If it writes a set of rows with a rule over them (sums, "at least one"), it re-checks the set in the same transaction. That's the easiest thing to miss.
5. **Service.** Check before writing, with the code and the field; throw `AppError`. Then follow what else the write affects: period summaries (`docs/functional/backend/period-summaries.md`), compounds, overflow. Edit and delete too, not only create.
6. **IPC.** `channels.ts`, the handler through `handle()` with `validId` and `existing`, `preload.ts`, `shared/interfaces.ts`.
7. **Renderer.** The method in `ElectronService`, returning domain classes, and the text of each new code in `error-text.service.ts`.
8. **Tests.** Jest against a real database: the normal case, each rule broken, and that a failure leaves nothing written. To see that the database also refuses it, write past the service.
9. **Docs,** in the same commit: the table in `electron/CLAUDE.md` says which.
10. **`/check`.**

---
name: check
description: Checks that the project still works after a change, with type checks, tests, lint and the app running. Use after changing code and before saying something is done, fixed or ready to commit.
argument-hint: '[what changed]'
---

# Check

From the project root. Run what the change can affect, not everything every time: the commit hook runs both test suites anyway.

## Automatic

| Changed     | Run                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------- |
| `electron/` | `npm --prefix electron run type-check`, `npm --prefix electron run test`                     |
| `angular/`  | `(cd angular && npx ngc -p tsconfig.app.json --noEmit)`, `npm --prefix angular run test:run` |
| `shared/`   | Both                                                                                         |
| Any code    | `npm run lint`                                                                               |
| Only docs   | Nothing here: `/docs-check`                                                                  |

- `ngc` also checks the templates, which vitest doesn't.
- One jest file: `npm --prefix electron run test -- <part of its name>`. Run it from `electron/` or with `--prefix`; from the root it doesn't find its config. Look at how many tests ran: if none matches, it still ends without an error.
- Prettier only on the files changed, never on a whole docs folder: it reformats the design's files and old entries.
- If `better-sqlite3` complains about its version, it needs `npm run rebuild`.

## Running

Tests don't show that a feature works; using it does. Use it as the user would, and try to break it.

First see which ports are taken:

```bash
netstat -ano | grep -E ":(4200|4300|4301|9223) .*LISTENING"
```

- **Almost everything:** the preview on port 4300 (`angular-preview-4300`): a plain browser with the real backend and example data, new on each start. Restart it after changing `electron/` or `shared/`. What it can't do: `docs/functional/shared/stand-in-backend.md`.
- **What needs Electron** (native dialogs, the window, startup): `npm run start:sandbox`, which uses a throwaway database. It takes 4200 (the dev server) and 9223 (remote debugging, for driving the window). **If either is taken it's the user's app:** don't attach to it or stop it. Ask them to close it, or leave this part undone and say so.
- **Never `npm start`:** it opens the user's own database.
- Stop only what you started, when you finish.

For a UI change: the console, every theme, and 1920×1080.

## Report

What was run and its result, and **what wasn't checked**. If something fails, show the failure itself. A failure that was there before the change is still reported, as such.

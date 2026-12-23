# Stand-in backend

> How to try the pages with data in a plain browser, without Electron, port 4200 or the user's
> database. Dev only. Built 2026-12-23.

## Using it

```bash
npm run start:browser
```

Then open `http://localhost:4300`. Claude's preview (`angular-preview-4300` in `.claude/launch.json`)
runs the same command.

- **It starts with the example data** (`electron/services/example-data.service.ts`), in a new database
  every time. Reloading the page keeps what you changed; stopping it throws it away.
- **A change in `angular/` reloads the page. One in `electron/` or `shared/` needs a restart** for the
  backend to have it.
- **The backend's log** is in the terminal, from `info` up.
- **To try the page with no data,** run `await database.dropAllTables()` in the DevTools console and
  reload; `await database.seedExampleData()` and another reload bring the data back.

## What it is

The real backend on plain Node: the same handlers, services, rules and SQL, so there's nothing to keep
in step with it. A hand-written copy would have to repeat every rule and the summaries' calculations.
`electron/stand-in/` only replaces what Electron provides:

| File                  | What it does                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `server.ts`           | Registers the handlers (`ipc/register-handlers.ts`, as `main.ts` does), seeds, and answers on `127.0.0.1:4301`   |
| `electron-server.ts`  | `electron` for the server: keeps the handlers by channel, gives the throwaway folder, and cancels native dialogs |
| `electron-store.ts`   | `electron-store` for the server: the settings, in memory                                                         |
| `electron-browser.ts` | `electron` for the page: the real `preload.ts` runs on it, and each call becomes a request to the server         |
| `wire.ts`             | Dates, Maps, `undefined`… as JSON and back, so both sides get the types Electron would give them                 |
| `build.mjs`           | Bundles both halves into `dist/stand-in/`, swapping those imports                                                |

The page's half is loaded by the `stand-in` configuration in `angular/angular.json`, before the app, so
`ElectronService.available` is true. The dev server passes `/stand-in` on to port 4301
(`angular/stand-in.proxy.json`).

**It can't reach the user's data:** its database is always in `financely-stand-in/`, in the system's
temporary folder, emptied on every start. **It isn't in the installed app:** only that configuration
loads it, and electron-builder doesn't package `dist/stand-in/`.

## Differences from the app

- **Backup, restore, import and export** answer as if their dialog had been cancelled.
- **The settings** are lost when it stops.
- **Several tabs share the same data,** as they share the server.
- It isn't Electron: window behaviour, the preload's isolation and the packaged build still need the app
  (`npm run start:sandbox`).

## Pitfalls

- **Using something new from `electron` in the backend:** add it to `electron-server.ts` too, or it's
  `undefined` here.
- **`better-sqlite3` is the one in `electron/node_modules`,** built for Node, as in the tests. The root's is
  built for Electron, and Node can't load it.
- **Only one at a time:** a second one stops because its ports, or the database, are in use.

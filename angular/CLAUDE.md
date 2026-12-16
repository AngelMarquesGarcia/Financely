# Frontend (`angular/`)

> Rules and pitfalls for working in this folder, on top of the root `CLAUDE.md`. Loaded when a file here is read or edited. Only what the code doesn't show; the detail is in the docs it points to. Paths are from the project root.

## Don't copy from

- **The dashboard and its components** (`features/dashboard/`, `stat-card`, `movement-list`…). They predate the style guide: raw hex values, `window.confirm`, hand-made modals and tooltips. They're waiting for their own update (`docs/tracking/next-steps.md`, _Update the dashboard_).
- **`angular_old/`,** unless the user asks. Then check its known problems first (`KI-22` in `docs/tracking/known-issues.md`).

## Styling

`docs/functional/frontend/style-guide.md` has the tokens and which role each thing uses.

- **Roles, never raw values.** Components use the role variables and utilities (`bg-dlg-bg`, `text-dlg-title`, `--brand`…) and the `type-*` utilities: no hex, and no palette colour directly, since it only exists in its own theme.
- **Write Tailwind classes out in full.** `'bg-envelope-' + n` generates nothing; use `[style.background]` with the variable.
- **Every theme.** Check Café, Neon and `paper`, the current default.

## Components

- **spartan/ui first.** `shared/ui/` holds its files; they're ours to edit and carry the theme. Add one (`ng g @spartan-ng/cli:ui`) only when a screen needs it.
- **Overlays:** the terms and rules are in `docs/functional/frontend/overlays.md`. Before writing one, read its usage doc, pitfalls included:

| To show                                        | Use                               | Doc                       |
| ---------------------------------------------- | --------------------------------- | ------------------------- |
| An alert, confirmation, prompt, toast or popup | `NotificationService`             | `notification-service.md` |
| Anything richer in a dialog                    | `<app-modal>` with `ModalImports` | `modals.md`               |
| A tooltip, popover or hover card               | spartan's, themed                 | `tooltips-popovers.md`    |

- **A new shared component** gets a usage doc with its pitfalls, and a dev test page under `/test/<area>` showing every variant.

## Data and errors

- **Only `ElectronService` touches `window.*`.** Its methods return domain classes (`X.from`), not the plain `*T` types that cross IPC.
- **A call starts when the method is called,** not on subscribe, and runs once.
- **Errors:** without an `error` callback, the global handler logs and shows them. Add one only to do something specific (`docs/functional/shared/error-handling.md`).
- **Logging:** one `new Logger('<Name>')` per class or module, never `console` (`docs/functional/shared/logging.md`).

## Keep docs up to date with the code

Mandatory, in the same commit as the change (docs in `docs/functional/frontend/` unless noted):

| Changed                                  | Update                                                        |
| ---------------------------------------- | ------------------------------------------------------------- |
| A shared component or service            | Its usage doc, pitfalls included, and its `/test/<area>` page |
| A token, role or theme                   | `style-guide.md`                                              |
| What an overlay term means, or its rules | `overlays.md`, before the code                                |
| Error handling or logging                | `docs/functional/shared/error-handling.md`, `logging.md`      |

## Checking

- `npm --prefix angular run test:run`; specs sit next to their source.
- **In a plain browser there's no backend** (`ElectronService.available` is false), so the 4300 preview shows no data. With data: `npm run start:sandbox`, if port 4200 is free.
- **After building a new page or layout, remind the user to check it at 1080p.** Their main screen is 4K; most users are on 1080p.

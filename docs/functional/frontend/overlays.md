# Overlays: components, terminology, rules and decisions

Everything about overlays: what each one is, the words we use for them, the rules they follow and the
decisions behind them. Terms used in code, docs and conversation mean exactly what this file says. If
a meaning changes, update it here first, then the code.

How to write each overlay (inputs, examples, pitfalls) is in the usage docs: `notification-service.md`,
`modals.md` and `tooltips-popovers.md`. Their look is in the design HTML (sections 05 notifications,
06 modals, 07 tooltips and popovers) and in `style-guide.md`.

Everything here is agreed unless marked otherwise: **Proposed** (suggested, pending review) ·
**Open** (known question, no answer yet).

Sections: [Components](#components) · [General terminology](#general-terminology) ·
[Rules](#rules) · [Decisions](#decisions).

---

## Components

What each overlay is. Its rules are under [Rules](#rules).

### Blocking presets (`NotificationService`)

**Blocking presets** — Alert, Confirm and Prompt: fixed layouts, configurable text only,
that block the page until answered.

**Alert** — In-app equivalent of `window.alert()`. Tells the user something while blocking
all other interaction. Fields: `title`, `text`, `buttonText` (default "Ok"). No × in the header.
Dismissed by the button, by clicking the backdrop and by Esc. `dismissible` (default true)
turns backdrop and Esc off per call.

**Confirm** — In-app equivalent of `window.confirm()`. Fields: `title`, `text`,
`confirmText`, `cancelText`. No × in the header. Same dismissal options as Alert; backdrop and Esc
count as cancel. Opens with Confirm focused (see **Default focus**). Outcomes: confirmed / cancelled.
a `destructive` flag (red confirm button) for deletions; a destructive Confirm opens with
Cancel focused, so Enter can't delete.

**Prompt** — In-app equivalent of `window.prompt()` (previously "input confirm"): a
Confirm with one input field. Fields: `title`, `text` (optional), the input (`label`, `placeholder`,
`initialValue`), `confirmText`, `cancelText`. Enter in the input submits. Outcomes: submitted (with
the typed value) / cancelled. a `destructive` flag, as on Confirm. Anything richer than a
few simple fields is a **Modal**. two ways to open one: a single call for one plain value,
or a configured **`Prompt`** (made with `createPrompt`, then text, inputs and checks added) for
several fields and validation. API in `notification-service.md`.

### Notifications (`NotificationService`)

**Toast** — Ephemeral notification: a floating card in the notification corner that fades
out on its own after a delay, including errors. Fields: `type`, `title` (no body for now; it can be
added later, the popup already has the layout). Dismissed early by clicking it. Shows a countdown in
its right slot, paused while hovered. A thin timer bar is kept as an alternative design for now.

**Popup** — Persistent notification: a toast with no timeout and a × in its right slot.
Only dismissed by × or click. Fields: `type`, `title`, optional `text`; with `text` it's the big
popup (title over a body).

### Custom content (no service)

Anything whose body the consumer defines.

**Modal** — For bigger interactions: many fields, a flow through several steps, or a bigger
view of a dashboard card. Blocking window, centred, with a backdrop, holding a template or a
component. Built on a shared **modal frame** (header with title and optional description, body,
footer). The blocking presets have their own dialog component and don't use it.

**Popover** — Small box shown next to the element that was clicked, holding custom content
(often interactive, e.g. a quick-create form). Not centred and no backdrop. Closes on click outside or
Esc. Use it when a full modal would be cumbersome: quick-create forms of two or three fields, filters,
option lists. Declared in the template around its trigger (spartan Popover); can also be opened from
code. Usage in `tooltips-popovers.md`.

**Tooltip** — Shown while hovering (or focusing) an element. Holds text or simple HTML; the
consumer is trusted to keep it small. Disappears when the pointer or focus leaves. Example: the
envelope breakdown of a split movement in the movement list. An attribute on the element (spartan
Tooltip); can't be opened from code.

**Hover card** — A tooltip you can move the pointer into, so it may hold links or buttons
("Open envelope"). Opens on hover after a delay, closes shortly after the pointer leaves both it and
its trigger. Same look as a popover, no caret. Use it for previews (an envelope's month on hovering
its chip); if nothing in it needs clicking, use a tooltip with a template instead (spartan Hover
Card).

### Not built

**Loading overlay** — _Proposed_ (from ATRA's `AlertService.loading()`). Blocking spinner for slow
operations (CSV import, restore). If it lasts unusually long, toasts tell the user something may be
wrong.

**System notification** — _Proposed, reserved._ An operating-system notification (Electron
`Notification`). Not used yet; the name is reserved so it isn't confused with `NotificationService`.

---

## General terminology

**Overlay** — Umbrella term for anything rendered above the page content without
navigating away. Every component in this file is an overlay.

**Backdrop** — the dimmed layer behind a modal that blocks interaction with the page.

**Dismiss** — closing an overlay _without_ a positive answer (× button, backdrop click, Esc, Cancel).
Contrast with **close / confirm / submit**, which end it _with_ an answer.

**Result** — What opening an overlay returns: an observable that emits the answer once and
completes (Confirm → `true`/`false`, Prompt → the value or `null`, Alert → once on dismiss).

**Notification type** — `info` · `success` · `warning` · `error`.

**Notification corner** — An enum (top-left, top-right, bottom-left, bottom-right), default
top-right: where toasts and popups appear.

**Notification stack** — the toasts and popups on screen at once.

**Anchor** — The element a popover, tooltip or hover card is linked to. **Placement** —
which side of the anchor it prefers, flipping to the opposite side when there's no room: `position`
on a tooltip, `side` on a popover, `align` on a hover card's trigger (spartan's name; it takes the
side).

**Modal frame** — `<app-modal>`: the shared wrapper of every modal, carrying its look and behaviour as
inputs.

**Brand colour** — The theme's main colour: sage in Café, lime in Neon (and in the current
look). Called `--brand` everywhere (app, design HTML, the modal's `header="brand"`); spartan already
uses `--accent` for hover backgrounds.

**Theme** — Set with `<html data-theme="paper|cafe|neon">`, always explicit: `index.html`
sets `paper` (the current look) and dev builds throw at startup if it's missing or unknown. Café and
Neon only appear on the dev test pages until the dashboard moves to the new style guide; then one of
them becomes the default and `paper` is deleted.

---

## Rules

### All overlays

- **Layering**, bottom to top: page → modal → blocking preset → popup / toast (so an error raised
  inside a modal is visible). A tooltip, popover or hover card sits above whatever it was opened from,
  so one inside a modal is above the modal.
- While any dialog is open (modal or blocking preset) the page behind it never scrolls.
  spartan's dialogs already do this by default (CDK's block scroll strategy); keep it that way.
- Dismissing has no colour of its own; Cancel buttons look neutral.
- Opening an overlay shows it immediately and returns its **Result**. No hook callbacks:
  different outcomes are different emitted values. If the chosen component library has its own result
  API, use that rather than wrapping it.
- Esc closes only the topmost overlay.
- Opening a new page (e.g. a link inside a modal) closes every open dialog; a dirty modal
  asks first (see unsaved changes under Modals), and keeping the changes cancels the navigation. An
  open alert, confirm or prompt closes as if cancelled. Toasts and popups stay: they're about what
  just happened, wherever the user goes next. (A guard on the root route, `closeOverlaysGuard`.)

### Blocking presets

They block the page, so:

- They only open as the direct result of something the user did (never from side effects
  such as a failed background load; those use a popup or toast);
- At most one of them is open at any time. Opening a second one while one is open throws an
  error.
- A modal may still open a blocking preset on top of itself (e.g. "you'll lose your progress").
- **Default focus** — They open with their main button (Ok / Confirm) focused, so Enter
  accepts. Destructive ones open with Cancel focused instead. Tab moves focus, and Enter then
  activates whichever button is focused (normal browser behaviour). In a Prompt, Enter inside the
  input submits.
- **Alert vs Popup** — An alert blocks and only follows a user action; a popup doesn't block
  and may appear on its own (automatic operations the user should know about, e.g. periodic movements
  created while the app was closed, a failed backup). So Alert is expected to see little use.

### Toasts and popups

- **Informative only** — Toasts and popups have no callbacks, observables or action
  buttons: they never run code or cause side effects. Known limitation: a popup can't offer a "View"
  or "Undo" link. Could be expanded once real uses show up.
- **Notification stack**
  - At most `MAX_VISIBLE_NOTIFICATIONS` (15) at once.
  - Shown expanded (Sonner's `expand`), one below another, not piled on top of each other.
  - Sonner's own order: the newest sits at the edge (top, in a top corner) and older ones move away
    from it. When one disappears, the rest close the gap.
  - Identical notifications collapse into one with a "×N" count, and the count restarts its timer.
    Identity is an id built from kind, type, title and text; showing a Sonner toast with an existing
    id updates it in place.
- **Notification corner** — App-wide, not overridable per call, saved in app settings.

### Modals

- The × is optional per modal (`closeButton`), and so is whether backdrop click and Esc
  close it (`dismissible`); both are frame inputs, set where the modal is written. The frame draws its
  own ×, aligned with the title and in the header's colours; spartan's is never shown.
- Footer by default: a frame without footer content shows a single Close button. An empty
  `<div appModalFooter></div>` means no footer at all (the frame hides the footer and its divider).
- Footer button order is a rule, not configuration: the main action far right, Cancel just
  left of it, secondary or destructive actions (e.g. Delete) far left, apart from the rest. Same as the
  presets.
- _To test:_ the brand header, the top edge and the lines use the theme's brand colour by
  default. An optional `color` (an envelope's, a type colour) replaces it, and the header text then
  switches to dark or white, whichever contrasts more. If it doesn't hold up in testing, only the
  default is used. _To test:_ `colorScope="all"` makes that colour the brand colour for everything in
  the modal (buttons, labels, focus ring…); too-faint text falls back to the normal text colour.
- Clicking a toast or popup while a dialog (modal or blocking preset) is open doesn't
  close or cancel it; only Esc, the backdrop and the dialog's own buttons do.
- With unsaved changes, dismissing asks a Confirm ("Discard changes?") and drops them if
  confirmed. The frame takes a `dirty` flag and asks itself (×, Esc, backdrop, Close); spartan has no
  `beforeDismiss` guard.
- At most one modal and one blocking preset open at a time: a modal can't open another modal
  (a second one throws, as with the presets), but a preset can open over it. Toasts, popups, tooltips
  and popovers are unrestricted, on a modal or anywhere else.
- Looks (design HTML, section 06, all ten kept there). Two inputs style header and footer
  independently, each `none` (default), `band`, `line` or `hairline`, so any combination is allowed;
  `header` also takes `brand` (look 9). An `edge` attribute adds the brand top edge (look 10). With
  none of them set, the modal is continuous (look 1).
- Sizes `md` 560 (default), `lg` 720, `xl` 960, plus `full` (the window minus a margin),
  kept although it may go unused.
- The body scrolls when it doesn't fit; header and footer stay put. Can become a per-modal
  option (e.g. the whole modal scrolls) if a modal ever needs it.

### Popovers

- No caret; it opens close enough to its trigger not to need one.
- `side` (`top`, `right`, `bottom` default, `left`) is set where the popover is written; it
  flips to the opposite side when there's no room.
- Clicking outside or Esc closes it, and anything typed in it is lost: no "Discard
  changes?" as in a modal.
- 288px wide by default; the content can set another width (lists, filters). No size
  presets.
- Inside a modal, Esc closes only the popover, and clicking in it leaves the modal open.

### Tooltips

- Strictly informational: nothing clickable in it (that's a **Hover card**), and never the
  only way to get the information, since it needs a pointer or keyboard focus.
- Opens after 300ms; has a caret; `position` sets the side (top by default).
- Only tooltips have an arrow (popovers and hover cards don't).

### Hover cards

- Meant for mouse users: keyboard users can't reliably reach it, so anything in it must also be
  reachable another way (the link's target, the page it previews).

---

## Decisions

**Overlay implementation** — _Implemented._ Everything is built on spartan/ui (Bootstrap,
Angular Material and PrimeNG ruled out). One service and three sets of rules:

| Overlays                             | How                                                                                                       | Code                                      | Usage                     |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------- |
| Alert, Confirm, Prompt, Toast, Popup | `NotificationService`: fixed layouts, text only                                                           | `core/notifications/`                     | `notification-service.md` |
| Modal                                | No service: spartan's `BrnDialogService` opens a template or component wrapped in our `<app-modal>` frame | `shared/components/modal/`                | `modals.md`               |
| Tooltip, Popover, Hover card         | No service: spartan's directives in the template, restyled                                                | `shared/ui/{tooltip,popover,hover-card}/` | `tooltips-popovers.md`    |

- spartan pieces: the presets and modals use spartan Dialog (presets with `role: 'alertdialog'` and
  no ×); toasts and popups use spartan Sonner (a popup is a toast with no timeout); tooltips, popovers
  and hover cards are spartan's own, the popover extended with a `side` input. spartan's Alert Dialog
  (opens only from a template trigger) and _Alert_ (an inline callout, not a floating notification)
  aren't used.
- Where the rules live: **what** each overlay is and how it behaves is in this file (the
  rules); **how to write one** (inputs, examples, pitfalls) is in the usage docs in the table; the
  **look** is in the design HTML (sections 05 notifications, 06 modals, 07 tooltips and popovers) and
  in theme roles in `tailwind.css` (`--dlg-*`, `--toast-*`, `--popover-*`, `--raised*`,
  `--brand*`). Rules the code can check are enforced there (one modal at a time, one preset at a time,
  toast clicks never closing a dialog, the `dirty` prompt) and covered by tests.
- Every overlay, look and behaviour can be tried on the dev-only `/test/overlays` page, in any theme.

**`NotificationService`** — Owns the app's preset overlays: fixed layouts, with
configurable text only. Kept as a separate service for now, even if it ends up being a collection of
thin methods; it can be merged away later. Modals don't go through it. _Implemented_ in
`core/notifications/`: the presets are one dialog component (`notification-dialog`) opened through
spartan's dialog service; toasts and popups are one toast component (`notification-toast`) shown
through spartan's Sonner, held by `notification-host` in `AppComponent`. The exact API is in
`notification-service.md`.

**Toast methods** — `toast(type, title)` plus `toastInfo` / `toastSuccess` /
`toastWarning` / `toastError`; popups follow the same pattern with `popup(type, title, text?)`. No
per-call corner.

**No `ModalService`** — _Closed, open to change._ The planned `ModalService` (modals, popovers and
tooltips) was never built and doesn't exist. What exists instead:

- **Modals:** components open them with spartan's `BrnDialogService` directly, as ATRA did with
  NgbModal (not `HlmDialogService`, which can't render templates and adds spartan's own box and ×).
  The content is wrapped in our **modal frame**, `<app-modal>`, which carries the look and the
  behaviour as inputs (×, `dismissible`, `dirty`, footer, colour, size) and enforces the rules the
  code can check (one modal at a time, toast clicks ignored).
- **Popovers, tooltips, hover cards:** declared in the template with spartan's directives, so they
  need no opening call; spartan's files are restyled for the themes, and the popover gained `side`.
- **Rules:** the Modals, Popovers, Tooltips and Hover cards sections above, with usage in `modals.md`
  and `tooltips-popovers.md`.

A thin service can still be added if the same code keeps repeating around spartan's dialog service.

**Modal template** — _Convention._ A modal that belongs to one component is an
`<ng-template #name>` at the end of that component's HTML, opened from code, rather than an
`<hlm-dialog>` wrapped around its trigger button. The page markup then reads as the page: a trigger is
just a button. The template still belongs to the component, so it uses the component's fields and
methods. Modals opened from several places (e.g. quick-create movement) are their own components,
opened the same way.

**Popover: spartan's, extended** — No wrapper component: spartan's popover, restyled with
theme roles (`--popover`, `--popover-border`, `--popover-shadow`). spartan's own popover only does
bottom and top, so our `HlmPopover` extends it to add `side`. A small form frame (title, fields,
Cancel / Create) may be added when the first real one is built, if it repeats.

**Error notification** — _Open, postponed._ `NotificationService` never detects errors; something else
catches them and asks it to show them. Likely shape: a `notifyError(error)` that turns a backend
error into readable text and shows it, alongside the plain `toastError(text)`. The full error-handling
design is tracked in `next-steps.md`.

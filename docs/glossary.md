# Glossary — ubiquitous language

Terms used in code, docs and conversation mean exactly what this file says. If a meaning changes,
update it here first, then the code.

Status markers: **Agreed** (decided by the project owner) · **Proposed** (suggested, pending review) ·
**Open** (known question, no answer yet).

---

## UI overlays

**Overlay** — *Proposed.* Umbrella term for anything rendered above the page content without
navigating away. Every term in this section is an overlay. Layering, bottom to top:
page → tooltip / popover → modal → popup / toast (so an error raised inside a modal is visible).

**Backdrop** — the dimmed layer behind a modal that blocks interaction with the page.

**Dismiss** — closing an overlay *without* a positive answer (× button, backdrop click, Esc, Cancel).
Contrast with **close / confirm / submit**, which end it *with* an answer. *Agreed:* dismissing has
no colour of its own; Cancel buttons look neutral.

**Result** — *Agreed.* Opening an overlay shows it immediately and returns an observable that emits
the answer once and completes (Confirm → `true`/`false`, Prompt → the value or `null`, Alert → once on
dismiss). No hook callbacks: different outcomes are different emitted values. If the chosen component
library has its own result API, use that rather than wrapping it.

**Notification type** — *Agreed.* `info` · `success` · `warning` · `error`.

**Overlay implementation** — *Agreed:* built on spartan/ui (Bootstrap, Angular Material and PrimeNG
ruled out). *Proposed mapping:*
- Modal, Alert, Confirm, Prompt → spartan Dialog, opened from code via `HlmDialogService` (blocking
  presets use `role: 'alertdialog'` and no close button). spartan's Alert Dialog only opens from a
  template trigger, so it isn't used directly; its styling can be reused. *Agreed:* Alert, Confirm
  and Prompt don't depend on `ModalService`; both services sit on `HlmDialogService` directly.
- Toast, Popup → spartan Sonner (a popup is a toast with no timeout). spartan's *Alert* is an inline
  callout inside the page, not a floating notification, so it's not used for popups.
- Tooltip → spartan Tooltip (text) or Hover Card (richer read-only content).
- Popover → spartan Popover.

**Default focus** — *Agreed.* Blocking presets open with their main button (Ok / Confirm) focused, so
Enter accepts. Destructive ones open with Cancel focused instead. Tab moves focus, and Enter then activates whichever button is focused (normal browser
behaviour). In a Prompt, Enter inside the input submits.

### Managed by `NotificationService`

Owns the app's preset overlays: fixed layouts, with configurable text only. *Agreed:* kept as a
separate service for now, even if it ends up being a collection of thin methods; it can be merged away
later. Independent of `ModalService`.

**Blocking presets** — *Agreed.* Alert, Confirm and Prompt. They block the page, so:
- they only open as the direct result of something the user did (never from side effects such as a
  failed background load; those use a popup or toast);
- at most one of them is open at any time. Opening a second one while one is open throws an error.

A modal may still open a blocking preset on top of itself (e.g. "you'll lose your progress").

**Alert vs Popup** — *Agreed.* An alert blocks and only follows a user action; a popup doesn't block
and may appear on its own (automatic operations the user should know about, e.g. periodic movements
created while the app was closed, a failed backup). So Alert is expected to see little use.

**Alert** — *Agreed.* In-app equivalent of `window.alert()`. Tells the user something while blocking
all other interaction. Fields: `title`, `text`, `buttonText` (default "Ok"). No × in the header.
Dismissed by the button, by clicking the backdrop and by Esc. *Agreed:* `dismissible` (default true)
turns backdrop and Esc off per call.

**Confirm** — *Agreed.* In-app equivalent of `window.confirm()`. Fields: `title`, `description`,
`confirmButtonText`, `cancelButtonText`. No × in the header. Same dismissal options as Alert; backdrop
and Esc count as cancel. Opens with Confirm focused (see **Default focus**). Outcomes: confirmed /
cancelled. *Agreed:* a `destructive` flag (red confirm button) for deletions; a destructive Confirm
opens with Cancel focused, so Enter can't delete.

**Prompt** — *Agreed (name).* In-app equivalent of `window.prompt()` (previously "input confirm"): a
Confirm with one input field. Fields: `title` (optional), `description`, the input,
`confirmButtonText`, `cancelButtonText` (optional). Enter in the input submits. Outcomes: submitted
(with the typed value) / cancelled. *Agreed:* a `destructive` flag, as on Confirm. Anything richer
than a few simple fields is a **Modal**. *Agreed:* two ways to open one: a single call for one plain
value, or a configured **`Prompt`** (made with `createPrompt`, then text, inputs and checks added) for
several fields and validation. API in `notification-service.md`.

**Toast** — *Agreed.* Ephemeral notification: a floating card in the notification corner that fades
out on its own after a delay, including errors. Fields: `type`, `title` (no body for now; it can be
added later, the popup already has the layout). Dismissed early by clicking it. Shows a countdown in
its right slot, paused while hovered. A thin timer bar is kept as an alternative design for now.

**Popup** — *Agreed.* Persistent notification: a toast with no timeout and a × in its right slot.
Only dismissed by × or click. Fields: `type`, `title`, optional `text`; with `text` it's the big
popup (title over a body).

**Informative only** — *Agreed.* Toasts and popups have no callbacks, observables or action buttons:
they never run code or cause side effects. Known limitation: a popup can't offer a "View" or "Undo"
link. Could be expanded once real uses show up.

**Notification stack** — *Agreed.*
- At most `MAX_VISIBLE_NOTIFICATIONS` (15) at once.
- Shown expanded (Sonner's `expand`), one below another, not piled on top of each other.
- Sonner's own order: the newest sits at the edge (top, in a top corner) and older ones move away
  from it. When one disappears, the rest close the gap.
- Identical notifications collapse into one with a "×N" count, and the count restarts its timer.
  Identity is an id built from kind, type, title and text; showing a Sonner toast with an existing id
  updates it in place.

**Notification corner** — *Agreed.* An enum (top-left, top-right, bottom-left, bottom-right), default
top-right. App-wide, not overridable per call, saved in app settings.

**Toast methods** — *Agreed.* `toast(type, title)` plus `toastInfo` / `toastSuccess` /
`toastWarning` / `toastError`; popups follow the same pattern with `popup(type, title, text?)`. No
per-call corner.

**Error notification** — *Open, postponed.* `NotificationService` never detects errors; something else
catches them and asks it to show them. Likely shape: a `notifyError(error)` that turns a backend
error into readable text and shows it, alongside the plain `toastError(text)`. The full error-handling
design is tracked in `next-steps.md`.

**Loading overlay** — *Proposed* (from ATRA's `AlertService.loading()`). Blocking spinner for slow
operations (CSV import, restore). If it lasts unusually long, toasts tell the user something may be
wrong.

### Managed by `ModalService`

Owns custom content: anything whose body the consumer defines.

**Modal** — *Agreed.* For bigger interactions: many fields, or a flow through several steps. Blocking
window, centred, with a backdrop, able to hold any component. Built on a shared **modal shell** with
header, body and footer slots, and a default header (title + ×). Alert, Confirm and Prompt use the
shell without the ×. Only ever opened through `ModalService`. Options include a `size` with a default.
The body scrolls when it overflows. Esc closes only the topmost overlay. There is no `beforeDismiss`
guard; a modal that needs one shows a Confirm ("you'll lose your progress") itself. *Proposed:* opening
a new page closes every open overlay.

**Popover** — *Agreed.* Small box shown next to the element that was clicked, holding custom content
(often interactive, e.g. a quick-create form). Not centred and no backdrop. Closes on click outside or
Esc. Use it when a full modal would be cumbersome.

**Tooltip** — *Agreed.* Shown while hovering (or focusing) an element. Holds text or simple HTML; the
consumer is trusted to keep it small. Disappears when the pointer or focus leaves. Example: the
envelope breakdown of a split movement in the movement list.

**Anchor** — *Proposed.* The element a popover or tooltip is linked to. **Placement** — which side of
the anchor it prefers (top / right / bottom / left / auto), flipping when there's no room. An optional
arrow points at the anchor.

**System notification** — *Proposed, reserved.* An operating-system notification (Electron
`Notification`). Not used yet; the name is reserved so it isn't confused with `NotificationService`.

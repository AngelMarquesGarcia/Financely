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
Contrast with **close / confirm / submit**, which end it *with* an answer.

**Result** — *Agreed.* Opening an overlay shows it immediately and returns an observable that emits
the answer once and completes (Confirm → `true`/`false`, Prompt → the value or `null`, Alert → once on
dismiss). No hook callbacks. If the chosen component library has its own result API, use that rather
than wrapping it.

**Notification type** — *Agreed.* `info` · `success` · `warning` · `error`.

**Overlay implementation** — *Agreed:* built on spartan/ui (Bootstrap, Angular Material and PrimeNG
ruled out). *Proposed mapping:*
- Modal, Alert, Confirm, Prompt → spartan Dialog, opened from code via `HlmDialogService` (blocking
  presets use `role: 'alertdialog'` and no close button). spartan's Alert Dialog only opens from a
  template trigger, so it isn't used directly; its styling can be reused.
- Toast, Popup → spartan Sonner (a popup is a toast with no timeout). spartan's *Alert* is an inline
  callout inside the page, not a floating notification, so it's not used for popups.
- Tooltip → spartan Tooltip (text) or Hover Card (richer read-only content).
- Popover → spartan Popover.

**Default focus** — *Agreed.* Blocking presets open with their main button (Ok / Confirm) focused, so
Enter accepts. Tab moves focus, and Enter then activates whichever button is focused (normal browser
behaviour). In a Prompt, Enter inside the input submits.

### Managed by `NotificationService`

Owns the app's preset overlays: fixed layouts, with configurable text only. It may open its blocking
presets through `ModalService`. *Agreed:* kept as a separate service for now, even if it ends up being
a collection of thin methods; it can be merged away later.

**Alert** — *Agreed.* In-app equivalent of `window.alert()`. Tells the user something while blocking
all other interaction. Fields: `title`, `body`, `buttonText` (default "Ok"). No × in the header.
Dismissed by the button, by clicking the backdrop (can be disabled) and by Esc (can be disabled).
Optional `onDismiss`.

**Confirm** — *Agreed.* In-app equivalent of `window.confirm()`. Fields: `title`, `description`,
`confirmButtonText`, `cancelButtonText`. No × in the header. Same dismissal options as Alert; backdrop
and Esc count as cancel. Opens with Confirm focused (see **Default focus**). Outcomes: confirmed /
cancelled. *Proposed:* a `destructive`
flag (red confirm button) for deletions.

**Prompt** — *Agreed (name).* In-app equivalent of `window.prompt()` (previously "input confirm"): a
Confirm with one input field. Fields: `title` (optional), `description`, the input,
`confirmButtonText`, `cancelButtonText` (optional). Enter in the input submits. Outcomes: submitted
(with the typed value) / cancelled. Meant for simple values only; anything richer is a **Modal**. *Proposed:* input
types limited to the ones whose value is a string (text, number, date, month, email, password,
colour), each with a parser to the typed value; sync validators that disable Confirm and show the
first failing message; an optional async submit check that can return an error message to keep it
open. Covers "type the account name to delete it".

**Toast** — *Agreed.* Ephemeral notification: a floating card in the notification corner that fades
out on its own after a delay, including errors. Fields: `type`, `title`, `text`. Dismissed early with
its × icon or by clicking it. The countdown pauses while hovered. No action buttons for now.

**Popup** — *Agreed.* Persistent notification: a toast with no timeout. Only dismissed by × or click.

**Notification stack** — *Agreed.*
- At most `MAX_VISIBLE_NOTIFICATIONS` at once (a constant, easy to tweak).
- In a top corner, the first notification stays in place and new ones appear below it. When one
  disappears, the ones below move up. Bottom corners mirror this.
- Identical notifications collapse into one with a count, and the count restarts its timer.

**Notification corner** — *Agreed.* An enum (top-left, top-right, bottom-left, bottom-right), default
top-right. App-wide, not overridable per call, saved in app settings.

**Toast methods** — *Agreed.* `toast(type, …)` plus `toastInfo` / `toastSuccess` / `toastWarning` /
`toastError`; popups follow the same pattern.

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

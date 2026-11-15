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

**Backdrop** — the dimmed layer behind a modal that blocks interaction with the page. *Agreed:*
while any dialog is open (modal or blocking preset) the page behind it never scrolls. spartan's
dialogs already do this by default (CDK's block scroll strategy); keep it that way.

**Dismiss** — closing an overlay *without* a positive answer (× button, backdrop click, Esc, Cancel).
Contrast with **close / confirm / submit**, which end it *with* an answer. *Agreed:* dismissing has
no colour of its own; Cancel buttons look neutral.

**Result** — *Agreed.* Opening an overlay shows it immediately and returns an observable that emits
the answer once and completes (Confirm → `true`/`false`, Prompt → the value or `null`, Alert → once on
dismiss). No hook callbacks: different outcomes are different emitted values. If the chosen component
library has its own result API, use that rather than wrapping it.

**Brand colour** — *Agreed.* The theme's main colour: sage in Café, lime in Neon (and in the current
look). Called `--brand` everywhere (app, design HTML, the modal's `header="brand"`); spartan already
uses `--accent` for hover backgrounds.

**Theme** — *Agreed.* Set with `<html data-theme="paper|cafe|neon">`, always explicit: `index.html`
sets `paper` (the current look) and dev builds throw at startup if it's missing or unknown. Café and
Neon only appear on the dev test pages until the dashboard moves to the new style guide; then one of
them becomes the default and `paper` is deleted.

**Notification type** — *Agreed.* `info` · `success` · `warning` · `error`.

**Overlay implementation** — *Agreed:* built on spartan/ui (Bootstrap, Angular Material and PrimeNG
ruled out). *Proposed mapping:*
- Modal, Alert, Confirm, Prompt → spartan Dialog, opened from code via `HlmDialogService` (blocking
  presets use `role: 'alertdialog'` and no close button). spartan's Alert Dialog only opens from a
  template trigger, so it isn't used directly; its styling can be reused. There is no
  `ModalService` (see **No `ModalService`**); modals call `HlmDialogService` directly.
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
later. Modals don't go through it.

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

### Modals, popovers and tooltips (no service)

Custom content: anything whose body the consumer defines.

**No `ModalService`** — *Closed, open to change.* Components open modals with spartan's
`HlmDialogService` directly, as ATRA did with NgbModal. Popovers and tooltips are declared in the
template with spartan's directives and need no opening call. What we build instead is the **modal
frame** and the rules below. Unlikely to change, but a thin service can still be added if the same
code keeps repeating around spartan's dialog service. Implemented: `<app-modal>`, usage in
`modals.md`.

**Modal** — *Agreed.* For bigger interactions: many fields, a flow through several steps, or a bigger
view of a dashboard card. Blocking window, centred, with a backdrop, holding a template or a component.
Esc closes only the topmost overlay. *Agreed:* opening a new page (e.g. a link inside a modal) closes
every open overlay; a dirty modal asks first (see unsaved changes below).
- Built on a shared **modal frame** (header with title and optional description, body, footer). The
  blocking presets have their own dialog component and don't use it.
- *Agreed:* the × is optional per modal (`closeButton`), and so is whether backdrop click and Esc
  close it (`dismissible`); both are frame inputs, set where the modal is written. The frame draws its
  own ×, aligned with the title and in the header's colours; spartan's is never shown.
- *Agreed:* footer by default: a frame without footer content shows a single Close button. An empty
  `<div appModalFooter></div>` means no footer at all (the frame hides the footer and its divider).
- *Agreed:* footer button order is a rule, not configuration: the main action far right, Cancel just
  left of it, secondary or destructive actions (e.g. Delete) far left, apart from the rest. Same as the
  presets.
- *Agreed, to test:* the brand header, the top edge and the lines use the theme's brand colour by
  default. An optional `color` (an envelope's, a type colour) replaces it, and the header text then
  switches to dark or white, whichever contrasts more. If it doesn't hold up in testing, only the
  default is used. *To test:* `colorScope="all"` makes that colour the brand colour for everything in
  the modal (buttons, labels, focus ring…); too-faint text falls back to the normal text colour.
- *Agreed:* clicking a toast or popup while a dialog (modal or blocking preset) is open doesn't
  close or cancel it; only Esc, the backdrop and the dialog's own buttons do.
- *Agreed:* with unsaved changes, dismissing asks a Confirm ("Discard changes?") and drops them if
  confirmed. The frame takes a `dirty` flag and asks itself (×, Esc, backdrop, Close); spartan has no
  `beforeDismiss` guard.
- *Agreed:* at most one modal and one blocking preset open at a time: a modal can't open another modal
  (a second one throws, as with the presets), but a preset can open over it. Toasts, popups, tooltips
  and popovers are unrestricted, on a modal or anywhere else.
- *Agreed:* looks (design HTML, section 06, all ten kept there). Two inputs style header and footer
  independently, each `none` (default), `band`, `line` or `hairline`, so any combination is allowed;
  `header` also takes `brand` (look 9). An `edge` attribute adds the brand top edge (look 10). With
  none of them set, the modal is continuous (look 1).
- *Agreed:* sizes `md` 560 (default), `lg` 720, `xl` 960, plus `full` (the window minus a margin),
  kept although it may go unused.
- *Agreed:* the body scrolls when it doesn't fit; header and footer stay put. Can become a per-modal
  option (e.g. the whole modal scrolls) if a modal ever needs it.

**Modal template** — *Agreed (convention).* A modal that belongs to one component is an
`<ng-template #name>` at the end of that component's HTML, opened from code, rather than an
`<hlm-dialog>` wrapped around its trigger button. The page markup then reads as the page: a trigger is
just a button. The template still belongs to the component, so it uses the component's fields and
methods. Modals opened from several places (e.g. quick-create movement) are their own components,
opened the same way.

**Popover** — *Agreed.* Small box shown next to the element that was clicked, holding custom content
(often interactive, e.g. a quick-create form). Not centred and no backdrop. Closes on click outside or
Esc. Use it when a full modal would be cumbersome. Declared in the template around its trigger
(spartan Popover); can also be opened from code.

**Tooltip** — *Agreed.* Shown while hovering (or focusing) an element. Holds text or simple HTML; the
consumer is trusted to keep it small. Disappears when the pointer or focus leaves. Example: the
envelope breakdown of a split movement in the movement list. An attribute on the element (spartan
Tooltip); can't be opened from code.

**Anchor** — *Proposed.* The element a popover or tooltip is linked to. **Placement** — which side of
the anchor it prefers (top / right / bottom / left / auto), flipping when there's no room. An optional
arrow points at the anchor.

**System notification** — *Proposed, reserved.* An operating-system notification (Electron
`Notification`). Not used yet; the name is reserved so it isn't confused with `NotificationService`.

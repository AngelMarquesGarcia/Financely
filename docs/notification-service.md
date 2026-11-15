# NotificationService API

API of `NotificationService`, agreed before implementing it; implemented in
`angular/src/app/core/notifications/`. Terms are defined in `glossary.md` (overlays section); the look
is in `style-guide.md` and section 05 of the design HTML. Try every overlay on the dev-only
`/test/overlays` page.

```ts
export type NotificationType = 'info' | 'success' | 'warning' | 'error';
export type NotificationCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
```

Defaults are written in the signatures (destructuring defaults) and repeated as `@default` in the
JSDoc, so the IDE shows them on hover.

---

## 1. Blocking presets: Alert, Confirm, Prompt

Rules that apply to all three:
- They only open as the direct result of a user action (convention; code can't enforce it).
- At most one is open at a time. Opening a second one while one is open **throws**.
- Each returns an observable that emits once and completes. The dialog opens immediately, whether or
  not anyone subscribes, and a late subscriber still gets the result.
- `dismissible` (default `true`): backdrop click and Esc close it, counting as Cancel. With `false`
  only the buttons close it.
- Main button focused on open; a `destructive` one focuses Cancel instead.

### Alert

```ts
interface AlertOptions {
  title: string;
  text: string;
  /** @default 'Ok' */
  buttonText?: string;
  /** @default true */
  dismissible?: boolean;
}

alert(options: AlertOptions): Observable<void>; // emits once when closed, however it closes
```

### Confirm

```ts
interface ConfirmOptions {
  title: string;
  text: string;
  /** Say what happens ("Delete envelope"); the default is only a fallback. @default 'Confirm' */
  confirmText?: string;
  /** @default 'Cancel' */
  cancelText?: string;
  /** Red confirm button, Cancel focused on open. @default false */
  destructive?: boolean;
  /** @default true */
  dismissible?: boolean;
}

confirm(options: ConfirmOptions): Observable<boolean>; // true = confirmed; false = cancelled or dismissed
```

### Prompt, single call

For one plain value, no validation. Opens straight away.

```ts
interface PromptOptions {
  title: string;
  text?: string;
  label?: string;
  placeholder?: string;
  /** @default '' */
  initialValue?: string;
  /** @default 'Confirm' */
  confirmText?: string;
  /** @default 'Cancel' */
  cancelText?: string;
  /** @default false */
  destructive?: boolean;
  /** @default true */
  dismissible?: boolean;
}

prompt(options: PromptOptions): Observable<string | null>; // null = cancelled or dismissed
```

Implemented on top of `Prompt` (below): one text input named `value`, result mapped to
`string | null`. One dialog component serves both.

### Prompt, configured

For several fields and validation. `createPrompt` returns an empty `Prompt` (title and buttons, no
text, no inputs); the caller adds text and inputs in the order they should appear, then opens it.

```ts
createPrompt(setup: PromptSetup): Prompt<{}>;
openPrompt<T extends object>(prompt: Prompt<T>): Observable<T | null>;

interface PromptSetup {
  title: string;
  /** @default 'Confirm' */
  confirmText?: string;
  /** @default 'Cancel' */
  cancelText?: string;
  /** @default false */
  destructive?: boolean;
  /** @default true */
  dismissible?: boolean;
}
```

`Prompt<T>` is a plain class with no dependency on the service (`T` is the shape of the result).
Every method changes the prompt and returns it, so calls are chained in one go (see **Pitfalls**).

```ts
class Prompt<T extends object = {}> {
  title(text: string): Prompt<T>;
  confirmText(text: string): Prompt<T>;
  cancelText(text: string): Prompt<T>;
  destructive(on?: boolean): Prompt<T>;
  dismissible(on?: boolean): Prompt<T>;

  /** A paragraph of text between fields. */
  addText(text: string): Prompt<T>;

  addTextInput<K extends string>(
    name: NewKey<K, T>,
    options: TextInputOptions,
  ): Prompt<T & Record<K, string>>; // empty field gives ''

  addNumberInput<K extends string, const O extends NumberInputOptions>(
    name: NewKey<K, T>,
    options: O,
  ): Prompt<T & Record<K, O extends { required: true } ? number : number | null>>; // empty gives null

  addCheckbox<K extends string>(
    name: NewKey<K, T>,
    options: CheckboxOptions,
  ): Prompt<T & Record<K, boolean>>;
}

/** Rejects a name that's already in the prompt at compile time (it's also checked at runtime). */
type NewKey<K extends string, T> = K extends keyof T ? never : K;

interface TextInputOptions {
  label: string;
  placeholder?: string;
  initial?: string;
  /** Message: "<label> is required." @default false */
  required?: boolean;
  validators?: PromptValidator<string>[];
}

interface NumberInputOptions {
  label: string;
  placeholder?: string;
  initial?: number;
  /** Also makes the result type `number` instead of `number | null`. @default false */
  required?: boolean;
  validators?: PromptValidator<number | null>[];
}

interface CheckboxOptions {
  label: string;
  /** @default false */
  initial?: boolean;
  /** Must be ticked to confirm ("I understand this can't be undone"). @default false */
  required?: boolean;
}
```

Validators are Angular's own checks paired with the message shown when they fail:

```ts
interface PromptValidator<V> {
  check: ValidatorFn;
  message: string;
}

// Helpers (prompt-validators.ts)
minLength(n: number, message: string): PromptValidator<string>;
maxLength(n: number, message: string): PromptValidator<string>;
pattern(re: RegExp, message: string): PromptValidator<string>;
equals(expected: string, message: string): PromptValidator<string>; // "type the account name"
min(n: number, message: string): PromptValidator<number | null>;
max(n: number, message: string): PromptValidator<number | null>;
custom<V>(test: (value: V) => boolean, message: string): PromptValidator<V>;
```

Example:

```ts
const p = this.notifications
  .createPrompt({ title: 'New envelope', confirmText: 'Create' })
  .addText('Each envelope gets its own monthly budget.')
  .addTextInput('name', { label: 'Name', required: true, validators: [maxLength(40, 'At most 40 characters.')] })
  .addNumberInput('budget', { label: 'Monthly budget', initial: 0, validators: [min(0, "Can't be negative.")] })
  .addCheckbox('rollover', { label: 'Roll over what is left' });

this.notifications.openPrompt(p).subscribe((r) => {
  if (r) this.create(r); // r: { name: string; budget: number | null; rollover: boolean }
});
```

Behaviour:
- Opening a `Prompt` with no inputs throws (also rejected at compile time where feasible).
- A field's error shows below it once the user has left it.
- Confirm is disabled while any check fails. It uses `aria-disabled`, not `disabled`, so it can still
  be hovered and focused.
- **Highlight on a disabled Confirm:** hovering or focusing it for 250ms dims everything in the dialog
  except the failing fields, and shows their errors even if the user never touched them. Pure CSS
  (`:has()` on the dialog plus a transition delay); the component only marks failing fields with a
  class. For screen readers, Confirm's `aria-describedby` points at a hidden list of the failing
  checks. No tooltip, so no dependency on anything outside the service.
- Enter in a field submits only when every check passes.
- Scope: text, number and checkbox fields, sync per-field checks. Dropdowns, dates, fields that depend
  on each other, cross-field and backend checks belong in a **Modal**.

---

## 2. Toasts and popups

Informative only: no return value, no callbacks, no actions.

```ts
toast(type: NotificationType, title: string): void;
toastSuccess(title: string): void;
toastError(title: string): void;
toastWarning(title: string): void;
toastInfo(title: string): void;

popup(type: NotificationType, title: string, text?: string): void; // with text: the big popup
popupSuccess(title: string, text?: string): void;
popupError(title: string, text?: string): void;
popupWarning(title: string, text?: string): void;
popupInfo(title: string, text?: string): void;
```

Behaviour:
- Toasts last `TOAST_DURATION_MS` (4000) with a countdown in the right slot, paused on hover; click
  closes early. Popups stay until × or click.
- Stack: expanded, at most `MAX_VISIBLE_NOTIFICATIONS` (15; the `maxVisible` signal, tunable on the
  test page), Sonner's order (newest at the edge). Text size 15px (`--notification-font-size`).
- Repeats: the id is `kind|type|title|text`. Showing one whose id is already on screen updates it in
  place with a "×N" count and restarts its timer; the count is forgotten when it closes.
- Corner: app-wide, read from the user's preference, default `top-right`; never per call.

---

## 3. Implementation notes

- Files in `core/notifications/`: `notification.service.ts`, `notification.types.ts`, `prompt.ts`,
  `prompt-validators.ts`, and three components private to the service: `notification-dialog` (the body
  of all three blocking presets), `notification-toast` (one toast or popup) and `notification-host`
  (holds Sonner's toaster; placed once in `AppComponent`).
- Dialogs open with `HlmDialogService.open(component, options)`: `role: 'alertdialog'`,
  `showCloseButton: false`, `disableClose: !dismissible`, our dimmed `backdropClass`, and `autoFocus` set
  to a selector for the button that should start focused (spartan's default is the first focusable
  element, which would be Cancel). The result comes from the dialog ref's `closed$` (`undefined` when
  dismissed, mapped to `false` / `null`). `aria-describedby` points at the text paragraphs through the
  dialog options rather than spartan's `hlmDialogDescription`, which registers itself too late inside a
  dialog opened from code (NG0100 in dev mode). Clicking a toast or popup counts as an "outside"
  click for spartan, which would cancel the dialog; the dialog component wraps the ref's `dismiss()`
  to ignore that reason and pass the others (Esc, backdrop) on to spartan's.
- Toasts and popups use spartan's Sonner (`hlm-toaster` with `expand`, `visibleToasts: 3`) with our own
  toast component for the right slot and the count. Sonner's timer is effectively off; the component
  counts down itself (paused while the pointer is over the stack) and restarts on a repeat.
- Tests: type-level (`expectTypeOf`) for the `Prompt` result types, duplicate names and the empty-prompt
  check; runtime for each preset's outcomes, the one-at-a-time rule, validation and the repeat count.

---

## Pitfalls

Known traps; check these first when something behaves oddly.

- **Branching a stored `Prompt`.** Its methods change the prompt and return it, so
  `base.addTextInput('a', …)` and `base.addCheckbox('b', …)` both add to `base`: each result's type
  only knows its own field, but both prompts show both fields and return both values. Chain the calls
  in one go instead of storing and reusing a half-built prompt.
- **Infinite toast durations.** Never give a Sonner toast `duration: Infinity`: when a toast is updated
  (a repeat), Sonner restarts its timer with `setTimeout(…, duration)`, which treats `Infinity` as 0, so
  the toast disappears at once. The service uses a very long finite duration instead.
- **`hlmDialogDescription` in a dialog opened from code** throws NG0100 in dev mode. Use the
  `ariaDescribedBy` dialog option with ids on the text instead.

## Known issues

Edge cases, accepted; not to be fixed.

- **Hidden toasts keep counting down.** Toasts beyond `MAX_VISIBLE_NOTIFICATIONS` wait hidden, but
  their countdown runs, so they can expire without ever being seen.
- **A repeat can make a big popup overlap the next one.** The ×N badge appearing narrows the text,
  which can wrap onto a new line; the popup grows downward but Sonner doesn't move the notifications
  below it, so they overlap slightly.

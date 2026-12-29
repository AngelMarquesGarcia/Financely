# Modals

How to build and open a modal. Rules and the reasons behind them are in `overlays.md` (**Modal**,
**Modal template**, **No `ModalService`**); the looks are in the design HTML, section 06. Try every
look, size and behaviour on the dev-only `/test/overlays` page.

Code: `angular/src/app/shared/components/modal/` (`modal.component.ts`, the `appModalFooter`
directive, `appModalPreview` for the test pages, `contrast.ts`, and `modal.config.ts`, whose `provideModals()` sets the backdrop for every
dialog in `app.config.ts`).

## Two pieces

1. **spartan's `BrnDialogService`** opens the dialog: backdrop, centring, focus trap, Esc, page scroll
   lock. Use it, not `HlmDialogService`: that one only renders components, not templates, and adds
   spartan's own box and ×.
2. **`<app-modal>`**, the frame: header (title, optional description, ×), a body that scrolls when it
   doesn't fit, and a footer. Everything about the look is set on it, where the modal is written.

## A modal that belongs to one component

The content goes in an `<ng-template>` at the end of the component's HTML, so the page markup stays
readable; the trigger is just a button. The template belongs to the component, so it uses its fields
and methods.

```html
<button hlmBtn (click)="openEdit()">Edit</button>

<!-- end of the file -->
<ng-template #edit>
  <app-modal
    #m
    title="Edit envelope"
    [description]="envelope().name"
    header="line"
    footer="line"
    [dirty]="form.dirty"
  >
    …fields…
    <div appModalFooter>
      <button hlmBtn class="modal-btn-danger mr-auto" (click)="m.close('deleted')">Delete</button>
      <button hlmBtn class="modal-btn" (click)="m.dismiss()">Cancel</button>
      <button hlmBtn class="modal-btn-primary" (click)="m.close('saved')">Save</button>
    </div>
  </app-modal>
</ng-template>
```

```ts
imports: [ModalImports, HlmButton],
…
private readonly dialog = inject(BrnDialogService);
private readonly edit = viewChild.required<TemplateRef<unknown>>('edit');

openEdit(): void {
  this.dialog.open(this.edit()).closed$.subscribe((result) => { /* 'saved', 'deleted' or undefined */ });
}
```

Data for the template can be passed as the third argument, `open(template, undefined, data)`, and read
with `<ng-template #edit let-data>`.

## A modal opened from several places

Make it its own component whose template is wrapped in `<app-modal>`, and open the component:
`dialog.open(QuickCreateMovementComponent, undefined, data)`. It reads the data with
`injectBrnDialogContext()`.

## The frame's inputs

| Input         | Default   |                                                                                                                                                                                                                                        |
| ------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`       | required  |                                                                                                                                                                                                                                        |
| `description` | none      | Small text under the title; also the dialog's accessible description.                                                                                                                                                                  |
| `header`      | `none`    | `none`, `band`, `line`, `hairline` or `brand` (painted in the modal's colour).                                                                                                                                                         |
| `footer`      | `none`    | `none`, `band`, `line` or `hairline`.                                                                                                                                                                                                  |
| `edge`        | off       | A stripe in the modal's colour along the top edge.                                                                                                                                                                                     |
| `color`       | brand     | Replaces the brand colour for the brand header, the edge and the lines. Any CSS colour, `var(--color-…)` included; the header text becomes dark or white, whichever reads better.                                                      |
| `colorScope`  | `accents` | `accents`: only those three. `all`: `color` becomes the brand colour for everything inside (title, labels, buttons, focus ring, input borders); text that would be too faint (below 4.5:1) keeps the normal text colour. Experimental. |
| `size`        | `md`      | `md` 560, `lg` 720, `xl` 960, `full` (the window minus 32px).                                                                                                                                                                          |
| `closeButton` | on        | The × in the header.                                                                                                                                                                                                                   |
| `dismissible` | on        | Whether Esc and a backdrop click close it. The × and the footer buttons always work.                                                                                                                                                   |
| `dirty`       | off       | Unsaved changes: closing without a result asks "Discard changes?" first.                                                                                                                                                               |
| `back`        | none      | A function that Cancel, × and Esc call instead of closing (see _Footer and closing_).                                                                                                                                                  |
| `askToLeave`  | none      | A function that asks instead of "Discard changes?" when `dirty`, and emits whether to leave. For more options than discarding, as the group's form (`groups.md`). Opening another page still asks the usual one.                       |

With no `header`, `footer` or `edge`, the modal is continuous (look 1).

## Footer and closing

- No `appModalFooter` element: a single **Close** button.
- `<div appModalFooter>…</div>`: its buttons replace it. An empty `<div appModalFooter></div>` means no
  footer at all.
- Button order: the main action far right, Cancel just left of it, others (Delete) far left with
  `mr-auto`. Classes, added to `hlmBtn`: `modal-btn` (Cancel and neutral), `modal-btn-primary`,
  `modal-btn-danger`.
- `m.dismiss()` closes without a result and asks first when `dirty`; the ×, Esc and the backdrop do
  the same. Clicking a toast or popup while a modal is open does nothing to the modal. `m.close(result)` closes with a result and never asks.
- **One that takes the place of another,** as a form of its detail, or a movement of its periodic movement, instead of
  opening over it: the two share one dialog, each with
  its `<app-modal>`, under an `@if`; the frame keeps the focus inside when they swap. With `[back]`, a
  function, `m.dismiss()`, × and Esc call it instead of closing, to go back to the detail; the backdrop still
  closes it all. Example: `movements.md`, _Form_.
- Don't use spartan's `hlmDialogClose` inside a frame: it skips the `dirty` check.

## A modal over another

Open it as any other, from inside the first one. There's nothing to keep track of: each frame joins the
stack when it opens and leaves it when it closes.

- **Only the top one closes.** Esc and the backdrop only reach that one. From code, `m.close()` and
  `ref.close()` of a covered one throw (`Another modal is open over this one…`).
- **The one below stays as it was,** with what was typed in it, and gets the focus back.
- **Over it or in its place?** Over it when the user comes back with something for the one below (choosing
  movements for a form). In its place (`back`, above) when the second is another view of the same thing (a
  detail and its form).

Example: "Open a second modal" in `/test/overlays`, and "Over another modal" in `/test/movement`.

## Showing one in a test page

`appModalPreview` (`modal-preview.directive.ts`), on the component that contains the `<app-modal>`, draws
it in the page instead of in a dialog, so several can be compared at once, as `/test/movement` does. It
isn't in the modal stack, and its × and Close do nothing. Only for test pages.

## Rules the frame enforces

- Only the top modal can be closed (_A modal over another_). A blocking preset (alert, confirm, prompt)
  can open over any modal, one at a time; toasts, popups, tooltips and popovers too.
- The page behind never scrolls while a dialog is open (spartan's default).
- A modal opens with focus on its first field or button (the × is last in the tab order). If that button does
  something that can't be undone, open it with `{ autoFocus: 'dialog' }` as the fourth argument (`movements.md`).
- Opening another page closes every modal without a result, top to bottom; if any is `dirty` it asks first,
  once, and keeping the changes cancels the navigation and closes none (`closeOverlaysGuard` on the root route calls
  `ModalComponent.closeForNavigation()`; rules in `overlays.md`, _All overlays_). A new page must
  go under that root route (`app.routes.ts`, `pages`) to get this.

## Pitfalls

- **An `@if` around the footer.** Angular's `<ng-content>` fallback treats an `@if` block as content
  even when its condition is false, so the frame doesn't rely on it: it looks for the
  `appModalFooter` directive instead. Import `ModalImports` (not only `ModalComponent`), or the
  footer isn't recognised and the default Close button shows next to yours.
- **spartan's description directive** (`hlmDialogDescription` / `registerDescription`) throws NG0100 in
  dialogs opened from code. The frame sets `aria-describedby` on the dialog element itself.
- **The frame replaces the dialog ref's `dismiss()`.** spartan calls `ref.dismiss(reason)` on Esc
  (`'escape'`), a backdrop click (`'backdrop'`) and any other click outside the dialog (`'outside'`:
  toasts and popups, which sit above the backdrop). The frame swaps that method, on its own ref only,
  for one that ignores `'outside'` and otherwise applies `dismissible` and `dirty`, then closes with
  `ref.close()`. Calling `ref.dismiss('escape')` from code therefore behaves like pressing Esc;
  `ref.close(result)` still closes at once. This relies on spartan calling `dismiss()` on the ref;
  check it after upgrading spartan (the frame's tests cover it).
- **Back and forward skip the `dirty` check.** spartan opens dialogs through CDK's `Dialog` with its
  default `closeOnNavigation`, which closes every dialog on a history `popstate` before the router's
  guard runs. Unreachable today (Electron has no back button or shortcut by default); if one is
  added, revisit.
- **`colorScope="all"` and CSS variables.** A variable that refers to another is resolved where it's
  declared, so setting `--brand` on the modal alone changes nothing. The brand-derived roles are
  declared on `:root, [data-brand]` in `tailwind.css`, and the frame sets `data-brand` on itself, so
  they re-resolve there. A new brand-coloured role must go in that block to follow the modal's
  colour.

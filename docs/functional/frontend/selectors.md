# Selectors and movement filters

How to let the user pick something from a list (a month, an envelope, several tags…), and how to show
the movement filters. The components only take data and give back what was picked. Try them on the
dev-only `/test/selectors` page, which works in a plain browser.

Code: `angular/src/app/shared/components/` (`select-menu/`, `search-select/`, `multi-select/`,
`month-select/`, `movement-filters/`, `tag/`), on spartan's select, combobox and date picker, whose helm
files in `shared/ui/` are ours and carry the theme.

## Which one

| To pick                                               | Use                    |
| ----------------------------------------------------- | ---------------------- |
| One of a few fixed options (a type, a condition)      | `app-select-menu`      |
| One of many, or of the user's own (an envelope)       | `app-search-select`    |
| Several envelopes, categories or tags, or all of them | `app-multi-select`     |
| A month                                               | `app-month-select`     |
| Every filter for movements at once                    | `app-movement-filters` |

All of them take `value` and give `valueChange`: the parent keeps the value. All but the multiple one,
which has its own label, take an id for a `<label for>` (`buttonId`, or `inputId` in the typeable one).

## Select: `app-select-menu`

```html
<app-select-menu
  size="default"
  [options]="types"
  [value]="type()"
  (valueChange)="type.set($event)"
/>
```

`size` is `sm` by default (32px, for a card's header); `default` is 36px, to sit with other fields.

## Typeable select: `app-search-select`

```html
<label for="envelope">Envelope</label>
<app-search-select
  inputId="envelope"
  [options]="options()"
  [value]="envelopeId()"
  (valueChange)="envelopeId.set($event)"
/>
```

- **Options** are `{ value, label, color?, pinned? }`. The pinned ones ("Default", "Split…") go first,
  with a line under them.
- **It shows the pinned ones and 6 more** (`SEARCH_OPTIONS_SHOWN`; `limit` changes it in one place), and
  says how many are left out. Typing searches all of them, ignoring case and accents, and shows as many.
- **It gives `null`** when the text is emptied. If there must always be one, go back to the default there.
- **`invalid`** marks it as wrong; the message goes below it, where it's used.
- **The arrow isn't a Tab stop,** here or in the multiple one: ↓ opens the list from the field.

## Multiple selector: `app-multi-select`

```html
<app-multi-select
  label="Tags"
  [options]="tags()"
  [value]="picked()"
  (valueChange)="picked.set($event)"
/>
```

- **The value is a list of ids or `'all'`,** never an empty list. "All" means no filter: picking something
  replaces it, and removing the last one brings it back.
- **`[allowAll]="false"`** is for what something has (a movement's tags) and not for filtering: there's no
  "All", and nothing picked is an empty list.
- **What's picked** leaves the list and shows below as chips. Clicking one, which is struck through on
  hover, removes it; so does Backspace with nothing typed, for the last one.
- **Options** are `{ id, name, color }`. Envelopes have no colour of their own: give them all
  `var(--color-info)`.

The chip is `app-tag`, which takes any `{ name, color? }`. Without a colour it has no square.

## Month: `app-month-select`

```html
<app-month-select [value]="month()" [arrows]="true" (valueChange)="month.set($event)" />
```

| Input         | Default        |                                                                      |
| ------------- | -------------- | -------------------------------------------------------------------- |
| `value`       | required       | `{ year, month }`, with `month` from 0. `null` shows `placeholder`.  |
| `arrows`      | off            | Previous and next month at the sides.                                |
| `clearText`   | none           | Adds a button with this text ("Any month") that goes back to `null`. |
| `min`, `max`  | none           | The first and last month that can be picked, with the arrows too.    |
| `placeholder` | `Pick a month` |                                                                      |
| `disabled`    | off            |                                                                      |

## Movement filters: `app-movement-filters`

Edits a `MovementFilter`, the one `movement:getAll`, `getFilterSummary` and the export take. **Nothing
changes until Apply;** Clear filters only empties the fields, except the account.

It doesn't know what it's in: whoever opened the modal or the popover closes it, on `applied` and
`cancelled`.

```html
<hlm-popover #p="hlmPopover" align="start">
  <button hlmBtn variant="outline" hlmPopoverTrigger>Filters</button>
  <div hlmPopoverContent class="w-[380px] p-4" *hlmPopoverPortal="let ctx">
    <app-movement-filters
      layout="scrollable"
      [accounts]="accounts()"
      [envelopes]="envelopes()"
      [categories]="categories()"
      [tags]="tags()"
      [filter]="filter()"
      (applied)="filter.set($event); p.close()"
      (cancelled)="p.close()"
    />
  </div>
</hlm-popover>
```

In a modal, turn its buttons off and put them in the modal's footer:

```html
<app-modal #m title="Filters" header="band" footer="band" size="xl">
  <app-movement-filters #f [buttons]="false" … (applied)="filter.set($event); m.close()" />
  <div appModalFooter>
    <button hlmBtn class="modal-btn mr-auto" (click)="f.clear()">Clear filters</button>
    <button hlmBtn class="modal-btn" (click)="m.dismiss()">Cancel</button>
    <button hlmBtn class="modal-btn-primary" [disabled]="!f.valid()" (click)="f.apply()">
      Apply
    </button>
  </div>
</app-modal>
```

| Layout       | What it is                                                                                                                                                                                                                                            | Goes in                                |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `horizontal` | Three rows. The default.                                                                                                                                                                                                                              | A modal `xl`, or a popover about 960px |
| `scrollable` | One column that scrolls, with the buttons always in view. Its sections close: Date and those with something set start open, and a closed one says how many filters it has, or that its amount is wrong. They're spartan's collapsible (`shared/ui/`). | A modal `md`, or a popover about 380px |

In a limited height (a flex column, with `class="min-h-0"`), the `scrollable` fields shrink and scroll, as in the
movement picker (`movements.md`).

How it filters:

- **One account, always.** Changing it starts the envelopes again, since they belong to an account.
- **The dates are whole months,** and either end can be left open. If they cross, the other end follows.
- **Several envelopes, categories or tags:** movements with any of them.
- **The amount ignores the sign,** so a range finds expenses and income. It takes a comma or a point.
- **The text ignores case and accents,** also in "exactly match". So "ñ" matches "n".

## Pitfalls

- **Don't leave options out of the list to filter a combobox.** spartan highlights the first match before
  a shorter list is drawn, so Enter picks one of the old ones. Every option stays in the `@for`, and
  `[filter]` hides the rest.
- **What's picked in a multiple combobox keeps the highlight** though it's hidden, and a second Enter takes
  it out again. `app-multi-select` moves the highlight on after each change.
- **Escape empties a spartan combobox whose list is closed,** which in a dialog is one Escape too many. Ours
  put the value back (`pick` and `change`); one used directly doesn't.
- **A `class` on `hlm-date-picker-trigger` or `hlm-combobox-trigger` also lands on its wrapper,** so a
  border or a background shows twice. Looks go in the helm file; only `w-full` where it's used.
- **The month picker is changed from spartan's** (`shared/ui/date-picker`, `hlm-month-year-picker.ts`):
  spartan's opens on the years, with the focus on the "previous" button, and clicking the chosen month
  empties it. If it's generated again, the changes are lost; `month-select.component.spec.ts` checks them.
- **A list inside something that scrolls needs `cdkScrollable`** on what scrolls, or the open list stays
  behind when its field moves.
- **A popover doesn't shrink to the space left.** Opened from the middle of a small window, the filters go
  past its edge, buttons included. Open them from the top of the page, or in a modal.

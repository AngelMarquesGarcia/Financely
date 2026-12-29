# Movements: lists, card, picker, detail and form

How to show and edit movements. Every component here only shows and asks: whoever uses it loads the data, makes
the changes and passes the result back. Try them on the dev-only `/test/movement` and `/test/movement-form`
pages, which work in a plain browser.

Code: `angular/src/app/shared/components/` (`movement-list/`, `movement-compact-list/`,
`movement-card/`, `movement-picker/`, `movement-detail/`, `movement-form/`, and `tag/`, the tag both use). The amount and envelope fields are
in `money-fields/`, shared with the periodic movement's form (`periodic-movements.md`). What a row says and how it's marked is worked out in one place,
`movement-list/movement-rows.ts`.

## Lists

```html
<app-movement-list
  heading="December's movements"
  [movements]="movements"
  [envelopes]="envelopes"
  [categories]="categories"
  [tagsByMovement]="tags"
  [compounds]="groups"
  (movementOpened)="openDetail($event)"
/>
<app-movement-compact-list
  [movements]="movements"
  [envelopes]="envelopes"
  (movementOpened)="openDetail($event)"
/>
```

|       | `app-movement-list`                                                  | `app-movement-compact-list`                                       |
| ----- | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| What  | A table: name and amount, plus the columns the user picks            | Name and amount, with "envelope · date" below (`details`, on)     |
| Width | Fills its container; scrolls sideways when the columns don't fit     | Fills it up to 320px (288px without `details`), never under 224px |
| Where | Wide spaces. Give each list its own `storageKey` (remembers columns) | Side columns: `minmax(14rem, 20rem)` in a grid                    |

The table starts with the envelope column, or with `defaultColumns`, until the user picks others.

Both sort the movements, most recent first, and scroll inside past 440px of height. The rows of
both open their movement (`movementOpened`) on a click, Enter or Space.

**Marks**, each explained in the name's tooltip:

| Movement                                           | Look                                                                                                            |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Tentative                                          | Row tinted with the warning colour (`--tentative-tint`)                                                         |
| Anomalous                                          | Info dot before the name                                                                                        |
| Of a group that counts in another month, or yearly | Greyed out: `CompoundMovement-spec.md`, §6; the dashboard's figures still count it (`KI-25`). Needs `compounds` |

**A split movement** is one row, with its whole amount and how many envelopes it's in; in the table, hovering
that shows each one's amount.

**A list about only some envelopes** (filtered, or an envelope's page) takes them in `onlyEnvelopes`. A split
movement then shows only its part: those envelopes, and what they add up to, as in the filter summary
(`API_CONTRACT.md`, `getFilterSummary`). "+2" by the envelope says how
many more it's in (not without `details`, which has no envelope), and the name's tooltip, how much of the
whole it is. It doesn't filter
the movements: pass the ones `movement:getAll` gives for the same envelopes.

## Card

```html
<div hlmCard>
  <app-movement-card [movement]="m" [envelopes]="envelopes" (movementOpened)="openDetail($event)" />
</div>
```

One movement, as a row of the thin list, which is made of them: same marks, `details`, `compounds`,
`onlyEnvelopes` and `movementOpened`. It has no frame, so on its own it goes in an `hlmCard`. It fills its
container, which should be at least 224px wide.

**Where it's there to be chosen,** give it `selected` (true or false): a click then gives `selectToggled` instead of
`movementOpened`, and a selected one takes the info colour (`--selected-tint`, and a bar at its left) over any
other mark. What's put inside it goes at its end. That behaviour and look are in `choosable-card.ts`, which the group's
card uses too (`groups.md`).

## Picker

```html
<ng-template #picker>
  <app-movement-picker
    [accounts]="[account]"
    [envelopes]="envelopes"
    [categories]="categories"
    [tags]="tags"
    [filter]="filter()"
    [movements]="matching()"
    [multiple]="true"
    (filterApplied)="load($event)"
    (picked)="add($event)"
  />
</ng-template>
```

To choose one movement, or several with `multiple`. Always a modal, usually over another one (`modals.md`, _A modal
over another_): the filters on the left, the movements that match on the right.

- **Choosing one,** a click gives it and closes. **Choosing several,** a click selects it, another unselects it, and
  the button at the bottom gives them all. `picked` always gives a list, and the picker closes itself.
- **It lists the 30 most recent** (`PICKER_MOVEMENTS_SHOWN`, or `limit`) and says there are more: the filters find
  the rest. No infinite scroll.
- **It doesn't load anything.** On `filterApplied`, call `getMovements` with that filter, and pass back both the filter
  and all its movements; the picker sorts and cuts them.
- **It shows whatever it's given.** Which movements can be chosen is up to whoever opens it: pass only those.
- **What's selected** has its own list under the others, from the first one on, where a click unselects it. It stays
  when the filter leaves it out. Closing with something selected asks first.
- **A movement's detail can't be opened from it:** a click selects.
- **For one account's movements** (a group's), pass only that account: the filters then offer no other.

## Detail

```html
<ng-template #detail>
  <app-movement-detail
    [movement]="m"
    [envelopes]="envelopes"
    [categories]="categories"
    [periodics]="periodics"
    [compounds]="groups"
    [tags]="tags"
    [busy]="saving"
    (confirmed)="confirm(m)"
    (editRequested)="edit(m)"
    (periodicOpened)="openPeriodic($event)"
    (compoundOpened)="openGroup($event)"
    (groupCreationRequested)="createGroup(m)"
    (groupJoinRequested)="chooseGroup(m)"
  />
</ng-template>
```

It's always a modal: a template opened with `BrnDialogService` (`modals.md`).

Each part appears only when it applies: the envelopes' amounts in a split movement, the tags, the
periodic movement and the group when `periodics` and `compounds` have them, a notice when it's
anomalous, and the notes (collapsed until clicked).

**Groups.** One in a group links to it. One in none offers to create one or to join one, if it can be in a group (not
split, periodic, tentative or upcoming), and to join only if `compounds` has any. Both open over it: the group's form,
with this movement in it, and the groups' picker (`groups.md`).

**Upcoming movements.** A periodic movement's instance that doesn't exist yet can be shown too: build it
with `upcomingMovement(template, dueDate)` (`movement-detail/upcoming-movement.ts`) and pass
`[upcoming]="true"`. It gets Received (`received`, emitted once the user said yes to a confirmation) and
Edit. Received means as it is and dated today, as its confirmation says: the dashboard calls
`receivePeriodicEarly(templateId)` without overrides. To receive it with other values, Edit: the form creates
it (below).

**Banners** go at the top, across the whole modal: danger ones above warning ones, unless a rule says
otherwise.

**From its periodic movement's or its group's detail,** it takes its place in the same dialog, with `[fromDetail]="true"`:
Close, × and Esc then emit `closed`, to go back, instead of closing. Its link to the periodic movement or the group
should go back too. The whole of it: `periodic-movements.md`.

| Movement  | Banner                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------- |
| Upcoming  | Danger, `circle-alert`: it hasn't happened yet, when it's due, and how to receive it               |
| Tentative | Warning, `triangle-alert`: the app created it; a "Confirm tentative movement" button (`confirmed`) |

The two never meet: an upcoming movement isn't tentative.

## Form

```html
<ng-template #form>
  <app-movement-form
    [movement]="m"
    [movementTags]="tagsOfM"
    [envelopes]="envelopes"
    [categories]="categories"
    [tags]="tags"
    [periodics]="periodics"
    [compounds]="groups"
    [nameSuggestions]="names"
    [busy]="saving"
    (nameTyped)="lookNamesUp($event)"
    (saved)="save($event)"
  />
</ng-template>
```

Always a modal, like the detail. Without `movement` it creates one. It reads its data when it opens, so load
it first. `envelopes` are the account's. It doesn't close itself after saving: whoever uses it does, once the
call worked.

| To edit             | What it does                                                                              | `saved` then calls                          |
| ------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------- |
| Nothing (a new one) | Starts as an expense, with the "-" typed, dated today, in the default envelope            | `createMovement`, with the account's id     |
| A movement          | Everything but its periodic movement and its group, which are only named                  | `updateMovement`, with the tags             |
| A tentative one     | The same. A banner and the button say that saving also confirms it                        | `updateMovement`, with `isTentative: false` |
| An `upcoming` one   | Only the date, the amount and the envelopes. "Received with changes" asks, and creates it | `receivePeriodicEarly`, with those three    |

- **Names used before** are offered while typing: look `nameTyped` up with `suggestMovementNames`, which gives
  the account's most used first.
- **The type** goes with the sign: a negative amount is an expense, and changing the switch changes the sign.
  An upcoming movement keeps its periodic movement's, whatever is typed.
- **An upcoming movement's date** starts at today if it isn't due yet, as when it's received as it is; if it's
  overdue, at its due date.
- **A split** always has a free row at the end. It can't be saved until it adds up; a banner says what's missing
  or in excess.
- **In a group** it can't be split, in a cancelable one the envelope is fixed, and in an anomalous one it has to
  be anomalous.

**A new one inside a group** that's being edited (`newInGroup`): its button says "Add to the group", as it won't exist
until the group is saved. It follows the group's rules, above. `isAnomalous` in `saved` is only what the user ticked, not
what the group forces. The group's form uses it (`groups.md`).

**From the detail,** Edit turns the detail into the form, in the same dialog:

```html
<ng-template #detail>
  @if (editing()) {
  <app-movement-form [fromDetail]="true" (cancelled)="editing.set(false)" … />
  } @else {
  <app-movement-detail (editRequested)="editing.set(true)" … />
  }
</ng-template>
```

Cancel, × and Esc go back to the detail (`cancelled`), and a click on the backdrop closes it all; with changes,
both ask first. After saving, go back to the detail with the movement reloaded; after creating an upcoming one,
close the modal, as it exists now with an id. `MovementDialogDemo`, in the test page, is a whole example.

## Pitfalls

- **With the selected ones above,** the list moves down as they're added, so a quick second click lands on another
  movement. Below, it stays where it was.

- **`outline-none` also hides the focus outline** in Tailwind 4, even with `focus-visible:outline-2`: leave it
  out of the rows, or nobody sees where the keyboard is.
- **Open it with the focus on the modal itself,** `open(detail, undefined, undefined, { autoFocus: 'dialog' })`.
  By default it goes to the first button, which for a tentative movement is Confirm: pressing Enter twice
  on a row, or holding it, would confirm the movement unread.
- **A key that opens the detail must not reach it** either. The table opens on Enter's keydown with
  `preventDefault()`, and on Space's keyup. Do the same for anything else that opens it from the keyboard.
- **Outside a dialog it throws:** the modal frame needs the dialog it's in. Only a test page may show it
  in the page, with `appModalPreview` (`modals.md`).
- **Confirm doesn't close the modal.** Pass the updated movement and the banner goes away. Received,
  once saved, should close it: the movement it showed now exists, with an id.
- **`movement:update` returns nothing:** reload the movement after changing it (`API_CONTRACT.md`).
- **spartan's autocomplete opens on typing,** before the names arrive, so the form's list is always there and
  hidden while empty: under an `@if` it doesn't open. It also empties the field on Escape with the list closed,
  which the form undoes.

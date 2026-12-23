# Movements: lists and detail

How to show movements. Every component here only shows and asks: whoever uses it loads the data, makes
the changes and passes the result back. Try them on the dev-only `/test/movement` page, which works in a
plain browser.

Code: `angular/src/app/shared/components/` (`movement-list/`, `movement-compact-list/`,
`movement-detail/`, and `tag/`, the tag both use). What a row says and how it's marked is worked out in one place,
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
<app-movement-compact-list [movements]="movements" [envelopes]="envelopes" />
```

|       | `app-movement-list`                                                  | `app-movement-compact-list`                                       |
| ----- | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| What  | A table: name and amount, plus the columns the user picks            | Name and amount, with "envelope · date" below (`details`, on)     |
| Width | Fills its container; scrolls sideways when the columns don't fit     | Fills it up to 320px (288px without `details`), never under 224px |
| Where | Wide spaces. Give each list its own `storageKey` (remembers columns) | Side columns: `minmax(14rem, 20rem)` in a grid                    |

Both sort the movements, most recent first, and scroll inside past 440px of height. The table's rows
open their movement (`movementOpened`) on a click, Enter or Space; the thin list's don't yet.

**Marks**, each explained in the name's tooltip:

| Movement                                | Look                                                                                                            |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Tentative                               | Row tinted with the warning colour (`--tentative-tint`)                                                         |
| Anomalous                               | Info dot before the name                                                                                        |
| Of a group that counts in another month | Greyed out: `CompoundMovement-spec.md`, §6; the dashboard's figures still count it (`KI-25`). Needs `compounds` |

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
  />
</ng-template>
```

It's always a modal: a template opened with `BrnDialogService` (`modals.md`).

Each part appears only when it applies: the envelopes' amounts in a split movement, the tags, the
periodic movement and the group when `periodics` and `compounds` have them, a notice when it's
anomalous, and the notes (collapsed until clicked).

**Upcoming movements.** A periodic movement's instance that doesn't exist yet can be shown too: build it
with `upcomingMovement(template, dueDate)` (`movement-detail/upcoming-movement.ts`) and pass
`[upcoming]="true"`. It gets Received (`received`, emitted once the user said yes to a confirmation) and
Edit. Received without changes means today's date, as its confirmation says: the dashboard calls
`receivePeriodicEarly(templateId)` without overrides. After an edit, pass the changed movement and `[changed]="true"`: the button says "Received with
changes" and closing asks first, since the changes only exist here. Receiving it is
`periodic:instantiateCurrent`, which takes only the date, the amount and the envelopes.

**Banners** go at the top, across the whole modal: danger ones above warning ones, unless a rule says
otherwise.

| Movement  | Banner                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------- |
| Upcoming  | Danger, `circle-alert`: it hasn't happened yet, when it's due, and how to receive it               |
| Tentative | Warning, `triangle-alert`: the app created it; a "Confirm tentative movement" button (`confirmed`) |

The two never meet: an upcoming movement isn't tentative.

## Pitfalls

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
- **A modal can't open another:** what the links and Edit open has to replace the detail or be a page.

# Groups: detail, form and picker

How to show, create and edit a group of movements, and add a movement to one. On screen it's a "group"; in the code and
the other docs, a compound movement. As with movements (`movements.md`), the components only show and ask: whoever uses
them loads the data, saves, and passes the result back. Try them on the dev-only `/test/group` page, which works in a
plain browser.

Code: `angular/src/app/shared/components/` (`compound-detail/`, `compound-form/`, `compound-picker/`). What a group is
and how it counts: `CompoundMovement-spec.md`.

## Detail

```html
<app-compound-detail
  [compound]="group"
  [movements]="itsMovements"
  [envelopes]="envelopes"
  [categories]="categories"
  [busy]="saving"
  (movementOpened)="movement.set($event)"
  (editRequested)="editing.set(true)"
  (deleted)="delete($event)"
/>
```

Always a modal. `movements` are all of them, whatever their month: `getMovements({ parentIds: [group.id] })`. `deleted`
comes once the user said yes, with `true` if its movements are to be deleted too: what `compound:delete` takes.

_Counts in_ is a month, "Yearly" (it belongs to the year and counts in no month) or "Each month" (each movement counts in
its own). What each one means: `CompoundMovement-spec.md`, §6. To show it as text, `ownerText`.

## Form

```html
<app-compound-form
  [compound]="group"
  [movements]="itsMovements"
  [account]="account"
  [envelopes]="envelopes"
  [categories]="categories"
  [tags]="tags"
  [candidates]="matching()"
  [nameSuggestions]="names"
  [busy]="saving"
  (candidatesRequested)="load($event)"
  (nameTyped)="lookNamesUp($event)"
  (newMovementsKept)="saveOnTheirOwn($event)"
  (saved)="save($event)"
/>
```

Always a modal. Without `compound` it creates one, which starts with `movements`: the one it's created from, or none. It
reads its data when it opens, so load it first. It doesn't close itself after saving: whoever uses it does, once the call
worked.

| Output                | What to do                                                                              |
| --------------------- | --------------------------------------------------------------------------------------- |
| `saved`               | `{ fields, members }`. Editing: `saveCompoundEdit`. A new one: `createCompoundMovement` |
| `candidatesRequested` | Load the account's movements that match the filter, and give them back in `candidates`  |
| `newMovementsKept`    | `createMovement` for each one, and then close. The group isn't saved                    |
| `nameTyped`           | As in the movement's form (`movements.md`, _Form_)                                      |
| `cancelled`           | With `fromDetail`: go back to the detail                                                |

- **Its movements** are chosen with the movements' picker or created with their form, which open over it. It gives the
  picker only the ones that can join: pass them all in `candidates`.
- **The ones created in it don't exist until the group is saved.** They're marked "New", and a banner says so. Leaving
  with any asks whether to lose them, save them on their own (`newMovementsKept`) or go back.
- **Counts in** offers its movements' months, "Yearly" and "Each month", with a line under it that explains the chosen
  one. It's the earliest until the user chooses. If the chosen one is
  left without movements it becomes the earliest, with a warning. A stored one that never had any stays.
- **A cancelable one** with movements in several envelopes can't be saved, and says why.
- **Turning anomalous off** doesn't unmark its movements, and says so.

## Picker

```html
<app-compound-picker
  [movement]="m"
  [options]="groupsWithTheirMovements"
  [busy]="saving"
  (picked)="add($event)"
/>
```

To add a movement to an existing group ("Add to existing group", in its detail). Always a modal. `options` are the
account's groups, each `{ compound, movements }`: load the movements of all of them at once, with `parentIds`. It lists
only the ones that can take it (`canTake`), the one with the latest movement first, with a search by name. It says how
many it leaves out, and what changes for the movement: its month, or being marked as anomalous. On `picked`, call
`addToCompound` and close it.

## In one dialog

The detail, the form and one of its movements take turns, as with a periodic movement (`periodic-movements.md`, _In one
dialog_): `[fromDetail]="true"` on the form (`cancelled`) and on the movement's detail (`closed`).

## Pitfalls

- **Saving the new movements on their own is one call each.** If one fails halfway, trying again repeats the ones already
  saved.
- **Changing a group's movements changes other months' figures:** reload more than the month on screen.

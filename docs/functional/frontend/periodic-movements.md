# Periodic movements: detail, calendar, form and pending list

How to show, create and edit a periodic movement. As with movements (`movements.md`), the components only show and
ask: whoever uses them loads the data, saves, and passes the result back. Try them on the dev-only
`/test/periodic-movement` page, which works in a plain browser.

Code: `angular/src/app/shared/components/` (`periodic-detail/`, `periodic-calendar/`, `periodic-form/`,
`tentative-upcoming-list/`). What the form shares with the movement's is in `money-fields/`.

## Detail

```html
<app-periodic-detail
  [periodic]="p"
  [movements]="itsMovements"
  [tags]="itsTags"
  [envelopes]="envelopes"
  [categories]="categories"
  [busy]="saving"
  [(year)]="year"
  (movementOpened)="openMovement($event)"
  (editRequested)="editing.set(true)"
  (activeChanged)="setActive($event)"
  (deleted)="delete()"
/>
```

Always a modal. `movements` are all the ones it created: `getMovements({ templateIds: [p.id] })`. Delete is always
there, disabled while there are any, with a tooltip saying why; `deleted` comes once the user said yes. A paused one
has a notice at the top, and Pause becomes Reactivate.

**The calendar** shows a year, from the first one with something to this one. Months go by their movements' dates:

| Month                                                   | Mark                                 |
| ------------------------------------------------------- | ------------------------------------ |
| One confirmed movement                                  | Green, ✓                             |
| Several, all confirmed                                  | Green, double tick and how many      |
| Any of them tentative                                   | Yellow, `?`, and how many if several |
| It should have had one: skipped, paused, moved, deleted | Red, ✕                               |
| Still to come                                           | Grey, `–`                            |
| Before it started                                       | Dashed and empty                     |

A month with one movement opens it (`movementOpened`); with several, a popover lists them.

## Form

```html
<app-periodic-form
  [periodic]="p"
  [periodicTags]="itsTags"
  [envelopes]="envelopes"
  [categories]="categories"
  [tags]="tags"
  [busy]="saving"
  (saved)="save($event)"
/>
```

Always a modal. Without `periodic` it creates one. It reads its data when it opens, so load it first. `envelopes` are
the account's. It doesn't close itself after saving. `saved` gives `{ periodic, startMonth, tagIds }`.

- **The start month** is chosen only when creating, up to this month. When editing it's shown as text.
- **A past start** creates its movements up to today, and a banner says how many and between which dates.
- **Its first movement can't be before its envelopes were created:** the form says which one and when. An envelope is
  never older than its account, so that covers the account.
- **Editing** doesn't change the movements already created, and the form says so.
- The amount, the type and the split work as in the movement's form.

**To create it,** wrap the call in `createAskingTentative` (`periodic-form/create-past-start.ts`). If an earlier
tentative movement of the account forbids confirmed ones, it asks whether to create the ones from its month on as tentative. Saying no
creates nothing and ends without a value, so the form stays open as it was:

```ts
createAskingTentative(this.notifications, (asTentative) =>
  this.electron.createPeriodicMovement({ ...edit.periodic, accountId }, edit.tagIds, {
    month: edit.startMonth,
    asTentative,
  }),
).subscribe(() => this.closeAndReload());
```

## In one dialog

The detail, the form and a month's movement take turns in the same one:

```html
<ng-template #detail>
  @if (movement(); as m) {
  <app-movement-detail [fromDetail]="true" (closed)="movement.set(null)" … />
  } @else if (editing()) {
  <app-periodic-form [fromDetail]="true" (cancelled)="editing.set(false)" … />
  } @else {
  <app-periodic-detail [(year)]="year" … />
  }
</ng-template>
```

Closing the movement or cancelling the form goes back to the detail. A click on the backdrop closes it all.

## Tentative and upcoming

The periodic movements that need an answer: the ones already generated, to confirm, and the ones still to come this
month.

```html
<app-tentative-upcoming-list
  [tentatives]="tentatives"
  [upcoming]="upcoming"
  [busy]="saving"
  (viewTentative)="openDetail($event)"
  (viewUpcoming)="openUpcoming($event)"
  (confirmTentative)="confirm($event)"
  (cancelTentative)="askAndDelete($event)"
  (receiveUpcoming)="receive($event)"
  (skipUpcoming)="askAndSkip($event)"
/>
```

| Section              | Takes                                  | Yes                                      | No                                  | Emits           |
| -------------------- | -------------------------------------- | ---------------------------------------- | ----------------------------------- | --------------- |
| Pending confirmation | `TentativeItem[]`                      | Confirm: it stops being tentative        | Cancel: the movement is deleted     | The movement id |
| Upcoming             | `UpcomingItem[]` (`upcomingPeriodics`) | Received: created now, already confirmed | Skip: it isn't generated this month | The template id |

View opens the movement's detail (`movements.md`).

- **`compact`** (on by default): the buttons as icons with tooltips. With `[compact]="false"` they're text, twice as
  wide (about 210px instead of 104), so give the card more room.
- **`busy`** disables the actions while one is being saved. View stays available.
- **`today`** is what "in 6 days", "today" or "overdue" is counted from.

## Pitfalls

- **The tentative and upcoming list doesn't ask before Cancel or Skip:** it emits on the click. Whoever uses it asks first
  (`NotificationService.confirm`), as the dashboard does. Received doesn't ask, on purpose: it's meant to be quick (in the
  movement's detail it does).
- **Nor does it say it's done:** the dashboard shows a toast once each action is saved.
- **Two kinds of id.** An upcoming movement doesn't exist yet, so its outputs give its template's id; the tentative
  ones, the movement's.
- **Bind `year`,** or the calendar goes back to this year each time something takes the detail's place.
- **Open it with the focus on the modal itself** (`{ autoFocus: 'dialog' }`), as the movement's detail (`movements.md`).
- **Delete isn't natively `disabled`,** since a disabled button doesn't show its tooltip: it has `aria-disabled`, and
  the click does nothing.
- **Reload the movements after confirming one,** creating one or changing the day: the calendar only knows what it's given.
- **The name can't be repeated,** and the form doesn't know the others: the backend refuses it with `DUPLICATE`.

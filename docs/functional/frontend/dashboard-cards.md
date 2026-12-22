# Dashboard cards: figures, envelopes, tentative and upcoming

How to use the three cards the dashboard has besides the movements (`movements.md`) and the charts (`charts.md`).
They only show and ask: whoever uses them works out the figures, makes the changes and passes the result back. Try
them on the dev-only `/test/dashboard-cards` page, which works in a plain browser.

Code: `angular/src/app/shared/components/` (`stat-card/`, `envelope-summary/`, `tentative-upcoming-list/`). Turning
the backend's data into what they take is `angular/src/app/features/dashboard/dashboard-data.ts`.

## Stat card

One figure and what it covers. A click opens a modal with its breakdown.

```html
<app-stat-card
  title="Budget"
  subtitle="Unassigned · Dec 2026"
  [valueCents]="30000"
  valueNote="of 300 €"
  [signed]="false"
  [total]="false"
  [warning]="warning"
  [rows]="[{ label: 'Unassigned (default)', cents: 30000, bold: true }]"
  footnote="Budget minus this month's expenses."
/>
```

| Input        | What it does                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| `subtitle`   | What the figure covers: whose it is and when. Also the modal's description                                 |
| `valueCents` | The figure, without decimals; `null` shows "—"                                                             |
| `valueNote`  | Small text after the figure                                                                                |
| `signed`     | On (default) for a change: "+" and coloured by sign. Off for a balance or a budget: red only when negative |
| `highlight`  | The brand surface and a bigger figure. One per screen                                                      |
| `warning`    | A warning icon, with this text on hover: why the figure may still change                                   |
| `rows`       | The breakdown, with decimals. A row's `cents` can be `null` ("—") and `bold` marks the default envelope    |
| `total`      | The total at the end (on by default). Turn it off when the rows don't add up to the card's figure          |
| `footnote`   | What the figures mean, in the modal's footer. Without it there's no footer                                 |

The dashboard's five cards, with their texts and what each one counts, are in `buildStatCards`.

## Envelope table

Each envelope's month: cash flow, balance at the end of it, and what's left of its budget.

```html
<app-envelope-summary monthLabel="Dec 2026" [envelopes]="figures" />
```

It takes `EnvelopeFigures[]` (from `buildEnvelopeFigures`) and shows them in the order given, the default one in
bold. Cash flow is coloured by sign; the balance and the budget only when negative; no budget is "—". An envelope
with a `warning` has an icon, and its row explains it on hover or keyboard focus. Past 320px of height it scrolls,
with the headers in place.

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

- **The list doesn't ask before Cancel or Skip:** it emits on the click. Whoever uses it asks first
  (`NotificationService.confirm`), as the dashboard does. Received doesn't ask, on purpose: it's meant to be quick (in the
  movement's detail it does).
- **Nor does it say it's done:** the dashboard shows a toast once each action is saved.
- **Two kinds of id.** An upcoming movement doesn't exist yet, so its outputs give its template's id; the tentative
  ones, the movement's.
- **Expenses are passed negative** (`-totalExpenseCents`): summaries store them positive, and the cards colour by sign.
- **A month without a summary isn't a balance of 0:** use `endingBalanceAt`, which takes the last month with activity.
- **The envelope table has no empty state:** an account always has its default envelope.

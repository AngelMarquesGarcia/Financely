# Dashboard cards: figures and envelopes

How to use the cards for figures: the stat cards and the envelope table. The dashboard has them besides the movements
(`movements.md`), the charts (`charts.md`) and the tentative and upcoming list (`periodic-movements.md`). They only
show: whoever uses them works out the figures. Try them on the dev-only `/test/dashboard-cards` page, which works in a
plain browser.

Code: `angular/src/app/shared/components/` (`stat-card/`, `simple-stat-card/`, `collapsible-stat-card/`,
`envelope-summary/`). Turning the backend's data into what they take is
`angular/src/app/features/dashboard/dashboard-data.ts`.

## Which stat card

| Component                   | What it is                                             | For                                       |
| --------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| `app-stat-card`             | Big, with what it covers. A click opens a modal        | A page's main figures                     |
| `app-simple-stat-card`      | Small: a name and a figure. Nothing to click           | A figure with nothing behind it           |
| `app-collapsible-stat-card` | One line that opens in place to show what it's made of | A column of figures, each with a few rows |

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
  footnote="Budget minus this month's expenses, except the anomalous ones."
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

## Simple and collapsible stat cards

```html
<app-simple-stat-card title="Average income" [valueCents]="223500" [stacked]="true" />

<app-collapsible-stat-card
  title="Total movements"
  stripe="info"
  [valueCents]="4250"
  [rows]="[
    { label: 'Income', cents: 5000 },
    { label: 'Expenses', cents: -750 },
  ]"
/>
```

`title`, `valueCents`, `signed` and `warning` are the big card's. Both have a stripe on the left:

| Input           | In          | What it does                                                                |
| --------------- | ----------- | --------------------------------------------------------------------------- |
| `stripe`        | Both        | Its colour: `brand` (default), `info`, or any CSS colour, best a `var(--…)` |
| `stacked`       | Simple      | The figure under the name. Off, beside it                                   |
| `highlight`     | Simple      | The brand surface, as in the big one, with no stripe                        |
| `valueNote`     | Simple      | Small text after the figure                                                 |
| `rows`, `total` | Collapsible | The breakdown, as in the big one                                            |

The simple one has no decimals; the collapsible one does, since its rows have to add up.

## Envelope table

Each envelope's month: cash flow, balance at the end of it, and what's left of its budget, on which
anomalous expenses don't count (`DEC-29`).

```html
<app-envelope-summary monthLabel="Dec 2026" [envelopes]="figures" />
```

It takes `EnvelopeFigures[]` (from `buildEnvelopeFigures`) and shows them in the order given, the default one in
bold. Cash flow is coloured by sign; the balance and the budget only when negative; no budget is "—". An envelope
with a `warning` has an icon, and its row explains it on hover or keyboard focus. Past 320px of height it scrolls,
with the headers in place.

With `showTotal`, a last row adds up the cash flow and the balance, and stays in sight at the bottom. The budget isn't added
up: not every envelope has one.

## Pitfalls

- **A simple card on one line cuts a long name** to leave room for the figure: use `stacked` for those.
- **Expenses are passed negative** (`-totalExpenseCents`): summaries store them positive, and the cards colour by sign.
- **A month without a summary isn't a balance of 0:** use `endingBalanceAt`, which takes the last month with activity.
- **The envelope table has no empty state:** an account always has its default envelope.

# Summaries

How to show what some movements add up to. The components only show: whoever uses them gets the figures, which come from
`movement:getFilterSummary` and the period summaries (`API_CONTRACT.md`). Try them on the dev-only `/test/summaries` page,
which works in a plain browser.

Code: `angular/src/app/shared/components/` (`basic-summary/`, `period-summary/`, and what they're made of:
`figures-table/`, `amount/`).

| Component            | What it is                                                                     |
| -------------------- | ------------------------------------------------------------------------------ |
| `app-basic-summary`  | What some movements add up to, whichever they are: those of a search, a tag…   |
| `app-period-summary` | An envelope's month, or an account's: cash flow, budget, transfers and balance |

## Basic summary

```html
<app-basic-summary [figures]="figures" [filters]="filterLines(filter, names)" />
<app-basic-summary [figures]="figures" title="the trip to Lisbon" />
```

A table with in, out and total, and the average of each. The average under "Total" is the average amount, ignoring the sign.

| Input              | What it does                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `figures`          | `Figures`: how many, in, out, net and the averages. `outCents` is positive, as in the backend |
| `withoutAnomalies` | The same without the anomalous movements. If given, a checkbox changes to them, off at first  |
| `filters`          | The active filters, from `filterLines()`. A click on the title lists them                     |
| `title`            | What it's of: "Summary for …". Without it, it comes from the filters                          |
| `warning`          | A warning icon, with this text on hover                                                       |
| `decimals`         | On by default. Without them, hovering an amount shows it whole                                |

### The title from the filters

`filterTitle()`, in `basic-summary/describe-filter.ts`. Each kind of filter counts as one, however many are chosen in it:

| Active filters           | Title                                                                     |
| ------------------------ | ------------------------------------------------------------------------- |
| One kind                 | Its value: "Groceries", "Expenses", "“dinner”" for a text                 |
| One kind, several chosen | "Groceries and Leisure"; from three on, "3 envelopes"                     |
| Several kinds            | "search results"                                                          |
| One kind, and dates      | "Groceries, May – Dec 2026"; "Groceries, since May 2026" with an open end |
| Only dates               | "December 2026"                                                           |
| None                     | "all movements"                                                           |

The account never counts, since there's always one. With "search results" the dates aren't in the title: they're in the
list that opens.

## Period summary

```html
<app-period-summary title="January" subtitle="Groceries" [figures]="figures" />
<app-period-summary title="January" subtitle="Groceries" view="columns" [figures]="figures" />
```

Two views of the same:

- **`list`** (default): a line for the cash flow, the budget and the transfers, each with its result. Each opens on its own;
  the result then moves into what opens. Next to in, out and total, how many there are, explained on hover.
- **`columns`**: a row for each. In, out and total; for the budget, the month's, spent and remaining. The header has the
  starting balance, the change and the ending one.

| Input       | What it does                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------ |
| `title`     | The month                                                                                        |
| `subtitle`  | Whose it is                                                                                      |
| `figures`   | `PeriodFigures`: both balances, the movements (and without anomalies), the transfers, the budget |
| `view`      | `list` or `columns`                                                                              |
| `averages`  | On by default. A section with the averages, closed at first                                      |
| `anomalies` | On by default. Leaves the anomalous movements out, if any, until a checkbox adds them            |
| `decimals`  | Off by default. Without them, hovering an amount shows it whole                                  |
| `arrow`     | Off by default. In `columns`, an arrow before the last one                                       |
| `warning`   | A warning icon, with this text on hover                                                          |

- **A whole account** has neither transfers nor budget: pass `transfers: null` and they aren't shown. An envelope without
  transfers has them all at 0, and it says "No transfers".
- **Remaining** is green within the budget and red over it (in `columns`, in the text's colour, like the rest of its column).
- **Anomalous movements** don't count at first in the cash flow, the budget or the averages (`DEC-29`). "Exclude N anomalous
  movements", ticked, is only there if the month has some. The balances and the change always have them: that money was spent.
- **The change** in the header counts the transfers, so it isn't the cash flow.
- **The starting balance** is the ending one of the last summary before this one, or the envelope's (or account's) own
  starting balance if there's none. The summary doesn't have it.
- **How many are out** isn't stored: it's `movementCount − incomeCount`, and `transferCount − transferInCount`.

## Pitfalls

- **`filterLines()` knows the filters that `app-movement-filters` sets.** One by periodic movement or group (`templateIds`,
  `parentIds`) isn't listed, so the title would be "all movements": pass a `title`.
- **An amount without decimals isn't focusable,** so the whole one is only on hover: there would be too many stops.
- **The basic summary needs about 390px** for amounts of five figures with decimals. Narrower, the total is cut off.

# Charts

How to show a chart. Charts are drawn by [TanStack Charts](https://tanstack.com/charts) (`@tanstack/charts`), and
every chart the app shows is one of our wrapper components around it (`DEC-44`). Try them on the dev-only
`/test/charts` page, which works in a plain browser and shows each one with and without data.

Code: `angular/src/app/shared/components/` (`donut-chart/`, `stacked-bar-chart/`, `chart-settings/`). Turning movements into totals is
`angular/src/app/shared/chart-data.ts`; what the charts share (look options, theme, legends) is `chart-look.ts`, next to it.

## The wrappers

```html
<app-donut-chart [movements]="monthMovements" [envelopes]="envelopes" [categories]="categories" />
<app-stacked-bar-chart
  [movements]="movements"
  [months]="months"
  [envelopes]="envelopes"
  [categories]="categories"
/>
```

|           | `app-donut-chart`                                      | `app-stacked-bar-chart`                                             |
| --------- | ------------------------------------------------------ | ------------------------------------------------------------------- |
| Shows     | Spending, income or cash flow per envelope or category | Spending, income or number of movements per month, stacked by group |
| Takes     | The movements to count (usually one month's)           | The movements and the months to show (`MonthRef[]`, oldest first)   |
| Selectors | "Currently showing: _variable_ per _group_", its own   | The same, plus "over the last N months"                             |
| Legend    | Ours, beside the donut, with amounts and percentages   | Ours, beside the bars                                               |
| Empty     | "Nothing to show for this month."                      | "No movements in this range."                                       |

Each wrapper takes Financely's data (movements, envelopes, categories), holds its own selectors and settings, and builds the chart
from `chart-data.ts`. Whoever uses it only loads the data. A screen that needs a chart without the selectors can get
a slimmer wrapper when it comes up.

A new kind of chart is a new wrapper: a component that takes Financely's data, a function in `chart-data.ts` (or
next to it) that turns it into rows, and the TanStack definition. Look up its mark in TanStack's
[catalog](https://tanstack.com/charts/catalog) first.

## Settings

The gear in each chart's header (`app-chart-settings`) opens a popover with its look options. The user's choice is
saved in `localStorage` (`DONUT_LOOK_KEY`, `BAR_LOOK_KEY`), one per kind of chart; the defaults are `DONUT_LOOK` and
`BAR_LOOK`, in each component.

| Option           | Donut  | Bars   | What it does                                                                                        |
| ---------------- | ------ | ------ | --------------------------------------------------------------------------------------------------- |
| `separators`     | **on** | **on** | A line in the card's colour between slices or segments                                              |
| `rounded`        | off    | **on** | Rounded corners on the slices; on the bars, only the top of each stack                              |
| `labels`         | off    |        | Percentages on the slices of 8% or more                                                             |
| `totals`         |        | **on** | Each bar's total above it                                                                           |
| `amounts`        |        | off    | Amounts, without the €, inside the segments of 12% or more of the tallest bar                       |
| `grid`           |        | **on** | Horizontal grid lines                                                                               |
| `strongAxis`     |        | off    | Axis text in the text colour instead of the muted one                                               |
| `dim`            | **on** | **on** | Fades the other slices, or the other months, on hover                                               |
| `thickness`      | medium | medium | `thin`, `medium` or `thick`: the ring, or the bars. A share of the space, so it follows the width   |
| `legend`         | ours   | ours   | `ours` (Standard), `tanstack` (Compact), `interactive` (Clickable: an item hides its group), `none` |
| `legendPosition` | side   | side   | `side` or `below`. Only for ours: TanStack's can't go on the side                                   |

With TanStack's legends, the donut shows its total below instead of in the middle, and both charts grow to make room.

```html
<app-chart-settings
  hlmCardAction
  thicknessLabel="Bars"
  [toggles]="toggles"
  [look]="look()"
  (lookChange)="setLook($event)"
/>
```

A new chart gives it a look that extends `ChartLook` (legend, its position and the thickness, which every chart has),
with its own options on top, all on/off, and a list of `LookToggle` with their labels. `readLook` and `saveLook`
(`chart-look.ts`) load and save it, only on a change, so whoever never touched the settings follows the defaults; a saved option or value that no longer exists is ignored.

## TanStack's data contract

A chart is a **definition** (`defineChart({...})`) passed to `<tanstack-chart [options]="...">`. The definition
holds the **marks** (the shapes: bars, arcs, lines…), the **scales** (how a value becomes a position, with its axis)
and the **colour** scale. There's no single series format: **each mark takes its own data** as its first argument,
and the shape of that data depends on the kind of mark.

| Marks                                       | Data                                                                               |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| Bars, lines, areas, dots (`barY`, `lineY`…) | Flat rows, one per drawn item: `{ month: 'Oct', key: 'e2', value: 11700 }`         |
| Pie and donut (`radialArc` after `pie`)     | Flat rows, one per slice; `pie(rows, { value: 'value' })` adds the angles          |
| Sankey (`sankeyDiagram`)                    | Two lists: nodes (`{ id }`) and links (`{ from, to, amount }`)                     |
| Treemap, sunburst (`treemap`…)              | Flat rows with a path (`'Food/Groceries'`) or an id and a `parentId`, plus a value |

Each mark maps fields of its rows to **channels**: `x`, `y`, `color` (which colour), `key` (a stable id per item),
and others per mark. A channel is a field name (`x: 'month'`) or a function (`(row) => row.month`). The rest of the
row is kept, so tooltips can read any field.

The stacked bars, for example, give one row per group and month, and bars at the same `x` stack on their own:

```ts
barY(rows, { x: 'month', y: 'value', color: 'key', key: (r) => `${r.key}|${r.month}` });
```

The donut gives one row per slice:

```ts
polar({
  marks: [
    radialArc(pie(slices, { value: 'value' }), {
      innerRadius: ({ radius }) => radius * 0.62,
      color: 'key',
      key: 'key',
    }),
  ],
});
```

**Colours** come from the definition's colour scale: `color: { domain: [keys…], range: [colours…] }`, in the same
order. A colour can be a CSS variable (`var(--color-envelope-2)`), so it follows the theme.

## Theme

- **Series colours** are set by each wrapper (`color.range`), from the envelope and category colours.
- **The tooltip** takes the popover roles: `tailwind.css` sets TanStack's `--ts-chart-tooltip-*` variables on the
  root.
- **Axis text and grid** take the roles through the definition's `theme` (`CHART_THEME` in `chart-look.ts`): muted
  foreground for the text, `--border` for the grid. TanStack also draws them at 68% and 11% opacity, whatever the
  colour, so `TICK_LABELS` and `GRID` set it to full. The tick labels' format is ours (`axis.ticks.format`).
- **Text on the chart** (percentages, amounts in segments) is near-black or near-white, whichever stands
  out more on its slice: `readableOn(color)`, a CSS relative colour, so it follows the theme. At least 4.1:1 on every
  envelope colour.

## Pitfalls

- **`options` must be a new object on every change.** TanStack only redraws when the input changes identity, so
  each wrapper builds it in a `computed`. Changing a field of the old one does nothing.
- **The tooltip is drawn outside the chart** (it may be portaled to the body), so its variables are set on the
  root, not on the chart.
- **`key` must come from the data**, not from the position: otherwise items swap places when the data changes.
- **A scale passed as a function gets its domain from the data,** even if the function sets one. To set it (the room
  for the totals above the tallest bar), pass the scale already built: `scaleLinear().domain([0, max])`.
- **Without `height`, the chart is 320px tall.** Width follows the container.
- **A polar scale nothing uses is an error.** The donut only gives the `angle` and `radius` scales when its labels are
  on, and the labels name them (`angleScale: 'angle'`). With the scales set and no labels, TanStack throws and the
  chart stays empty.
- **Movements per envelope can add up to more than there are:** a split movement counts in each of its envelopes
  (`DEC-45`). Per category or in total, it counts once.
- **Text marks join the tooltip.** The bars give their marks an `id` and the tooltip keeps only the `bars` points.
- **The clickable legend hides after the scales are worked out,** so hidden groups keep their colour. Whatever we
  compute ourselves (the donut's slices and total, the bar totals) is worked out from the visible keys, which the
  wrapper keeps in a `linkedSignal` that resets when the groups change. They only apply while the legend is
  `interactive`: with any other, nothing on screen could bring a hidden group back.
- **The donut's centre text and the legends are ours**, laid over or beside the chart in the wrapper's HTML. TanStack
  could draw them (`radialText`, `colorLegend`), but ours show the amounts and percentages.

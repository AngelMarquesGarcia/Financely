# Tooltips, popovers and hover cards

How to write them. Rules and the reasons behind them are in `overlays.md` (**Tooltip**, **Popover**,
**Hover card**, **Anchor**); the looks are in the design HTML, section 07. Try them on the dev-only
`/test/overlays` page.

All three are spartan's, declared in the template: no wrapper components and no opening call. Their
helm files (`angular/src/app/shared/ui/{tooltip,popover,hover-card}`) are ours and carry the theme's
look; edit those, not each use.

## Tooltip

```html
<button hlmBtn [hlmTooltip]="'Duplicate movement'">…</button>
<button hlmBtn hlmTooltip="Delete" position="bottom">…</button>

<!-- A template, for a few lines of formatted text -->
<span tabindex="0" [hlmTooltip]="split">Multiple</span>
<ng-template #split>
  <span class="flex justify-between gap-4">Groceries <span class="font-mono">40,00 €</span></span>
</ng-template>
```

`imports: [HlmTooltipImports]`. Inputs: `position` (`top` default, `right`, `bottom`, `left`),
`showDelay` (300ms by default, set in `hlm-tooltip.ts`), `hideDelay`, `tooltipDisabled`. Put it on
something focusable (a button, or `tabindex="0"`) so keyboard users get it too. Nothing clickable
inside.

A click on the trigger mutes its tooltip until the pointer enters again or the focus moves elsewhere on
the page (ours, `hlm-tooltip.ts`): when the click opens a dialog, closing it gives the focus back to the
trigger, and the tooltip would open and stay.

### Text that may not fit

```html
<app-cut-text [text]="movement.name" [notes]="['Tentative: waiting to be confirmed.']" />
```

`CutTextComponent` (`angular/src/app/shared/components/cut-text/`): one line of text, cut with "…". Its
tooltip has the whole text, only if it was cut, and then any `notes`, each on its own line. Nothing to
say, no tooltip. It can be focused only when it has notes. Use it instead of `truncate` with a `title`.
It's measured on hover or focus, so it needs a parent that limits its width (`min-w-0` in a flex row).
On `/test/movement`.

## Popover

```html
<hlm-popover #p="hlmPopover" side="right">
  <button hlmBtn variant="outline" hlmPopoverTrigger>New tag</button>
  <div hlmPopoverContent *hlmPopoverPortal="let ctx">
    <div hlmPopoverHeader><div hlmPopoverTitle>New tag</div></div>
    …fields…
    <div class="flex justify-end gap-2">
      <button hlmBtn size="sm" variant="ghost" (click)="p.close()">Cancel</button>
      <button hlmBtn size="sm" (click)="create(); p.close()">Create</button>
    </div>
  </div>
</hlm-popover>
```

`imports: [HlmPopoverImports]`. Inputs on `hlm-popover`:

| Input                         | Default     |                                                                                            |
| ----------------------------- | ----------- | ------------------------------------------------------------------------------------------ |
| `side`                        | `bottom`    | `top`, `right`, `bottom` or `left`; flips to the opposite side when there's no room. Ours. |
| `align`                       | `center`    | `start`, `center` or `end`: which edges line up with the trigger's.                        |
| `sideOffset`                  | 6           | Gap from the trigger in px (ours; spartan's is 0).                                         |
| `attachTo`                    | the trigger | An element to anchor to instead, for a popover opened from code.                           |
| `closeOnOutsidePointerEvents` | on          | Whether clicking outside closes it.                                                        |

The rest of spartan's inputs (`state`, `autoFocus`, `scrollStrategy`…) work as in spartan's docs.

- **Width:** 288px by default. Content that needs another width sets it on `hlmPopoverContent`
  (`class="w-60"`); Tailwind's merge replaces the default.
- **Closing from inside:** `p.close()` on the popover's template variable.
- **From code:** no trigger button; give it `[attachTo]="someElement"` and call `p.open()`.
- **Inputs inside** use the page's input style (`hlmInput`), not the dialog one: a popover is part of
  the page, not a dialog.

## Hover card

```html
<hlm-hover-card>
  <button hlmHoverCardTrigger type="button">Groceries</button>
  <hlm-hover-card-content *hlmHoverCardPortal>
    …preview…
    <a [routerLink]="…">Open envelope</a>
  </hlm-hover-card-content>
</hlm-hover-card>
```

`imports: [HlmHoverCardImports]`. Inputs on the trigger: `align` (spartan's name for the side:
`bottom` default, `top`, `left`, `right`), `showDelay` (300), `hideDelay` (500), `sideOffset` (5).
Same look and 288px width as a popover. What it shows must be reachable without hovering too.

## Pitfalls

- **`side` relies on a spartan method.** `HlmPopover` extends spartan's `BrnPopover` and overrides
  `getAttachPositions()`, which spartan's typings mark protected and don't document. If a spartan
  upgrade renames it, `side` silently stops working; `popover/hlm-popover.spec.ts` checks it exists.
- **The muted tooltip relies on a spartan signal** (`mutableTooltipDisabled`), not documented either;
  `tooltip/hlm-tooltip.spec.ts` checks it.
- **Template variable name.** Ours exports as `hlmPopover` (`#p="hlmPopover"`), not `brnPopover`.
- **Colours built from strings.** Tailwind only generates classes it finds written out in full, so
  `[class]="'bg-envelope-' + n"` produces nothing; use `[style.background]="'var(--color-envelope-' + n + ')'"`.

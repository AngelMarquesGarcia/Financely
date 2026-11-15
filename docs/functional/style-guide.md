# Style guide: "Paper, ink, lime"

Financely's visual rules in text form. **The source of truth is the design**,
`docs/claude-design-style-guide/Style Guide (standalone).html` (edit `Style Guide.dc.html` and
rebuild the standalone file from it). This file must say the same thing; for now it still describes
the app's current look, not the Café and Neon themes (see **Themes** in section 4). Its job is to give each
value a name and a role, and to write down the rules a mockup can't show.

## Tokens: where the values live

Every colour, font and type style is a variable defined once. Nothing else repeats a raw value.

- **App:** `angular/src/tailwind.css`.
  - *Palette* (`@theme`): raw values such as `--color-paper`. Each colour also becomes a Tailwind
    utility (`bg-paper`, `text-ink`, `border-stone`…).
  - *Roles* (`:root`): spartan's semantic names (`--background`, `--primary`, `--border`…) pointing
    at the palette.
  - *Type roles*: `--text-<role>` variables plus one `type-<role>` utility each, which sets family,
    size, line height, letter spacing and weight together.
  - Components use roles, meaning colours and `type-*` utilities, never hex.
- **Design HTML:** defines the same token names in its `:root`. The colour swatch labels and the
  contrast ratios are read from the live values. To preview an alternative, change a value there.
  Once you settle on it, copy it to `tailwind.css`.
- **Fonts:** IBM Plex Sans and Mono, bundled with `@fontsource` (listed under `styles` in
  `angular.json`). Never loaded from Google Fonts: the app must work offline.

**Principles** (from the design): high contrast, colour carries meaning, typographic hierarchy.
Lime is the only decorative colour, kept for selection and primary emphasis. Corners are near-square
(2–8px). Separation comes from thin borders, not shadows.

**Scope of the style-guide page** (agreed): generic building blocks with no data or logic of their own.
Domain components such as the movement list don't go on it.

---

## 1. Typography

Plex Sans for words; Plex Mono for numbers, dates, codes, amounts and section labels. Base text is
14px with a line height of 1.45.

| Utility | Font · size / weight | Extra |
| --- | --- | --- |
| `type-hero` | Mono 40/700 | Letter-spacing −0.02em, line height 1.05. Main balance; may shrink to 28px in narrow spots |
| `type-title` | Sans 32/700 | Letter-spacing −0.01em. Page titles |
| `type-stat` | Mono 24/700 | Stat values; coloured by sign |
| `type-card-title` | Sans 16/600 | Card and section titles |
| `type-body` | Sans 16/400 | Long text |
| `type-ui` | Sans 14/500 | Buttons, nav, filters. Buttons with a fill use 600 |
| `type-amount` | Mono 14/600 | Amounts in lists; coloured by sign |
| `type-label` | Mono 12/400, UPPERCASE | Letter-spacing 0.04em, muted colour. Section headers, stat captions |
| `type-caption` | Sans 12/400 | Muted colour. Hints, captions |

Capitalisation: sentence case everywhere ("Add movement"). The only exception is `type-label`,
which renders in caps.

## 2. Colour

### Palette

| Name | Hex | Token | Use |
| --- | --- | --- | --- |
| Paper | `#F4F1E8` | `--color-paper` | Page background; hover background |
| Light paper | `#FAF8F2` | `--color-paper-light` | Cards, popovers, sidebar |
| White | `#FFFFFF` | `--color-white` | **Inputs only** |
| Ink | `#17191C` | `--color-ink` | Text; primary buttons; tooltips and toasts; emphasis borders |
| Ink hover | `#2C2F33` | `--color-ink-hover` | Primary button hover |
| Graphite | `#5E5D57` | `--color-graphite` | Secondary text, labels, hints |
| Stone | `#D9D5CA` | `--color-stone` | 1px borders of cards and sections |
| Stone light | `#EAE6DB` | `--color-stone-light` | Lines between rows inside a card |
| Stone dark | `#B8B4A8` | `--color-stone-dark` | Input borders; dashed empty-state borders; secondary text on ink |
| Lime | `#C6F04A` | `--color-lime` | Selection, primary emphasis, focus ring, link underline |
| Lime hover | `#B5E032` | `--color-lime-hover` | Secondary button hover |
| Positive | `#16865B` | `--color-positive` | Income, rises |
| Negative | `#D73E33` | `--color-negative` | Expense, falls, destructive actions, errors (text and borders) |
| Negative hover | `#C03C32` | `--color-negative-hover` | Destructive button hover |
| Warning | `#E5A321` | `--color-warning` | Tentative, over budget |
| Information | `#3977D5` | `--color-info` | Info badges and toasts, charts |

Zero amounts and balances use ink.

### Roles

| Role | Points to |
| --- | --- |
| `--background` · `--muted` · `--accent` | paper |
| `--card` · `--popover` · `--sidebar` | light paper |
| `--field` | white (input backgrounds) |
| `--foreground` and every `*-foreground` | ink (except the two below) |
| `--muted-foreground` | graphite |
| `--primary` / `--primary-foreground` | ink / lime |
| `--secondary` / `--secondary-foreground` | lime / ink |
| `--destructive` | negative |
| `--border` · `--divider` · `--input` | stone · stone light · stone dark |
| `--ring` | lime |
| `--emphasis-border` | ink |
| `--chart-1…5` | positive (income), negative (spending), lime (saved), info, warning |

### Rules

- Text on paper or light paper is ink or graphite. Lime is never used as text on light
  backgrounds, only as a background behind ink, or as text on ink.
- Primary buttons: ink background, lime text. Selected navigation item: lime background, ink text.
- Warning and lime backgrounds take ink text. Positive, negative and info backgrounds take white text.
- Amounts: the sign and the colour always agree (see §7).

### Contrast

The design page computes these live from the tokens. Minimum for normal text is 4.5:1; large text
(24px, or 18.7px bold) can go down to 3:1.

| Pair | Ratio | Verdict |
| --- | --- | --- |
| Ink on paper | 15.6:1 | Pass |
| Lime on ink | 13.4:1 | Pass |
| Graphite on light paper | 6.2:1 | Pass |
| Positive on light paper | 4.3:1 | Large text only (see open question 1) |
| Negative on light paper | 4.3:1 | Large text only (see open question 1) |
| White on negative | 4.5:1 | Pass |
| White on info | 4.4:1 | Large text only (see open question 1) |
| Ink on warning | 8.0:1 | Pass |

### Palettes

| Item | Value |
| --- | --- |
| Envelope / tag colours (10) | `--color-envelope-1` … `-10`: `#C6F04A #3977D5 #16865B #D73E33 #E5A321 #6B4FD8 #0E8C99 #C93C86 #5C6B1F #17191C`. Some of these overlap the meaning colours. Kept on purpose; revisit if it turns out confusing |
| Charts | Income is positive, spending is negative, saved is lime with a 1px ink border. Legend: 8px squares |
| Dark mode | Not supported |

## 3. Spacing and layout

| Item | Value |
| --- | --- |
| Unit | 4px. Scale: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 |
| Page | 24px padding; content capped at 1440px, centred |
| Between page sections | 40px |
| Between cards | 16px |
| Card padding | 16px. Card header: 12px × 16px with a stone line below. List rows: 10px × 16px with a divider line between rows |
| Navigation | Undecided (the mockup shows a left sidebar with 36px items; ties into the pages decision) |
| Target screens | Designed for 1920×1080; must also look right on 4K. Minimum window width 1200px |

## 4. Shape and depth

| Token | Value | Used by |
| --- | --- | --- |
| `--radius-sm` | 2px | Tags, badges |
| `--radius-md` | 4px | Inputs, buttons, tooltips, toasts, nav items |
| `--radius-lg` | 6px | Cards, popovers |
| `--radius-xl` | 8px | Modals |

These are set directly in `tailwind.css`, because spartan's multiplied scale can't produce 2/4/6/8.
Borders are 1px stone by default. For **emphasis** (key panels, popovers, segmented controls,
outline buttons) they are 1px ink. **No shadows**: borders do the separation. Modals stand out
through a dimmed backdrop; the exact look gets settled with the modal frame (design HTML, section 06).

**Themes.** The design HTML now holds two themes: **Café** (light: cream, espresso, sage; soft
shadows, rounder corners) and **Neon** (dark: night, ink, lime; borders only). The theme is set with
`<html data-theme>`, always explicit: `index.html` sets `paper`, the look described in this file, so
the dashboard is unchanged; only the dev test pages switch to `cafe` or `neon` for now. Overlays use
theme roles (`--dlg-*`, `--toast-*`, `--backdrop`, `--success`, `--brand`). The theme's main colour is
`--brand` (the design HTML uses the same name), since spartan uses `--accent` for hover backgrounds.

**Scrollbars** follow the theme with the standard `scrollbar-color` (thumb in a border colour, track
transparent): stone dark here; taupe in Café and charcoal in Neon (design HTML).

## 5. Motion

| Token / item | Value |
| --- | --- |
| `--duration-fast` | 150ms, for hover and small changes |
| `--duration-overlay` | 200ms, for overlays opening |
| `--ease-standard` | ease-out |
| Spinner | One turn every 800ms, linear |
| "Reduce motion" OS setting | Respected: transitions and animations are turned off |

## 6. Icons

| Item | Value |
| --- | --- |
| Set | Lucide |
| Sizes | 16px inline, in nav items, buttons with text and toasts; 20px in card headers, icon-only buttons and empty states |
| Stroke width | 2 |

## 7. Data formatting

Data is always mono. The sign and the colour agree. Dates are always day, month, year.

| Case | Example | Colour |
| --- | --- | --- |
| Money | `1 234,56 €`: comma decimals, thin-space thousands, € after | Ink |
| Income in lists / cash flow | `+1 234,56 €` | Positive |
| Expense | `−1 234,56 €` (real minus sign) | Negative |
| Zero | `0,00 €` | Ink |
| Balances, saved | `1 358 €`, no "+" | Ink (hero balance: lime on ink) |
| Summary / dense views | `1 235 €` (no decimals) | By sign |
| Trend | `▲ 12%` / `▼ 4%` badge | Positive / negative background |
| Date in list | `28 Apr`; `3 Dec 2025` when not the current year | Muted |
| Full date | `28 Apr 2026` | Ink |
| Interface language | English | |

## 8. Components

| Component | Spec |
| --- | --- |
| Buttons: variants | **Primary**: ink background, lime text, 600. **Secondary**: lime background, ink text, ink border. **Outline**: transparent, ink border, 500, paper on hover. **Ghost**: transparent, no border, paper on hover. **Destructive**: negative background, white text, 600. **Link**: ink text, 2px lime underline offset by 4px |
| Links in text | Same as the Link button: ink text with a 2px lime underline. The only link style |
| Buttons: sizes | Small 32px (12px side padding) · default 36px (16px) · large 40px (20px) · icon-only 36×36 (outline style, 20px icon). Icon-to-text gap 8px |
| Segmented control | Joined options in an ink frame, 4px radius. The selected option is lime with an ink divider; the others are transparent with stone dividers. Small version in card headers: 12px text, selected is ink with lime text |
| Input | 36px high, white (`--field`), 1px stone-dark border, 12px padding. Label above (14/500) with a 6px gap; hint below (`type-caption`). Numbers in mono, with the € suffix inside on the right |
| Input: focus | 2px ink border plus a 3px lime ring |
| Input: error | 2px negative border; message below in negative, 12/500, saying what to do ("Enter a number, like 250.") |
| Card | Light paper, 1px stone border, 6px radius. Optional header with a title (`type-card-title`) and an action or 20px icon on the right |
| Tags | 24px high, transparent, 1px stone border, 2px radius, 12/500 text, 8px colour square before the name |
| Tags: ink (draft) | Same shape, ink background, white text, no border. Envelope colour 10 (ink) vanishes on it |
| Badges | Mono 12/600, 2px × 6px padding, 2px radius, solid fill: positive, negative, warning ("Tentative", ink text), info, or lime with an ink border ("New") |
| Tooltip | Ink background, paper text, 12px, 6px × 10px padding, a caret towards the anchor. Opens after 300ms |
| Toasts | `toast(type, title)`: one line, no body. Ink background, paper text 14/500, 4px coloured bar on the left and a 16px icon, both in the type's colour. **Success**: lime, `check`. **Error**: negative, `circle-x`. **Warning**: warning, `triangle-alert`. **Info**: info, `info`. Right slot: a mono countdown ("4s") in stone-dark. Last 4s, paused on hover; corner app-wide (default top-right); at most 3 visible, stack expanded |
| Popups | Same look as toasts, with a stone-dark × in the right slot instead of the countdown. `popup(type, title)` is one line; `popup(type, title, text)` is the big popup: 600 title, 13px stone-dark body below it |
| Repeated notification | A "×N" count before the right slot: mono 12/600, type-colour background, ink text |
| Toast alternatives (kept for comparison) | **Timer bar**: a 3px bar in the type colour along the bottom, shrinking over the toast's life, instead of the countdown. **Filled**: type-colour background with ink text (white text fails on lime and warning) |
| Alert · Confirm · Prompt (draft) | Ink background, 6px radius, 24px padding, 400px wide, centred over the dimmed backdrop. Title lime 16/600, body paper, no divider. **Confirm button**: lime background, ink text. **Cancel**: ink background, lime text, 1px lime border. **Destructive**: negative background, white text. **Focused button**: 2px ink gap plus a 2px lime ring. **Input**: ink background, 1px lime border (2px when focused), white text, stone-dark placeholder, lime label. **Input error**: 2px negative border; message in paper with a negative `circle-x` icon (negative text on ink is 3.9:1) |
| Popover | Light paper, 1px ink border, no shadow, 12px padding, 288px wide by default (the content can set another width). No caret. Hover cards look the same |
| Modal widths | Alert / Confirm / Prompt 400 · small 400 · **medium 560 (default)** · large 720 · extra-large 960 |
| Empty state | Card with a dashed stone-dark border, a 20px icon and a short message ("No movements this month") |
| Loading state | 20px spinner (stone ring, ink arc) and a mono "LOADING" label |
| Error state | Card with a negative border, the message in negative 500, and a small outline "Retry" button |

## 9. Writing

| Item | Value |
| --- | --- |
| Tone | Short and plain ("No movements this month") |
| Button labels | Verbs that say what happens ("Delete envelope", not "OK") |
| Error messages | What happened and what to do, with no codes ("Couldn't load movements.", "Enter a number, like 250.") |

---

## Known issues

- **Coloured text on light paper is under 4.5:1.** Kept as is for now (decided 2026-11-12).
  Positive and negative text on light-paper cards (where list amounts sit) is 4.3:1, and white
  text on info (info badges) is 4.4:1. All three pass only for large text. If it needs fixing,
  these are the smallest darkenings that pass on both light paper and white:

  | Token | Now | Alternative | Ratio |
  | --- | --- | --- | --- |
  | `--color-positive` | `#16865B` | `#157F56` | 4.7:1 on light paper |
  | `--color-negative` | `#D73E33` | `#D13429` | 4.7:1 on light paper, white on it 5.0:1 |
  | `--color-info` | `#3977D5` | `#2C6ED1` | white on it 4.6:1 |

  Each is a one-line change in `angular/src/tailwind.css` and in the design HTML's `:root` block.

- **Repeated-notification count is under 4.5:1 on error and info.** The "×N" count uses the type
  colour as background with ink text: success 13.4:1 and warning 8.0:1 pass, error 3.9:1 and info
  4.0:1 pass only for large text. The darker alternatives above make this worse (ink on `#D13429`
  is 3.6:1), since they move the colour towards ink. Possible fixes: paper text with a 1px border in
  the type colour instead of a fill (15.6:1), or white text on error only (4.5:1).

## Open questions

1. **Navigation layout.** Sidebar (as in the mockup) or top navbar: decided together with the pages.
2. **Modal look.** Backdrop colour and opacity, border, header layout: settled with the modal frame
   (design HTML, section 06).

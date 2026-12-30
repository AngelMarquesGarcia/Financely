# Style guide: Café and Neon

Financely's visual rules in text form, for its two themes: **Café** (light: cream, espresso, sage;
soft corners and shadows) and **Neon** (dark: night, ink, lime; square-ish corners, borders only).

**The source of truth is the design**,
`docs/functional/frontend/claude-design-style-guide/Style Guide (standalone).html` (edit `Style Guide.dc.html`
and rebuild the standalone file from it; its theme switch shows either theme). This file must say the
same thing. Its job is to give each value a name and a role, list what every theme uses for each role
(so the same thing never gets two different colours), and write down the rules a mockup can't show.

**Café is the default** (`index.html`).

## Tokens: where the values live

Every colour, font and type style is a variable defined once. Nothing else repeats a raw value.

- **App:** `angular/src/tailwind.css`.
  - _Palette_: raw values such as `--color-cream`. What only one theme has is in its block
    (`[data-theme='cafe']`, `[data-theme='neon']`). What both have is in `@theme`: fonts, type roles and
    motion, the same in both, and the meaning colours, envelopes and corners, with Café's values, which
    Neon's block overrides. Each colour in `@theme` also becomes a Tailwind utility (`text-positive`…).
  - _Roles_: spartan's semantic names (`--background`, `--primary`, `--border`…) plus ours (`--brand`,
    `--field`, `--dlg-*`…), pointing at the palette. Each theme block gives every one a
    value; the few that are the same in both (charts…) are on `:root`. Overlay roles are also
    Tailwind utilities through `@theme inline` (`bg-dlg-bg`, `text-dlg-title`…).
  - _Type roles_: `--text-<role>` variables plus one `type-<role>` utility each, which sets family,
    size, line height, letter spacing and weight together. Same in both themes.
  - Components use roles, meaning colours and `type-*` utilities, never hex and never a palette
    colour directly (a palette colour only exists in its own theme).
- **Design HTML:** defines the same token names in its `:root` (Café) and `[data-theme="neon"]`. The
  swatch labels and contrast ratios are read from the live values. To preview an alternative, change
  a value there. Once you settle on it, copy it to `tailwind.css`.
- **Fonts:** IBM Plex Sans and Mono, bundled with `@fontsource` (listed under `styles` in
  `angular.json`). Never loaded from Google Fonts: the app must work offline.

**Theme:** set with `<html data-theme="cafe|neon">`, always explicit (see **Theme** in
`overlays.md`). The theme's main colour is `--brand` (the design HTML uses the same name); spartan
already uses `--accent` for hover backgrounds.

**Principles** (from the design): colour carries meaning; the brand colour is the only decorative
colour (selection, primary actions, labels; in Café also highlight surfaces); typographic hierarchy.
Café: soft corners, thin warm borders, a light shadow on anything that floats. Neon: high contrast,
square-ish corners, thin borders instead of shadows.

**Scope of the style-guide page** (agreed): generic building blocks with no data or logic of their own.
Domain components such as the movement list don't go on it.

---

## 1. Typography

Same in both themes. Plex Sans for words; Plex Mono for numbers, dates, codes, amounts and section
labels. Base text is 14px with a line height of 1.45.

| Utility           | Font · size / weight   | Extra                                                                                      |
| ----------------- | ---------------------- | ------------------------------------------------------------------------------------------ |
| `type-hero`       | Mono 40/700            | Letter-spacing −0.02em, line height 1.05. Main balance; may shrink to 28px in narrow spots |
| `type-title`      | Sans 32/700            | Letter-spacing −0.01em. Page titles                                                        |
| `type-stat`       | Mono 32/700            | Stat values; coloured by sign. Shrinks to 26px in windows under ~1490px wide               |
| `type-total`      | Mono 24/700            | The total at the end of a breakdown; coloured by sign                                      |
| `type-card-title` | Sans 16/600            | Card and section titles                                                                    |
| `type-body`       | Sans 16/400            | Long text                                                                                  |
| `type-ui`         | Sans 14/500            | Buttons, nav, filters. Buttons with a fill use 600                                         |
| `type-amount`     | Mono 14/600            | Amounts in lists; coloured by sign                                                         |
| `type-label`      | Mono 12/400, UPPERCASE | Letter-spacing 0.04em, muted colour. Section headers, stat captions                        |
| `type-caption`    | Sans 12/400            | Muted colour. Hints, captions                                                              |

Capitalisation: sentence case everywhere ("Add movement"). The only exception is `type-label`,
which renders in caps.

## 2. Colour

### Palettes

Each theme's raw colours. Use them only through the roles below.

**Café**

| Name           | Hex       | Token                    | Use                                                   |
| -------------- | --------- | ------------------------ | ----------------------------------------------------- |
| Cream          | `#F3EDE2` | `--color-cream`          | Page background, hover                                |
| Light cream    | `#FBF8F2` | `--color-cream-light`    | Cards, dialogs, toasts, popovers                      |
| White          | `#FFFFFF` | `--color-white`          | Inputs only; text on brand and meaning fills          |
| Espresso       | `#2B221D` | `--color-espresso`       | Text, tooltips                                        |
| Mocha          | `#6E6158` | `--color-mocha`          | Secondary text                                        |
| Latte          | `#E3D9CA` | `--color-latte`          | Borders                                               |
| Latte light    | `#EEE7DB` | `--color-latte-light`    | Row dividers                                          |
| Taupe          | `#A08F7B` | `--color-taupe`          | Input and emphasis borders, scrollbars                |
| Sage           | `#526B50` | `--color-sage`           | Brand: primary buttons, selection, labels, focus ring |
| Sage hover     | `#455B43` | `--color-sage-hover`     | Brand hover                                           |
| Sage soft      | `#E4E9DF` | `--color-sage-soft`      | Secondary buttons, hover on brand                     |
| Sage softer    | `#D6DFD3` | `--color-sage-softer`    | Secondary button hover                                |
| Sage on        | `#E8EEE5` | `--color-sage-on`        | Muted text on sage surfaces (highlight labels)        |
| Clay           | `#80604A` | `--color-clay`           | Second brand colour: charts (saved), envelopes        |
| Positive       | `#2F7468` | `--color-positive`       | Income (teal, kept away from sage)                    |
| Negative       | `#B14A30` | `--color-negative`       | Expense, destructive, errors (terracotta)             |
| Negative hover | `#973D27` | `--color-negative-hover` | Destructive button hover                              |
| Warning        | `#C08A2E` | `--color-warning`        | Tentative, over budget (ochre)                        |
| Information    | `#52677D` | `--color-info`           | Info, charts (slate)                                  |

The design also has a **brown** alternative for Café (`data-accent="brown"`: clay as the brand, sage
as the second colour, moss `#3F7A4C` as positive). Not in the app.

**Neon**

| Name           | Hex       | Token                    | Use                                                       |
| -------------- | --------- | ------------------------ | --------------------------------------------------------- |
| Night          | `#0E0F11` | `--color-night`          | Page background                                           |
| Ink            | `#17191C` | `--color-ink`            | Cards, dialogs, inputs; text on lime                      |
| Raised ink     | `#23262A` | `--color-ink-raised`     | Toasts, tooltips, modal bands                             |
| Ink hover      | `#2C2F33` | `--color-ink-hover`      | Hover                                                     |
| Charcoal       | `#34383E` | `--color-charcoal`       | Borders, scrollbars                                       |
| Charcoal light | `#25282C` | `--color-charcoal-light` | Row dividers                                              |
| Paper          | `#F4F1E8` | `--color-paper`          | Main text, emphasis and popover borders                   |
| Stone dark     | `#B8B4A8` | `--color-stone-dark`     | Secondary text                                            |
| White          | `#FFFFFF` | `--color-white`          | Text on destructive fills; text in dialog inputs          |
| Lime           | `#C6F04A` | `--color-lime`           | Brand: primary buttons, titles, labels, inputs, selection |
| Lime hover     | `#B5E032` | `--color-lime-hover`     | Brand hover                                               |
| Positive       | `#3DBB82` | `--color-positive`       | Income (bright green)                                     |
| Negative       | `#F0675B` | `--color-negative`       | Expense, errors (bright red, as text)                     |
| Negative hover | `#C03C32` | `--color-negative-hover` | Destructive button hover                                  |
| Destructive    | `#D73E33` | `--color-destructive`    | Destructive fills (white text needs the darker red)       |
| Warning        | `#E5A321` | `--color-warning`        | Tentative, over budget                                    |
| Information    | `#6B9EEB` | `--color-info`           | Info, charts                                              |

### Roles

What each role is for, and what it is in each theme. A new design need goes to an existing role
first; add a role only when nothing here means the same thing.

**Surfaces and text**

| Role                                 | Used for                                                 | Café                   | Neon              |
| ------------------------------------ | -------------------------------------------------------- | ---------------------- | ----------------- | ---- |
| `--background`                       | Page background                                          | cream                  | night             |
| `--foreground`                       | Main text                                                | espresso               | paper             |
| $1                                   | `--card-shadow`                                          | Card shadow            | soft small        | none |
| `--popover` / `--popover-foreground` | Popovers, hover cards                                    | light cream / espresso | ink / paper       |
| `--field`                            | Input backgrounds                                        | white                  | ink               |
| `--muted`                            | Muted backgrounds (spartan)                              | cream                  | ink               |
| `--muted-foreground`                 | Secondary text, labels, hints                            | mocha                  | stone dark        |
| `--accent` / `--accent-foreground`   | Hover backgrounds (spartan's name)                       | cream / espresso       | ink hover / paper |
| `--hover`                            | Hover background (rows, nav items)                       | cream                  | ink hover         |
| `--label-foreground`                 | Form labels                                              | sage                   | lime              |
| `--highlight-bg` / `--highlight-fg`  | Highlight surfaces (hero balance card)                   | sage / white           | raised ink / lime |
| `--highlight-label`                  | Labels on a highlight surface                            | sage on                | stone dark        |
| `--tentative-tint`                   | How much warning colour a tentative movement's row has   | 25%                    | 20%               |
| `--selected-tint`                    | How much info colour a selected movement's row has       | 18%                    | 20%               |
| `--on-light`                         | Dark text on light fills of any colour                   | espresso               | ink               |
| `--on-warning`                       | Text on a warning-colour fill (white doesn't read on it) | espresso               | ink               |

**Brand and actions**

| Role                                         | Used for                                                                                 | Café                          | Neon                    |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------- | ----------------------- |
| `--brand` / `--brand-foreground`             | The theme's main colour; text on it                                                      | sage / white                  | lime / ink              |
| `--brand-hover`                              | Brand fills on hover                                                                     | sage hover                    | lime hover              |
| `--brand-soft`                               | Soft brand surface, hover on brand outlines                                              | sage soft                     | ink                     |
| `--brand-softer`                             | Hover on a soft brand surface                                                            | sage softer                   | ink hover               |
| `--brand-on`                                 | Muted text on a brand surface                                                            | sage on                       | stone dark              |
| `--brand-2`                                  | Second brand colour (charts: saved)                                                      | clay                          | lime                    |
| `--brand-text`                               | Brand colour used as text (falls back to the normal text colour in a faint modal colour) | sage                          | lime                    |
| `--primary` / `--primary-foreground`         | Primary buttons                                                                          | sage / white                  | lime / ink              |
| `--primary-hover`                            | Primary button hover                                                                     | sage hover                    | lime hover              |
| `--secondary` / `--secondary-foreground`     | Secondary buttons                                                                        | sage soft / sage              | ink / lime              |
| `--secondary-border` · `--secondary-hover`   | Secondary button border; hover                                                           | sage soft · sage softer       | lime · ink hover        |
| `--destructive` / `--destructive-foreground` | Destructive buttons                                                                      | negative (terracotta) / white | destructive red / white |
| `--ring`                                     | Focus ring                                                                               | sage                          | lime                    |
| `--success`                                  | Success notifications                                                                    | positive (teal)               | lime                    |

**Borders**

| Role                | Used for                                                  | Café        | Neon           |
| ------------------- | --------------------------------------------------------- | ----------- | -------------- |
| `--border`          | 1px borders of cards and sections                         | latte       | charcoal       |
| `--divider`         | Lines between rows inside a card                          | latte light | charcoal light |
| `--input`           | Input borders                                             | taupe       | lime           |
| `--emphasis-border` | Emphasis: key panels, segmented controls, outline buttons | taupe       | paper          |
| `--scrollbar-thumb` | Scrollbar thumb (track transparent)                       | taupe       | charcoal       |

**Meaning colours** (the palette tokens themselves, redefined per theme)

| Token                    | Used for                                  | Café      | Neon      |
| ------------------------ | ----------------------------------------- | --------- | --------- |
| `--color-positive`       | Income, rises                             | `#2F7468` | `#3DBB82` |
| `--color-negative`       | Expense, falls, errors (text and borders) | `#B14A30` | `#F0675B` |
| `--color-negative-hover` | Destructive button hover                  | `#973D27` | `#C03C32` |
| `--color-warning`        | Tentative, over budget                    | `#C08A2E` | `#E5A321` |
| `--color-info`           | Info badges and notifications, charts     | `#52677D` | `#6B9EEB` |

**Charts**

| Role        | Used for | Café               | Neon               |
| ----------- | -------- | ------------------ | ------------------ |
| `--chart-1` | Income   | positive           | positive           |
| `--chart-2` | Spending | negative           | negative           |
| `--chart-3` | Saved    | `--brand-2` (clay) | `--brand-2` (lime) |
| `--chart-4` | Other    | info               | info               |
| `--chart-5` | Other    | warning            | warning            |

**Sidebar** (spartan's; the navigation layout is still open)

| Role                                                 | Café                   | Neon              |
| ---------------------------------------------------- | ---------------------- | ----------------- |
| `--sidebar` / `--sidebar-foreground`                 | light cream / espresso | ink / paper       |
| `--sidebar-primary` / `--sidebar-primary-foreground` | sage / white           | lime / ink        |
| `--sidebar-accent` / `--sidebar-accent-foreground`   | cream / espresso       | ink hover / paper |
| `--sidebar-border` / `--sidebar-ring`                | latte / sage           | charcoal / lime   |

**Overlays: dialogs** (blocking presets and the modal frame)

| Role                                       | Used for                         | Café                      | Neon                    |
| ------------------------------------------ | -------------------------------- | ------------------------- | ----------------------- |
| `--backdrop`                               | Dimmed layer behind dialogs      | espresso at 35%           | black at 45%            |
| `--dlg-bg` / `--dlg-fg`                    | Dialog surface and text          | light cream / espresso    | ink / paper             |
| `--dlg-border`                             | Dialog border, hairlines         | latte                     | charcoal                |
| `--dlg-shadow`                             | Dialog shadow                    | soft large                | none                    |
| `--dlg-title` · `--dlg-label`              | Titles, form labels              | sage                      | lime                    |
| `--overlay-muted`                          | Descriptions, the ×              | mocha                     | stone dark              |
| `--dlg-band`                               | Header/footer band (modal looks) | cream                     | raised ink              |
| `--dlg-field` / `--dlg-field-fg`           | Inputs in dialogs                | white / espresso          | ink / white             |
| `--dlg-input`                              | Input border in dialogs          | taupe                     | lime                    |
| `--dlg-focus-border` · `--dlg-ring`        | Focused input border; focus ring | sage                      | lime                    |
| `--dlg-caret`                              | Text caret in dialog inputs      | sage                      | lime                    |
| `--dlg-confirm` / `-foreground` / `-hover` | Confirm button                   | sage / white / sage hover | lime / ink / lime hover |
| `--dlg-cancel-bg` / `-fg` / `-border`      | Cancel button                    | transparent / sage / sage | ink / lime / lime       |
| `--dlg-cancel-hover`                       | Cancel button hover              | sage soft                 | ink hover               |

The brand-derived dialog roles (title, label, focus, ring, confirm, cancel) follow `--brand`, so a
modal with `colorScope="all"` recolours them all (see `modals.md`).

**Overlays: notifications, popovers, tooltips**

| Role                                    | Used for                                       | Café                   | Neon               |
| --------------------------------------- | ---------------------------------------------- | ---------------------- | ------------------ |
| `--toast-bg` / `--toast-fg`             | Toast and popup surface and text               | light cream / espresso | raised ink / paper |
| `--toast-border`                        | Toast border                                   | latte                  | charcoal           |
| `--toast-shadow`                        | Toast shadow                                   | soft medium            | none               |
| `--toast-count-foreground`              | "×N" text on the type colour (`--on-semantic`) | white                  | ink                |
| `--toast-count-foreground-warning`      | "×N" text on warning                           | espresso               | ink                |
| `--popover-border` · `--popover-shadow` | Popovers and hover cards                       | latte · soft medium    | paper · none       |
| `--raised` / `--raised-foreground`      | Raised surfaces: tooltips, the dark tag        | espresso / cream       | raised ink / paper |
| `--raised-border`                       | Raised surface border                          | espresso               | charcoal           |

### Rules

- Text on the page and on cards is `--foreground` or `--muted-foreground`.
- **Café:** the brand colour works both ways: as text on cream and white, and as a surface behind
  white text. Primary buttons, selected navigation and highlight surfaces: sage background, white
  text. Secondary buttons: sage soft background, sage text.
- **Neon:** lime is text on ink, or a surface behind ink text; never text on a light surface. Primary
  buttons: lime background, ink text. Secondary buttons: ink background, lime text and border.
- Warning backgrounds take dark text (`--on-light`). Positive, negative and info backgrounds take
  white text in Café and ink text in Neon.
- Destructive fills: Café uses negative itself; Neon uses the darker `--color-destructive`, since
  white on Neon's bright negative fails.
- Amounts: the sign and the colour always agree (see §7).

### Contrast

Computed from the values above (the design page computes them live). Minimum for normal text is
4.5:1; large text (24px, or 18.7px bold) can go down to 3:1; borders that identify a control, 3:1.
Accepted exceptions: the amounts on a tentative row (the red: 4.0:1 in Café, 3.9:1 in Neon), so
that the tint can be told from a greyed out row; and on a selected one (the red: 4.0:1 in Café, 4.1:1
in Neon; the secondary text, 4.4:1 in Café), which also has a bar in the info colour at its left.

| Café pair                          | Ratio  |     | Neon pair                  | Ratio  |
| ---------------------------------- | ------ | --- | -------------------------- | ------ |
| Espresso on cream                  | 13.4:1 |     | Paper on night             | 17.0:1 |
| Mocha on light cream               | 5.6:1  |     | Paper on ink               | 15.6:1 |
| White on sage                      | 5.9:1  |     | Stone dark on ink          | 8.5:1  |
| Sage on light cream                | 5.5:1  |     | Lime on ink                | 13.4:1 |
| Sage on sage soft                  | 4.8:1  |     | Ink on lime                | 13.4:1 |
| Positive on light cream            | 5.2:1  |     | Positive on ink            | 7.2:1  |
| Negative on light cream            | 5.1:1  |     | Negative on ink            | 5.7:1  |
| White on negative                  | 5.4:1  |     | Info on ink                | 6.5:1  |
| White on info                      | 5.8:1  |     | White on destructive       | 4.5:1  |
| Espresso on warning                | 5.1:1  |     | Paper on raised ink        | 13.5:1 |
| Cream on espresso (tooltip)        | 13.4:1 |     | Ink on negative (×N count) | 5.7:1  |
| Taupe on white (input border, 3:1) | 3.1:1  |     | Ink on info (×N count)     | 6.5:1  |

Everything passes in both themes.

### Envelope and tag palette

Ten colours, `--color-envelope-1` … `-10`, redefined per theme.

| Theme | Colours                                                                           |
| ----- | --------------------------------------------------------------------------------- |
| Café  | `#526B50 #80604A #52677D #876078 #A16B43 #657C78 #C08A2E #B0646A #7A7642 #2B221D` |
| Neon  | `#C6F04A #3977D5 #16865B #D73E33 #E5A321 #6B4FD8 #0E8C99 #C93C86 #5C6B1F #F4F1E8` |

Some overlap the meaning colours; kept on purpose, revisit if it turns out confusing. Neon's 10th is
paper, not ink: ink would vanish on Neon's ink cards.

**Charts:** income is `--chart-1`, spending `--chart-2`, saved `--chart-3`. Legend: 8px squares. How to draw one: `charts.md`.

## 3. Spacing and layout

Same in both themes.

| Item                  | Value                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Unit                  | 4px. Scale: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64                                                             |
| Page                  | 24px padding; content capped at 1440px, centred                                                             |
| Between page sections | 40px                                                                                                        |
| Between cards         | 16px                                                                                                        |
| Card padding          | 16px. Card header: 12px × 16px with a border line below. List rows: 10px × 16px with a divider between rows |
| Navigation            | Undecided (the mockup shows a left sidebar with 36px items; ties into the pages decision)                   |
| Target screens        | Designed for 1920×1080; must also look right on 4K. Minimum window width 1200px                             |

## 4. Shape and depth

| Token         | Café | Neon | Used by                                      |
| ------------- | ---- | ---- | -------------------------------------------- |
| `--radius-sm` | 4px  | 2px  | Tags, badges                                 |
| `--radius-md` | 8px  | 4px  | Inputs, buttons, tooltips, toasts, nav items |
| `--radius-lg` | 12px | 6px  | Cards, popovers                              |
| `--radius-xl` | 16px | 8px  | Modals                                       |
| `--radius`    | 12px | 6px  | spartan's base radius                        |

Set directly in `tailwind.css`, because spartan's multiplied scale can't produce these. Neon uses the
`@theme` values; Café overrides them.

**Shadows.** Neon has none: borders do the separation. Café has three soft shadows (espresso-tinted):

| Token              | Value                                  | Used by                       |
| ------------------ | -------------------------------------- | ----------------------------- |
| `--shadow-soft-sm` | `0 1px 2px rgba(43,34,29,.05)`         | Cards (design)                |
| `--shadow-soft-md` | `0 8px 20px -8px rgba(43,34,29,.18)`   | Toasts, popovers, hover cards |
| `--shadow-soft-lg` | `0 24px 48px -16px rgba(43,34,29,.30)` | Dialogs (presets and modals)  |

Borders are 1px `--border` by default; for **emphasis** (key panels, segmented controls, outline
buttons), 1px `--emphasis-border`. Dialogs stand out through the backdrop (plus the large shadow in
Café).

## 5. Motion

| Token / item               | Value                                                |
| -------------------------- | ---------------------------------------------------- |
| `--duration-fast`          | 150ms, for hover and small changes                   |
| `--duration-overlay`       | 200ms, for overlays opening                          |
| `--ease-standard`          | ease-out                                             |
| Spinner                    | One turn every 800ms, linear                         |
| "Reduce motion" OS setting | Respected: transitions and animations are turned off |

## 6. Icons

| Item         | Value                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Set          | Lucide                                                                                                            |
| Sizes        | 16px inline, in nav items, buttons with text and toasts; 20px in card headers, icon-only buttons and empty states |
| Stroke width | 2                                                                                                                 |

## 7. Data formatting

Data is always mono. The sign and the colour agree. Dates are always day, month, year.

| Case                        | Example                                                     | Colour                                            |
| --------------------------- | ----------------------------------------------------------- | ------------------------------------------------- |
| Money                       | `1 234,56 €`: comma decimals, thin-space thousands, € after | Foreground                                        |
| Income in lists / cash flow | `+1 234,56 €`                                               | Positive                                          |
| Expense                     | `−1 234,56 €` (real minus sign)                             | Negative                                          |
| Zero                        | `0,00 €`                                                    | Foreground                                        |
| Balances, saved             | `1 358 €`, no "+"                                           | Foreground (hero balance: on a highlight surface) |
| Summary / dense views       | `1 235 €` (no decimals)                                     | By sign                                           |
| Trend                       | `▲ 12%` / `▼ 4%` badge                                      | Positive / negative background                    |
| Date in list                | `28 Apr`; `3 Dec '25` when not the current year             | Muted                                             |
| Full date                   | `28 Apr 2026`                                               | Foreground                                        |
| Interface language          | English                                                     |                                                   |

## 8. Components

Specs by role, so they hold in both themes; where the themes differ, both are given.

| Component                                | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buttons: variants                        | **Primary**: `--primary` background and text, 600. **Secondary**: `--secondary` background and text (Neon adds a lime border). **Outline**: transparent, `--emphasis-border`, 500, `--accent` on hover. **Ghost**: transparent, no border, `--accent` on hover. **Destructive**: `--destructive` background, white text, 600. **Link**: foreground text, 2px brand underline offset by 4px                                                                                                                                                                                                         |
| Links in text                            | Same as the Link button: foreground text with a 2px `--brand` underline. The only link style                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Buttons: sizes                           | Small 32px (12px side padding) · default 36px (16px) · large 40px (20px) · icon-only 36×36 (outline style, 20px icon). Icon-to-text gap 8px                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Segmented control                        | Joined options in an emphasis-border frame, `--radius-md`. The selected option is the brand fill; the others transparent with border dividers. spartan's `hlm-toggle-group`, `variant="outline"`                                                                                                                                                                                                                                                                                                                                                                                                   |
| Input                                    | 36px high, `--field` background, 1px `--input` border (Café white with taupe; Neon ink with lime), 12px padding. Label above (14/500) with a 6px gap; hint below (`type-caption`). Numbers in mono, with the € suffix inside on the right                                                                                                                                                                                                                                                                                                                                                          |
| Select                                   | spartan's, with the input's look (`--field`, 1px `--input` border) and `--hover` on hover; 36px high, 32px with `size="sm"`. Its list is a popover (`--popover`, `--popover-border`, `--popover-shadow`) with a check on the chosen option. `<app-select-menu>` is the short way for a fixed list of options. Typeable, multiple and month selectors share the look (`selectors.md`)                                                                                                                                                                                                               |
| Input: focus                             | Café: sage border plus ring. Neon: paper border plus lime ring                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Input: error                             | 2px negative border; message below in negative, 12/500, saying what to do ("Enter a number, like 250.")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Card                                     | `--card`, 1px `--border`, `--radius-lg`. Café adds the small soft shadow. Optional header with a title (`type-card-title`) and an action or 20px icon on the right                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Stat card                                | A card with 20px padding: title (`type-label`), what it covers (`type-caption`), then the figure in `type-stat`. The highlighted one (Balance) uses the highlight surface and `type-hero`. A 16px warning icon at the top right when tentative movements count in it, explained on hover. A click opens the breakdown in a modal (look 4): one row per envelope, the total, and the explanation in the footer, with no Close button                                                                                                                                                                |
| Small stat cards                         | A card with a 4px stripe on the left (brand by default): name in `type-ui` and figure in `type-total` beside it, or `type-label` over it; or the highlight surface, with no stripe. The collapsible one is a line with a short stripe, the figure in `type-amount` and a chevron, and opens in place                                                                                                                                                                                                                                                                                               |
| Summaries                                | A card with no padding of its own: names in 14px text, figures in `type-amount`, results in `--foreground` and the rest coloured by sign. A number of things next to a name: mono 12px on `--muted`, 1px `--border`, 6px at the sides, `--radius-sm`, explained on hover (`summaries.md`)                                                                                                                                                                                                                                                                                                          |
| Modal banners                            | Across the whole modal, under the header; danger above warning. Danger: `--destructive` fill, `--destructive-foreground` text, `circle-alert`. Warning: `--color-warning` fill, `--on-warning` text, `triangle-alert`; its button filled with `--on-warning`, text in the warning colour. 16px icon, 14px text, 12px × 24px padding (`movements.md`)                                                                                                                                                                                                                                               |
| Tags                                     | 24px high, transparent, 1px `--border`, `--radius-sm`, 12/500 text, 8px colour square before the name. Also for envelopes and categories; without a colour, no square. When a click removes it, struck through at 60% on hover                                                                                                                                                                                                                                                                                                                                                                     |
| Tags: dark (draft)                       | Same shape. Café: espresso surface, cream text. Neon: raised ink, paper text, charcoal border                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Badges                                   | Mono 12/600, 2px × 6px padding, `--radius-sm`, solid fill: positive, negative, warning ("Tentative", dark text), info, or brand ("New")                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Tooltip                                  | `--raised` surface and text, 1px `--raised-border`, 12px text, 6px × 10px padding, `--radius-md`, a caret towards the anchor. Opens after 300ms                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Toasts                                   | `toast(type, title)`: one line, no body. `--toast-bg` surface and text, 1px `--toast-border`, `--toast-shadow`, 14/500, a 4px bar on the left and a 16px icon, both in the type's colour. **Success**: `--success`, `check`. **Error**: negative, `circle-x`. **Warning**: warning, `triangle-alert`. **Info**: info, `info`. Right slot: a mono countdown ("4s") in muted text. Last 4s, paused on hover; corner app-wide (default top-right); at most 15 visible, stack expanded                                                                                                                 |
| Popups                                   | Same look as toasts, with a muted × in the right slot instead of the countdown. `popup(type, title)` is one line; `popup(type, title, text)` is the big popup: 600 title, 13px muted body below it                                                                                                                                                                                                                                                                                                                                                                                                 |
| Repeated notification                    | A "×N" count before the right slot: mono 12/600, type-colour background, `--toast-count-foreground` text (`-warning` on warning)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Toast alternatives (kept for comparison) | **Timer bar**: a 3px bar in the type colour along the bottom, shrinking over the toast's life, instead of the countdown. **Filled**: type-colour background with dark or white text                                                                                                                                                                                                                                                                                                                                                                                                                |
| Alert · Confirm · Prompt                 | `--dlg-bg` surface and text, 1px `--dlg-border`, `--dlg-shadow`, `--radius-lg`, 24px padding, 400px wide, centred over the backdrop. Title `--dlg-title` 16/600. **Confirm button**: `--dlg-confirm`. **Cancel**: `--dlg-cancel-bg` background, brand text and border. **Destructive**: `--destructive`, white text. **Focused button**: 2px gap in the dialog colour plus a 2px `--dlg-ring` ring. **Input**: `--dlg-field`, 1px `--dlg-input` border (2px `--dlg-focus-border` when focused), `--dlg-label` label. **Input error**: 2px negative border; message with a negative `circle-x` icon |
| Modal                                    | The frame (`modals.md`): `--dlg-bg` surface, `--radius-xl`, `--dlg-shadow`. Header and footer looks from design section 06 (bands in `--dlg-band`, lines in `--brand`, hairlines in `--dlg-border`)                                                                                                                                                                                                                                                                                                                                                                                                |
| Modal widths                             | Alert / Confirm / Prompt 400 · **medium 560 (default)** · large 720 · extra-large 960 · full (the window minus a 32px margin)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Popover · hover card                     | `--popover` surface and text, 1px `--popover-border`, `--popover-shadow` (Café: latte and a soft shadow; Neon: paper, no shadow), `--radius-lg`, 12px padding, 288px wide by default (the content can set another width). No caret. Fields inside use the page's input style                                                                                                                                                                                                                                                                                                                       |
| Empty state                              | Card with a dashed `--input` border, a 20px icon and a short message ("No movements this month")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Loading state                            | 20px spinner (border ring, foreground arc) and a mono "LOADING" label                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Error state                              | Card with a negative border, the message in negative 500, and a small outline "Retry" button                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

## 9. Writing

| Item           | Value                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| Tone           | Short and plain ("No movements this month")                                                           |
| Button labels  | Verbs that say what happens ("Delete envelope", not "OK")                                             |
| Error messages | What happened and what to do, with no codes ("Couldn't load movements.", "Enter a number, like 250.") |

---

## Design vs app

The design HTML is the source of truth; `tailwind.css` follows its role names and values (unified on
2026-11-15). Remaining differences, on purpose:

- **Roles only in the app**, for things the design draws with general roles: `--dlg-field`,
  `--dlg-input`, `--dlg-confirm*`, `--dlg-shadow`, `--toast-shadow`, `--toast-count-foreground*`,
  `--brand-text`, `--on-light`, plus spartan's own (`--muted`, `--accent`, `--popover`, sidebar,
  charts). New ones go to the design first.
- **Backdrop:** the design paints it as an opaque stage (background mixed with the dim colour); the
  app uses the dim colour over the page with transparency. Same result over the page background.
- **Shadows:** the design calls them `--shadow-sm/md/lg`; the app uses `--shadow-soft-*` because
  Tailwind already owns `--shadow-*` for its utilities.
- **Brown accent:** the design's alternative Café accent (`data-accent="brown"`) isn't in the app.

## Open questions

1. **Navigation layout.** Sidebar (as in the mockup) or top navbar: decided together with the pages.
2. **Theme setting.** Café is the default (user, 2026-12-16). A setting to choose Neon comes later;
   until then the dashboard has a selector, and whether it stays is decided with the navbar.

# Style guide — decisions template

The single source of truth for Financely's look. Fill the **Your choice** column wherever you want
something different; an empty cell means "keep the default". Defaults are what the app ships with today:
spartan/ui's `neutral` theme plus Tailwind 4's built-in scales. Once decided, these values become CSS
variables in `angular/src/tailwind.css`, so changing one there restyles every component.

Colours are given as hex for readability (spartan stores them in `oklch`, the conversion is mechanical).

**Scope of the style-guide page** (Agreed): generic building blocks with no data or logic of their own
(buttons, inputs, cards, tags, every overlay). Domain components such as the movement list don't go on
it.

---

## 1. Typography

| Item | Default | Your choice |
| --- | --- | --- |
| Font family | System UI font (Segoe UI on Windows) | |
| Numbers font feature | Tabular (equal-width) digits in amounts and tables | |
| Base UI text size | 14px (Tailwind `text-sm`; dense desktop UI) | |
| Body / long text size | 16px (`text-base`) | |
| Small text (captions, hints) | 12px (`text-xs`) | |
| Card / section title | 16px semibold | |
| Page title | 24px bold (`text-2xl`) | |
| Large figures (stat values) | 20px bold; 30px in modals | |
| Weights used | 400 regular · 500 medium · 600 semibold · 700 bold | |
| Line height | Tailwind defaults (≈1.4–1.5) | |
| Capitalisation | Sentence case everywhere ("Add movement", not "Add Movement") | |

## 2. Colour

### Surfaces and text

| Role | Default | Your choice |
| --- | --- | --- |
| Page background | `#ffffff` | |
| Card / popover background | `#ffffff` | |
| Muted surface (secondary areas, hover) | `#f5f5f5` | |
| Text | `#0a0a0a` | |
| Secondary text | `#737373` | |
| Border / input border | `#e5e5e5` | |
| Focus ring | `#a1a1a1` | |

### Brand

| Role | Default | Your choice |
| --- | --- | --- |
| Primary (main buttons, selected states) | `#171717` (near-black; spartan neutral) | |
| Text on primary | `#fafafa` | |
| Accent (optional second brand colour) | none | |

### Meaning (finance-specific; spartan doesn't define these, except destructive)

| Role | Default | Current dashboard | Your choice |
| --- | --- | --- | --- |
| Positive / income | `#16a34a` | `#1c8a4d` | |
| Negative / expense | `#dc2626` | `#d23b2b` | |
| Destructive actions (delete buttons) | `#e7000b` | — | |
| Warning (tentative, over budget) | `#f59e0b` | `#e8a33d` | |
| Info | `#2563eb` | `#2f6bf6` | |
| Zero / neutral amounts | text colour | text colour | |

### Palettes

| Item | Default | Your choice |
| --- | --- | --- |
| Envelope / category colours | 10 colours: `#2f6bf6 #1c8a4d #d23b2b #6b5cf5 #e8a33d #0f9aa8 #d1478c #7a8b3a #b4632a #3b5b8c` (current dashboard) | |
| Chart series colours | spartan's 5 chart colours, or reuse the envelope palette | |
| Dark mode | Not supported for now (spartan's dark theme exists but is unused) | |

## 3. Spacing and layout

| Item | Default | Your choice |
| --- | --- | --- |
| Spacing unit | 4px (Tailwind scale: 4, 8, 12, 16, 24, 32…) | |
| Padding inside cards | 16px (24px for large cards) | |
| Gap between cards | 16px | |
| Page margin | 24px | |
| Target screens | Designed for 1920×1080; must also look right on 4K | |
| Minimum window width | 1200px | |
| Content width on wide screens | Full width, or capped (currently capped at 1440px) | |

## 4. Shape and depth

| Item | Default | Your choice |
| --- | --- | --- |
| Base corner radius | 10px (spartan `--radius`) | |
| Small elements (inputs, buttons, tags) | 6–8px | |
| Cards, popovers | 10–12px | |
| Modals | 14px | |
| Pills / avatars | Fully rounded | |
| Border width | 1px | |
| Shadows | Cards: none or very subtle · Dropdowns/popovers: medium · Modals: large | |

## 5. Motion

| Item | Default | Your choice |
| --- | --- | --- |
| Duration | 150ms (hover, small changes) · 200ms (overlays opening) | |
| Easing | ease-out | |
| Respect "reduce motion" OS setting | Yes | |

## 6. Icons

| Item | Default | Your choice |
| --- | --- | --- |
| Icon set | Lucide (agreed) | — |
| Sizes | 16px inline with text · 20px in buttons/headers | |
| Stroke width | 2 | |

## 7. Data formatting

| Item | Default | Your choice |
| --- | --- | --- |
| Money | `1 234,56 €`: comma decimals, thin-space thousands, € after, real minus sign | |
| Signs | "+" on income where direction matters (lists, cash flow); balances without "+" | |
| Decimals in dense/summary views | Dropped (`1 235 €`) | |
| Dates in lists | `Apr 28` (year only if not the current one) | |
| Full dates | `28 Apr 2026` | |
| Interface language | English | |

## 8. Components on the style-guide page

| Component | Default | Your choice |
| --- | --- | --- |
| Button variants | primary · secondary · outline · ghost · destructive · link (spartan's set) | |
| Button sizes | small 32px · default 36px · large 40px · icon-only square | |
| Input height | 36px, label above, error text below | |
| Card | Border + white background, optional header with title and actions | |
| Tags / badges | Pill, tinted background from the tag's colour | |
| Modal sizes | small 400px · medium 560px (default) · large 720px · extra-large 960px | |
| Alert / Confirm / Prompt width | 400px | |
| Toast | 4s, top-right, max 3 visible (decided in the glossary) | — |
| Tooltip | Opens after 300ms hover | |
| Popover | Max width 320px | |
| Empty / loading / error states | One standard look each (icon + short message; spinner; red message + retry) | |

## 9. Writing

| Item | Default | Your choice |
| --- | --- | --- |
| Tone | Short and plain ("No movements this month") | |
| Button labels | Verbs that say what happens ("Delete envelope", not "OK") | |
| Error messages | What happened + what to do, no codes | |

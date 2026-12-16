/**
 * The app's themes, chosen with `<html data-theme="…">`. The attribute is required: `index.html`
 * sets the default, and dev builds check it at startup (`assertThemeSet`).
 * - `paper`: the current look ("Paper, ink, lime"), until the dashboard moves to the new style guide.
 * - `cafe`, `neon`: the new themes (docs/functional/frontend/claude-design-style-guide), declared in tailwind.css.
 */
export const THEMES = ['paper', 'cafe', 'neon'] as const;
export type Theme = (typeof THEMES)[number];

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme === value);
}

/** Throws if `<html data-theme>` is missing or unknown, so a page never renders without a theme. */
export function assertThemeSet(root: HTMLElement = document.documentElement): void {
  const theme = root.dataset['theme'];
  if (!isTheme(theme)) {
    throw new Error(
      `<html data-theme> must be one of ${THEMES.join(', ')}; got ${JSON.stringify(theme ?? null)}.`,
    );
  }
}

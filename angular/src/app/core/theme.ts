/**
 * The app's themes, chosen with `<html data-theme="…">`. The attribute is required: `index.html`
 * sets the default, and dev builds check it at startup (`assertThemeSet`).
 * They come from docs/functional/frontend/claude-design-style-guide and are declared in tailwind.css.
 */
export const THEMES = ['cafe', 'neon'] as const;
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

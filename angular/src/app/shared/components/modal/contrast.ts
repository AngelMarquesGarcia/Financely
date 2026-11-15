/** Relative luminance (WCAG) of a #rgb or #rrggbb colour, or null if it isn't one. */
function luminance(hex: string): number | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const digits = m[1].length === 3 ? [...m[1]].map((d) => d + d).join('') : m[1];
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(digits.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours, or null if either isn't one. */
export function contrastRatio(a: string, b: string): number | null {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Luminance of the darkest text colour used on light backgrounds (ink / espresso, ~#1f1c1a). */
const DARK_TEXT_LUMINANCE = 0.012;

/**
 * Text colour for a background: white or the theme's dark text, whichever contrasts more.
 * Returns null for anything that isn't a hex colour (the caller keeps its default).
 */
export function contrastText(background: string): string | null {
  const l = luminance(background);
  if (l === null) return null;
  const onWhite = 1.05 / (l + 0.05);
  const onDark = (l + 0.05) / (DARK_TEXT_LUMINANCE + 0.05);
  return onWhite >= onDark ? 'var(--color-white)' : 'var(--on-light)';
}

import { DestroyRef, effect, inject, signal, type WritableSignal } from '@angular/core';
import { isTheme, type Theme } from '../../core/theme';

const DEV_THEME_KEY = 'financely.devTheme';

function readDevTheme(): Theme {
  try {
    const saved = localStorage.getItem(DEV_THEME_KEY);
    return isTheme(saved) ? saved : 'cafe';
  } catch {
    return 'cafe';
  }
}

/**
 * The theme of a dev test page: remembered for all of them, applied while the page is open, and
 * replaced by the app's on leaving. Call it where `inject()` works (a field initialiser).
 */
export function devTheme(): WritableSignal<Theme> {
  const root = document.documentElement;
  const appTheme = root.dataset['theme'];
  const theme = signal<Theme>(readDevTheme());
  effect(() => {
    root.dataset['theme'] = theme();
    try {
      localStorage.setItem(DEV_THEME_KEY, theme());
    } catch {
      // Storage unavailable: the choice lasts for this visit only.
    }
  });
  inject(DestroyRef).onDestroy(() => {
    if (appTheme) root.dataset['theme'] = appTheme;
  });
  return theme;
}

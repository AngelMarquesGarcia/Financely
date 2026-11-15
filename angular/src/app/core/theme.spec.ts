import { assertThemeSet, isTheme } from './theme';

describe('theme', () => {
  it('knows the three themes', () => {
    expect(isTheme('paper')).toBe(true);
    expect(isTheme('cafe')).toBe(true);
    expect(isTheme('neon')).toBe(true);
    expect(isTheme('dark')).toBe(false);
  });

  it('assertThemeSet throws when <html data-theme> is missing or unknown', () => {
    const root = document.createElement('html');
    expect(() => assertThemeSet(root)).toThrow(/must be one of paper, cafe, neon; got null/);
    root.dataset['theme'] = 'blue';
    expect(() => assertThemeSet(root)).toThrow(/got "blue"/);
    root.dataset['theme'] = 'neon';
    expect(() => assertThemeSet(root)).not.toThrow();
  });
});

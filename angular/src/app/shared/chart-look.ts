import { colorLegend, colorLegendItems } from '@tanstack/charts';
import { controlledSignal } from '@tanstack/charts/interaction/signal';
import { type InteractiveColorLegendChange, interactiveColorLegend } from '@tanstack/charts/legend';
import type { WritableSignal } from '@angular/core';
import type { SelectOption } from './components/select-menu/select-menu.component';

/** Who draws the legend: ours (HTML), TanStack's, TanStack's clickable one, or none. */
export type ChartLegend = 'ours' | 'tanstack' | 'interactive' | 'none';
/** Where ours goes. TanStack's can only go above or below, so it's always below. */
export type LegendPosition = 'side' | 'below';
export type Thickness = 'thin' | 'medium' | 'thick';

/** The look options every chart has. Each chart adds its own on top, all of them on/off. */
export interface ChartLook {
  legend: ChartLegend;
  legendPosition: LegendPosition;
  /** Of the bars, or of the donut's ring. */
  thickness: Thickness;
}

/** An on/off option of a look, as the settings list it. */
export interface LookToggle<L> {
  key: { [K in keyof L]: L[K] extends boolean ? K : never }[keyof L] & string;
  label: string;
}

export const LEGEND_OPTIONS: SelectOption<ChartLegend>[] = [
  { value: 'ours', label: 'Standard' },
  { value: 'tanstack', label: 'Compact' },
  { value: 'interactive', label: 'Clickable' },
  { value: 'none', label: 'None' },
];
export const LEGEND_POSITION_OPTIONS: SelectOption<LegendPosition>[] = [
  { value: 'side', label: 'On the side' },
  { value: 'below', label: 'Below' },
];
export const THICKNESS_OPTIONS: SelectOption<Thickness>[] = [
  { value: 'thin', label: 'Thin' },
  { value: 'medium', label: 'Medium' },
  { value: 'thick', label: 'Thick' },
];

/** The look saved under `key`, over the defaults. What isn't a valid option any more is ignored. */
export function readLook<L extends ChartLook>(key: string, defaults: L): L {
  const choices: Record<string, SelectOption[]> = {
    legend: LEGEND_OPTIONS,
    legendPosition: LEGEND_POSITION_OPTIONS,
    thickness: THICKNESS_OPTIONS,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
    const valid = Object.entries(saved).filter(([k, v]) =>
      k in choices
        ? choices[k].some((o) => o.value === v)
        : k in defaults && typeof v === 'boolean',
    );
    return { ...defaults, ...Object.fromEntries(valid) };
  } catch {
    return defaults;
  }
}

export function saveLook(key: string, look: ChartLook): void {
  localStorage.setItem(key, JSON.stringify(look));
}

/**
 * Near-black or near-white, whichever stands out more on `color`, worked out by the browser so it
 * follows the theme. 52 is the lightness where both have the same contrast.
 */
export function readableOn(color: string): string {
  return `lab(from ${color} clamp(12, (52 - l) * 1000, 98) 0 0)`;
}

/** Axis text and grid in the theme's roles, instead of `currentColor`. Use it with the two below. */
export const CHART_THEME = {
  foreground: 'var(--foreground)',
  muted: 'var(--muted-foreground)',
  grid: 'var(--border)',
};

/** Full opacity: TanStack draws tick labels at 68% and the grid at 11%, too light on top of the roles. */
export const TICK_LABELS = { opacity: 1, fontSize: 12 };
export const GRID = { strokeOpacity: 1 };

/** Fades what isn't under the pointer. */
export const DIM_OTHERS = [{ when: { focus: 'unmatched' as const }, style: { opacity: 0.3 } }];

/** TanStack's legend for the colour scale, or nothing when ours (or none) is shown. */
export function tanstackLegend(
  kind: ChartLegend,
  labels: Map<string, string>,
  visible: WritableSignal<string[]>,
) {
  const format = (key: string) => labels.get(key) ?? key;
  if (kind === 'tanstack') {
    return colorLegend<string>({
      placement: 'bottom',
      items: colorLegendItems<string>({
        justify: 'start',
        gap: 16,
        rowGap: 6,
        indicator: { shape: 'square', width: 8, height: 8, gap: 6 },
        label: { format, fontSize: 12 },
      }),
    });
  }
  if (kind === 'interactive') {
    return interactiveColorLegend<string>({
      placement: 'bottom',
      ariaLabel: 'Show or hide',
      format,
      visible: controlledSignal<readonly string[], InteractiveColorLegendChange<string>>(
        visible(),
        (next) => visible.set([...next]),
      ),
    });
  }
  return undefined;
}

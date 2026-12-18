import { Directive, inject } from '@angular/core';
import {
  BrnTooltip,
  BrnTooltipPosition,
  provideBrnTooltipDefaultOptions,
} from '@spartan-ng/brain/tooltip';
import { hlm } from '@spartan-ng/helm/utils';
import { cva } from 'class-variance-authority';

/** Financely: opens after 300ms (style guide), so passing the pointer over things doesn't flash them. */
export const TOOLTIP_SHOW_DELAY_MS = 300;

// Financely: theme roles (bg-raised, text-raised-foreground, border-raised-border).
export const DEFAULT_TOOLTIP_SVG_CLASS =
  'bg-raised fill-raised z-50 block size-2.5 translate-y-[calc(-50%-2px)] rotate-45 rounded-[2px]';

export const DEFAULT_TOOLTIP_CONTENT_CLASSES = hlm(
  'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 rounded-md border border-raised-border bg-raised px-2.5 py-1.5 text-xs text-raised-foreground z-50 w-fit max-w-xs origin-(--radix-tooltip-content-transform-origin) text-balance',
);

export const tooltipPositionVariants = cva('absolute', {
  variants: {
    position: {
      top: 'bottom-0 left-[calc(50%-5px)] translate-y-full',
      bottom: '-top-2.5 left-[calc(50%-5px)] translate-y-0 rotate-180',
      left: '-end-2.5 top-[calc(50%-5px)] translate-y-0 rotate-270 rtl:-rotate-270',
      right: '-start-2.5 top-[calc(50%-5px)] translate-y-0 rotate-90 rtl:-rotate-90',
    },
  },
});

/**
 * Financely: a dialog gives the focus back to the button that opened it, and spartan's tooltip opens
 * on focus, so it would appear on closing the dialog and stay. A click mutes it until the pointer
 * enters again or the focus moves elsewhere on the page.
 */
@Directive({
  selector: '[hlmTooltip]',
  host: {
    '(click)': 'mute()',
    '(pointerenter)': 'unmute()',
    '(blur)': 'onBlur($event)',
  },
  providers: [
    provideBrnTooltipDefaultOptions({
      showDelay: TOOLTIP_SHOW_DELAY_MS,
      svgClasses: DEFAULT_TOOLTIP_SVG_CLASS,
      tooltipContentClasses: DEFAULT_TOOLTIP_CONTENT_CLASSES,
      arrowClasses: (position: BrnTooltipPosition) => hlm(tooltipPositionVariants({ position })),
    }),
  ],
  hostDirectives: [
    {
      directive: BrnTooltip,
      inputs: ['brnTooltip: hlmTooltip', 'position', 'hideDelay', 'showDelay', 'tooltipDisabled'],
    },
  ],
})
export class HlmTooltip {
  private readonly tooltip = inject(BrnTooltip);

  protected mute(): void {
    this.tooltip.mutableTooltipDisabled.set(true);
  }

  protected unmute(): void {
    this.tooltip.mutableTooltipDisabled.set(this.tooltip.tooltipDisabled());
  }

  /** The focus going to an overlay, or out of the window, comes back later: not moving on. */
  protected onBlur(event: FocusEvent): void {
    const next = event.relatedTarget;
    if (next instanceof Element && !next.closest('.cdk-overlay-container')) this.unmute();
  }
}

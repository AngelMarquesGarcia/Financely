import type { ConnectedPosition } from '@angular/cdk/overlay';
import { Directive, forwardRef, input } from '@angular/core';
import { BrnOverlay, provideBrnOverlayDefaultOptions } from '@spartan-ng/brain/overlay';
import {
  BRN_POPOVER_OVERLAY_DEFAULT_OPTIONS,
  BrnPopover,
  provideBrnPopoverConfig,
} from '@spartan-ng/brain/popover';

/** Financely: gap between trigger and popover (spartan's default is 0). */
export const POPOVER_SIDE_OFFSET_PX = 6;

export type PopoverSide = 'top' | 'right' | 'bottom' | 'left';
type Align = 'start' | 'center' | 'end';

const OPPOSITE: Record<PopoverSide, PopoverSide> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};

/**
 * spartan's popover plus a `side` input. Financely change: spartan's only opens below its trigger
 * (above when there's no room), so this extends it instead of wrapping it and overrides
 * `getAttachPositions()`, the method spartan uses to list the allowed positions. Every other input
 * (`align`, `sideOffset`, `state`, `closeOnOutsidePointerEvents`...) is spartan's, inherited.
 * The override relies on that method's name: `hlm-popover.spec.ts` fails if a spartan upgrade
 * renames it.
 */
@Directive({
  selector: '[hlmPopover],hlm-popover',
  exportAs: 'hlmPopover',
  providers: [
    { provide: BrnOverlay, useExisting: forwardRef(() => HlmPopover) },
    { provide: BrnPopover, useExisting: forwardRef(() => HlmPopover) },
    provideBrnOverlayDefaultOptions(BRN_POPOVER_OVERLAY_DEFAULT_OPTIONS),
    provideBrnPopoverConfig({ sideOffset: POPOVER_SIDE_OFFSET_PX }),
  ],
  host: { 'data-slot': 'popover' },
})
export class HlmPopover extends BrnPopover {
  /** Preferred side of the trigger; flips to the opposite one when there's no room. */
  public readonly side = input<PopoverSide>('bottom');

  public override getAttachPositions(): ConnectedPosition[] {
    const side = this.side();
    const align = this.align();
    // As spartan does: also try anchoring to the opposite edge, so wide content stays in the window.
    const opposite = align === 'start' ? 'end' : align === 'end' ? 'start' : null;
    const alignments: Align[] = opposite ? [align, opposite] : [align];
    return alignments.flatMap((a) => [this.position(side, a), this.position(OPPOSITE[side], a)]);
  }

  private position(side: PopoverSide, align: Align): ConnectedPosition {
    const gap = this.sideOffset();
    if (side === 'top' || side === 'bottom') {
      const below = side === 'bottom';
      return {
        originX: align,
        overlayX: align,
        originY: below ? 'bottom' : 'top',
        overlayY: below ? 'top' : 'bottom',
        offsetX: this.offsetX(),
        offsetY: below ? gap : -gap,
      };
    }
    const vertical = align === 'start' ? 'top' : align === 'end' ? 'bottom' : 'center';
    const right = side === 'right';
    return {
      originX: right ? 'end' : 'start',
      overlayX: right ? 'start' : 'end',
      originY: vertical,
      overlayY: vertical,
      offsetX: right ? gap : -gap,
    };
  }
}

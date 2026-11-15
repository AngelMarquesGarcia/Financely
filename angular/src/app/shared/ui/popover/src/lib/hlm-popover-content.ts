import { Directive, ElementRef, Renderer2, effect, inject, signal } from '@angular/core';
import { injectExposesStateProvider } from '@spartan-ng/brain/core';
import { classes } from '@spartan-ng/helm/utils';
import { HlmPopover } from './hlm-popover';

@Directive({
  selector: '[hlmPopoverContent],hlm-popover-content',
  host: { 'data-slot': 'popover-content' },
})
export class HlmPopoverContent {
  private readonly _stateProvider = injectExposesStateProvider({ host: true });
  public state = this._stateProvider.state ?? signal('closed');
  private readonly _renderer = inject(Renderer2);
  private readonly _element = inject(ElementRef);
  private readonly _popover = inject(HlmPopover, { optional: true });

  constructor() {
    effect(() => {
      this._renderer.setAttribute(this._element.nativeElement, 'data-state', this.state());
      // Financely: the requested side, for the slide-in direction (a flip keeps it; it's 8px).
      this._renderer.setAttribute(
        this._element.nativeElement,
        'data-side',
        this._popover?.side() ?? 'bottom',
      );
    });

    // Financely: theme roles (bg-popover, border-popover-border, --popover-shadow), 12px padding,
    // 288px wide by default (override with a width class where it's used).
    classes(
      () =>
        'bg-popover text-popover-foreground border border-popover-border shadow-(--popover-shadow) data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 gap-3 rounded-lg p-3 text-sm duration-100 relative flex w-72 flex-col outline-none',
    );
  }
}

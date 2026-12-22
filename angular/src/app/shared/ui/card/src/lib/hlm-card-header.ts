import { Directive } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';

@Directive({
  selector: '[hlmCardHeader],hlm-card-header',
  host: { 'data-slot': 'card-header' },
})
export class HlmCardHeader {
  constructor() {
    classes(
      () =>
        // Financely: 12px × 16px with a line below, the action centred on the right.
        'border-border gap-x-3 gap-y-1 border-b px-(--card-spacing) py-3 group/card-header @container/card-header grid shrink-0 auto-rows-min items-center has-data-[slot=card-action]:grid-cols-[minmax(0,1fr)_auto] has-data-[slot=card-description]:grid-rows-[auto_auto]',
    );
  }
}

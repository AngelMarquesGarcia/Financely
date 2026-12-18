import { Directive, input } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';
import { HlmCardConfig, injectHlmCardConfig } from './hlm-card.token';

@Directive({
  selector: '[hlmCard],hlm-card',
  host: {
    'data-slot': 'card',
    '[attr.data-size]': 'size()',
  },
})
export class HlmCard {
  private readonly _defaultConfig = injectHlmCardConfig();
  public readonly size = input<HlmCardConfig['size']>(this._defaultConfig.size);

  constructor() {
    classes(
      () =>
        // Financely: the style guide's card (§8). No padding of its own: the header and content have it,
        // so list rows can reach the edges.
        'bg-card text-card-foreground border-border overflow-hidden rounded-lg border text-sm shadow-(--card-shadow) [--card-spacing:--spacing(4)] group/card flex flex-col',
    );
  }
}

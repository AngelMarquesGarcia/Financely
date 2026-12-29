import { Component, computed, input, output } from '@angular/core';
import { HlmCardImports } from '@spartan-ng/helm/card';
import type { CompoundMovementT, EnvelopeT, MovementT } from '@shared/types';
import { MovementCardComponent } from '../movement-card/movement-card.component';
import { mostRecentFirst } from '../movement-list/movement-rows';

/**
 * The movements in a thin list, most recent first: name and amount, with the envelope and the date
 * under the name unless `details` is off. Each row is an `app-movement-card`.
 *
 * It's thin by itself: it fills its container only up to 320px (288px without details), and cuts the
 * names when there's less, down to 224px. In a grid, give it a column like `minmax(14rem, 20rem)`, so
 * the rest goes to its neighbours.
 */
@Component({
  selector: 'app-movement-compact-list',
  imports: [HlmCardImports, MovementCardComponent],
  templateUrl: './movement-compact-list.component.html',
  host: {
    class: 'block w-full min-w-56',
    '[class.max-w-80]': 'details()',
    '[class.max-w-72]': '!details()',
  },
})
export class MovementCompactListComponent {
  readonly movements = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly heading = input('Movements');
  /** The line under each name: "Groceries · 28 Apr". */
  readonly details = input(true);
  /** The account's groups, to grey out the movements whose group counts in another month. */
  readonly compounds = input<CompoundMovementT[]>([]);
  /**
   * The envelopes the list is about, when it's limited to some: a split movement shows only its part in
   * them. It doesn't filter the movements.
   */
  readonly onlyEnvelopes = input<readonly number[] | null>(null);

  /** A row was clicked, or Enter or Space pressed on it: open that movement. */
  readonly movementOpened = output<MovementT>();

  protected readonly sorted = computed(() => mostRecentFirst(this.movements()));
}

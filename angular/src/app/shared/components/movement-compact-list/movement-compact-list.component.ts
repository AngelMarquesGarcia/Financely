import { Component, computed, input } from '@angular/core';
import { HlmCardImports } from '@spartan-ng/helm/card';
import type { CompoundMovementT, EnvelopeT, MovementT } from '@shared/types';
import { MoneyPipe } from '../../pipes/money.pipe';
import { moneyColor } from '../../utils';
import { CutTextComponent } from '../cut-text/cut-text.component';
import { buildMovementRows, type MovementRow } from '../movement-list/movement-rows';

/**
 * The movements in a thin list, most recent first: name and amount, with the envelope and the date
 * under the name unless `details` is off.
 *
 * It's thin by itself: it fills its container only up to 320px (288px without details), and cuts the
 * names when there's less, down to 224px. In a grid, give it a column like `minmax(14rem, 20rem)`, so
 * the rest goes to its neighbours.
 */
@Component({
  selector: 'app-movement-compact-list',
  imports: [CutTextComponent, HlmCardImports, MoneyPipe],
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

  protected readonly rows = computed(() =>
    buildMovementRows(this.movements(), this.envelopes(), [], {}, this.compounds()),
  );
  protected amountColor(row: MovementRow): string {
    return row.muted ? 'var(--muted-foreground)' : moneyColor(row.signedCents);
  }
}

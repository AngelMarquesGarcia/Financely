import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { CompoundMovementT, EnvelopeT, MovementT } from '@shared/types';
import { MoneyPipe } from '../../pipes/money.pipe';
import { moneyColor } from '../../utils';
import { CutTextComponent } from '../cut-text/cut-text.component';
import { buildMovementRows } from '../movement-list/movement-rows';

/**
 * One movement in a small space: name and amount, with the envelope and the date under the name unless
 * `details` is off. A click, Enter or Space opens it.
 *
 * It fills its container and has no frame of its own, so it can be a list's row. On its own, put it in
 * an `hlmCard`.
 *
 * With `selected`, a click selects it instead of opening it. What's put inside goes at its end.
 */
@Component({
  selector: 'app-movement-card',
  imports: [CutTextComponent, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './movement-card.component.html',
  host: {
    role: 'button',
    tabindex: '0',
    '[attr.aria-haspopup]': "selected() === null ? 'dialog' : null",
    '[attr.aria-pressed]': 'selected()',
    class:
      'relative flex cursor-pointer items-center gap-3 px-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--ring)',
    '[class]': "rowClass() + (details() ? ' py-2' : ' py-2.5')",
    '(click)': 'activate()',
    '(keydown.enter)': '$event.preventDefault(); activate()',
    '(keydown.space)': '$event.preventDefault()',
    '(keyup.space)': 'activate()',
  },
})
export class MovementCardComponent {
  readonly movement = input.required<MovementT>();
  readonly envelopes = input.required<EnvelopeT[]>();
  /** The line under the name: "Groceries · 28 Apr". */
  readonly details = input(true);
  /** The account's groups, to grey it out when its group counts in another month. */
  readonly compounds = input<CompoundMovementT[]>([]);
  /** Where only some envelopes matter: a split movement shows only its part in them. */
  readonly onlyEnvelopes = input<readonly number[] | null>(null);
  /** Where it's there to be chosen: whether it is. `null` where a click opens it. */
  readonly selected = input<boolean | null>(null);

  /** Clicked, or Enter or Space pressed on it: open the movement. */
  readonly movementOpened = output<MovementT>();
  /** The same, when `selected` isn't `null`: select it, or stop selecting it. */
  readonly selectToggled = output<MovementT>();

  protected readonly row = computed(
    () =>
      buildMovementRows(
        [this.movement()],
        this.envelopes(),
        [],
        {},
        this.compounds(),
        this.onlyEnvelopes(),
      )[0],
  );
  /** Selected wins over tentative and greyed out, which the name's tooltip still says. */
  protected readonly rowClass = computed(() =>
    this.selected()
      ? 'bg-selected-row hover:bg-selected-row shadow-[inset_3px_0_0_var(--color-info)]'
      : this.row().rowClass,
  );
  protected readonly amountColor = computed(() =>
    this.row().muted ? 'var(--muted-foreground)' : moneyColor(this.row().signedCents),
  );

  protected activate(): void {
    if (this.selected() === null) this.movementOpened.emit(this.movement());
    else this.selectToggled.emit(this.movement());
  }
}

import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import type {
  AccountT,
  CompoundMovementT,
  EnvelopeT,
  MovementFilter,
  MovementT,
} from '@shared/types';
import { ModalComponent, ModalImports } from '../modal/modal.component';
import { MovementCardComponent } from '../movement-card/movement-card.component';
import { MovementFiltersComponent } from '../movement-filters/movement-filters.component';
import { mostRecentFirst } from '../movement-list/movement-rows';
import type { PickableEntity } from '../multi-select/multi-select.component';

/** How many movements the picker lists: the most recent ones. The filters find the rest. */
export const PICKER_MOVEMENTS_SHOWN = 30;

/**
 * A modal to choose one movement, or several with `multiple`: the filters on the left, and the most
 * recent movements that match on the right. Clicking one picks it, which closes the modal; with
 * `multiple` it selects it, and the button at the bottom gives them all.
 *
 * It doesn't load anything or decide what can be chosen: whoever opens it gives the movements that
 * match, again on each `filterApplied`. Usage: docs/functional/frontend/movements.md, _Picker_.
 */
@Component({
  selector: 'app-movement-picker',
  imports: [HlmButton, ModalImports, MovementCardComponent, MovementFiltersComponent, NgIcon],
  providers: [provideIcons({ lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './movement-picker.component.html',
})
export class MovementPickerComponent {
  /** The accounts to choose from in the filters. Only one, when the movements must be of that one. */
  readonly accounts = input.required<AccountT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<PickableEntity[]>();
  readonly tags = input.required<PickableEntity[]>();
  /** All the movements that match `filter`, in any order. */
  readonly movements = input.required<MovementT[]>();
  /** The filter applied now. */
  readonly filter = input<MovementFilter>({});
  /** The account's groups, to grey out the movements whose group counts in another month. */
  readonly compounds = input<CompoundMovementT[]>([]);
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly limit = input(PICKER_MOVEMENTS_SHOWN);

  /** Load the movements that match this one, and give both back. What's selected stays. */
  readonly filterApplied = output<MovementFilter>();
  /** The movements chosen (just one, without `multiple`). The picker closes itself. */
  readonly picked = output<MovementT[]>();

  private readonly modal = viewChild.required(ModalComponent);
  /** In the order they were selected. Kept whole, since the filter can leave them out of the list. */
  protected readonly selected = signal<MovementT[]>([]);
  private readonly selectedIds = computed(() => new Set(this.selected().map((m) => m.id)));
  protected readonly shown = computed(() =>
    mostRecentFirst(this.movements()).slice(0, this.limit()),
  );

  protected isSelected(movement: MovementT): boolean {
    return this.selectedIds().has(movement.id);
  }

  protected choose(movement: MovementT): void {
    if (!this.multiple()) {
      this.finish([movement]);
      return;
    }
    this.selected.update((list) =>
      this.isSelected(movement) ? list.filter((m) => m.id !== movement.id) : [...list, movement],
    );
  }

  protected finish(movements: MovementT[]): void {
    this.modal().close();
    this.picked.emit(movements);
  }
}

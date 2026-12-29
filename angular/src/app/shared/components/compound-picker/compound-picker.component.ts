import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSearch } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import type { CompoundMovementT, MovementT } from '@shared/types';
import { ModalImports } from '../modal/modal.component';
import { CompoundCardComponent } from './compound-card.component';
import { type CompoundOption, canTake, searchCompounds } from './compound-options';
import { CompoundPreviewComponent } from './compound-preview.component';

/**
 * A modal to choose the group a movement joins: a list with a search by name, and beside it the movements
 * of the selected one. It lists only the ones that can take it. It only gives the group: whoever uses it adds the movement and closes the modal.
 * Usage: docs/functional/frontend/groups.md.
 */
@Component({
  selector: 'app-compound-picker',
  imports: [
    CompoundCardComponent,
    CompoundPreviewComponent,
    HlmButtonImports,
    HlmInputGroupImports,
    ModalImports,
    NgIcon,
  ],
  providers: [provideIcons({ lucideSearch })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './compound-picker.component.html',
})
export class CompoundPickerComponent {
  /** The one that will join the group. */
  readonly movement = input.required<MovementT>();
  /** All the account's groups, with their movements. */
  readonly options = input.required<CompoundOption[]>();
  /** While it's being saved. */
  readonly busy = input(false);

  readonly picked = output<CompoundMovementT>();

  protected readonly text = signal('');
  protected readonly selected = signal<CompoundOption | null>(null);
  private readonly possible = computed(() =>
    this.options().filter((o) => canTake(o, this.movement())),
  );
  protected readonly shown = computed(() => searchCompounds(this.possible(), this.text()));
  /** The account's others: cancelable, and in another envelope. */
  protected readonly left = computed(
    () =>
      this.options().filter((o) => o.compound.accountId === this.movement().accountId).length -
      this.possible().length,
  );
}

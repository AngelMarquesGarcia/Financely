import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucidePencil, lucideTrash2, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import type { CategoryT, CompoundMovementT, EnvelopeT, MovementT } from '@shared/types';
import { Prompt } from '../../../core/notifications/prompt';
import { NotificationService } from '../../../core/notifications/notification.service';
import { envelopeColor } from '../../chart-data';
import { MoneyPipe } from '../../pipes/money.pipe';
import { moneyColor, signedCents } from '../../utils';
import { ownerText } from '../compound-picker/compound-options';
import { ModalImports } from '../modal/modal.component';
import {
  MovementListComponent,
  type OptionalColumn,
} from '../movement-list/movement-list.component';
import { TagComponent } from '../tag/tag.component';

/**
 * Everything about a group (compound movement), in a modal, with its movements: goes in a template
 * opened with `BrnDialogService`. It only shows and asks: whoever uses it makes the changes and passes
 * the updated one back. Usage: docs/functional/frontend/groups.md.
 */
@Component({
  selector: 'app-compound-detail',
  imports: [
    HlmButtonImports,
    HlmCollapsibleImports,
    ModalImports,
    MoneyPipe,
    MovementListComponent,
    NgIcon,
    TagComponent,
  ],
  providers: [provideIcons({ lucideChevronRight, lucidePencil, lucideTrash2, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './compound-detail.component.html',
  host: { class: 'block min-w-0' },
})
export class CompoundDetailComponent {
  private readonly notifications = inject(NotificationService);

  readonly compound = input.required<CompoundMovementT>();
  /** All its movements, whatever their month. */
  readonly movements = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  /** Disables what changes it while a change is being saved. */
  readonly busy = input(false);

  readonly movementOpened = output<MovementT>();
  readonly editRequested = output<void>();
  /** Once the user said yes. `true`: delete its movements too. */
  readonly deleted = output<boolean>();

  protected readonly columns: OptionalColumn[] = ['date', 'category', 'envelope'];
  protected readonly total = computed(() =>
    this.movements().reduce((sum, m) => sum + signedCents(m), 0),
  );
  protected readonly countsIn = computed(() => ownerText(this.compound().ownerMonth));
  protected readonly itsEnvelopes = computed(() => {
    const ids = new Set(this.movements().flatMap((m) => [...m.envelopeIdMap.keys()]));
    return this.envelopes()
      .filter((e) => ids.has(e.id))
      .map((e) => ({ id: e.id, name: e.name, color: envelopeColor(this.envelopes(), e.id) }));
  });

  protected readonly moneyColor = moneyColor;

  protected askToDelete(): void {
    const count = this.movements().length;
    this.notifications
      .openPrompt(this.deletePrompt(count))
      .subscribe((answer) => answer && this.deleted.emit(answer.deleteMovements));
  }

  private deletePrompt(count: number): Prompt<{ deleteMovements: boolean }> {
    return this.notifications
      .createPrompt({
        title: `Delete “${this.compound().name}”?`,
        confirmText: 'Delete group',
        destructive: true,
      })
      .addText('Its movements stay, each on its own, unless you delete them too.')
      .addCheckbox('deleteMovements', { label: `Also delete its ${count} movements` });
  }
}

import { Component, computed, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideChevronRight,
  lucideCircleAlert,
  lucidePencil,
  lucideTriangleAlert,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import type {
  CategoryT,
  CompoundMovementT,
  EnvelopeT,
  MovementT,
  PeriodicMovementT,
  TagT,
} from '@shared/types';
import { filter } from 'rxjs';
import { NotificationService } from '../../../core/notifications/notification.service';
import { MoneyPipe } from '../../pipes/money.pipe';
import { fmtFullDate, moneyColor } from '../../utils';
import { ModalImports } from '../modal/modal.component';
import { buildMovementRows } from '../movement-list/movement-rows';
import { TagComponent } from '../tag/tag.component';

const DAY_MS = 86_400_000;

/**
 * Everything about one movement, in a modal: goes in a template opened with `BrnDialogService`. It
 * only shows and asks: whoever uses it makes the changes and passes the updated movement back.
 * Usage: docs/functional/frontend/movements.md.
 */
@Component({
  selector: 'app-movement-detail',
  imports: [HlmButtonImports, HlmCollapsibleImports, ModalImports, MoneyPipe, NgIcon, TagComponent],
  providers: [
    provideIcons({
      lucideCheck,
      lucideChevronRight,
      lucideCircleAlert,
      lucidePencil,
      lucideTriangleAlert,
      lucideX,
    }),
  ],
  templateUrl: './movement-detail.component.html',
  host: { class: 'block min-w-0' },
})
export class MovementDetailComponent {
  private readonly notifications = inject(NotificationService);

  readonly movement = input.required<MovementT>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  /** Where the movement's periodic movement and group are looked up; without them, no section. */
  readonly periodics = input<PeriodicMovementT[]>([]);
  readonly compounds = input<CompoundMovementT[]>([]);
  readonly tags = input<TagT[]>([]);
  /**
   * The movement is a periodic movement's instance that doesn't exist yet (`upcomingMovement`): it
   * can be received instead of confirmed.
   */
  readonly upcoming = input(false);
  /** Disables what changes the movement while a change is being saved. */
  readonly busy = input(false);
  readonly today = input(new Date());
  /** It took the place of its periodic movement's or its group's detail: Close, × and Esc go back to it (`closed`). */
  readonly fromDetail = input(false);

  /** Accepting a tentative movement. */
  readonly confirmed = output<void>();
  /** Creating an upcoming movement as it is, dated today, once the user said yes. */
  readonly received = output<void>();
  readonly editRequested = output<void>();
  readonly periodicOpened = output<PeriodicMovementT>();
  readonly compoundOpened = output<CompoundMovementT>();
  /** Create a group with this movement in it, or add it to one that exists. */
  readonly groupCreationRequested = output<void>();
  readonly groupJoinRequested = output<void>();
  /** Back to the detail it was opened from (`fromDetail`). */
  readonly closed = output<void>();

  protected readonly row = computed(
    () => buildMovementRows([this.movement()], this.envelopes(), this.categories())[0],
  );
  protected readonly date = computed(() => fmtFullDate(this.movement().date));
  protected readonly periodic = computed(() =>
    this.periodics().find((p) => p.id === this.movement().templateId),
  );
  protected readonly compound = computed(() =>
    this.compounds().find((c) => c.id === this.movement().parentId),
  );
  /** A split, periodic or tentative movement can't be in a group, nor one that's already in another. */
  protected readonly canBeGrouped = computed(() => {
    const m = this.movement();
    return (
      !this.upcoming() &&
      !m.isTentative &&
      m.templateId == null &&
      m.parentId == null &&
      m.envelopeIdMap.size === 1
    );
  });
  /** "it's due in 5 days", for the upcoming banner. */
  protected readonly due = computed(() => {
    const t = this.today();
    const d = this.movement().date;
    const days = Math.round(
      (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
        new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) /
        DAY_MS,
    );
    if (days === 0) return "it's due today";
    if (days === 1) return "it's due tomorrow";
    if (days > 1) return `it's due in ${days} days`;
    return days === -1 ? 'it was due yesterday' : `it was due ${-days} days ago`;
  });

  protected readonly back = computed(() =>
    this.fromDetail() ? () => this.closed.emit() : undefined,
  );

  protected readonly moneyColor = moneyColor;

  protected receive(): void {
    this.notifications
      .confirm({
        title: `Mark “${this.movement().name}” as received?`,
        text: 'It’s added to your movements, dated today.',
        confirmText: 'Received',
      })
      .pipe(filter(Boolean))
      .subscribe(() => this.received.emit());
  }
}

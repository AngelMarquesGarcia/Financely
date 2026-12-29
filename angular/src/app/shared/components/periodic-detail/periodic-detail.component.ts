import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronRight,
  lucidePause,
  lucidePencil,
  lucidePlay,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import type { CategoryT, EnvelopeT, MovementT, PeriodicMovementT, TagT } from '@shared/types';
import { filter } from 'rxjs';
import { NotificationService } from '../../../core/notifications/notification.service';
import { MoneyPipe } from '../../pipes/money.pipe';
import { fmtMonthYear, moneyColor } from '../../utils';
import { ModalImports } from '../modal/modal.component';
import { upcomingMovement } from '../movement-detail/upcoming-movement';
import { buildMovementRows } from '../movement-list/movement-rows';
import { PeriodicCalendarComponent } from '../periodic-calendar/periodic-calendar.component';
import { TagComponent } from '../tag/tag.component';

/** "1st", "22nd", "13th". */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return n + ((!teen && ['th', 'st', 'nd', 'rd'][n % 10]) || 'th');
}

/**
 * Everything about a periodic movement, in a modal, with what happened each month: goes in a template
 * opened with `BrnDialogService`. It only shows and asks: whoever uses it makes the changes and passes
 * the updated one back.
 */
@Component({
  selector: 'app-periodic-detail',
  imports: [
    HlmButtonImports,
    HlmCollapsibleImports,
    HlmTooltipImports,
    ModalImports,
    MoneyPipe,
    NgIcon,
    PeriodicCalendarComponent,
    TagComponent,
  ],
  providers: [
    provideIcons({
      lucideChevronRight,
      lucidePause,
      lucidePencil,
      lucidePlay,
      lucideTrash2,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './periodic-detail.component.html',
  host: { class: 'block min-w-0' },
})
export class PeriodicDetailComponent {
  private readonly notifications = inject(NotificationService);

  readonly periodic = input.required<PeriodicMovementT>();
  /** Every movement it created: `getMovements({ templateIds: [id] })`. Only with none can it be deleted. */
  readonly movements = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly categories = input.required<CategoryT[]>();
  readonly tags = input<TagT[]>([]);
  /** Disables what changes it while a change is being saved. */
  readonly busy = input(false);
  readonly today = input(new Date());
  /** The calendar's year, to keep it when a movement takes the detail's place. Without it, this one. */
  readonly year = model<number>();

  /** A month's movement was chosen: open it. */
  readonly movementOpened = output<MovementT>();
  readonly editRequested = output<void>();
  /** Pause it (`false`) or reactivate it (`true`). */
  readonly activeChanged = output<boolean>();
  /** Once the user said yes. */
  readonly deleted = output<void>();

  /** Shown as one of its movements would be; the date is unused. */
  protected readonly row = computed(
    () =>
      buildMovementRows(
        [upcomingMovement(this.periodic(), this.today())],
        this.envelopes(),
        this.categories(),
      )[0],
  );
  protected readonly day = computed(() => ordinal(this.periodic().dayOfMonth));
  /** Months that don't have that day use their last one. */
  protected readonly dayMayNotExist = computed(() => this.periodic().dayOfMonth > 28);
  protected readonly since = computed(() => {
    const { year, month } = this.periodic().startMonth;
    return fmtMonthYear(year, month);
  });

  protected readonly moneyColor = moneyColor;

  protected askToDelete(): void {
    if (this.movements().length) return;
    this.notifications
      .confirm({
        title: `Delete “${this.periodic().name}”?`,
        text: 'It has no movements, so nothing else is deleted.',
        confirmText: 'Delete periodic movement',
        destructive: true,
      })
      .pipe(filter(Boolean))
      .subscribe(() => this.deleted.emit());
  }
}

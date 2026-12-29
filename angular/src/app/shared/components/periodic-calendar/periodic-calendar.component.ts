import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideCheckCheck,
  lucideChevronLeft,
  lucideChevronRight,
  lucideMinus,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import type { EnvelopeT, MovementT, PeriodicMovementT } from '@shared/types';
import { MONTHS_SHORT, fmtMoney, fmtMonthYear, fmtShortDate, signedCents } from '../../utils';
import { MovementCardComponent } from '../movement-card/movement-card.component';
import { type PeriodicMonth, periodicMonths, periodicYears } from './periodic-months';

/** How a month's mark looks. */
interface Mark {
  /** The month and what happened, in words. */
  text: string;
  color: string;
  icon: string | null;
  /** Shown by the icon, with several movements. */
  count: number | null;
}

/**
 * A year of a periodic movement, with what happened in each month. A month with one movement opens it;
 * with several, it lists them to choose one.
 */
@Component({
  selector: 'app-periodic-calendar',
  imports: [
    HlmButton,
    HlmPopoverImports,
    HlmTooltipImports,
    MovementCardComponent,
    NgIcon,
    NgTemplateOutlet,
  ],
  providers: [
    provideIcons({
      lucideCheck,
      lucideCheckCheck,
      lucideChevronLeft,
      lucideChevronRight,
      lucideMinus,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './periodic-calendar.component.html',
  host: { class: 'flex min-w-0 flex-col gap-3' },
})
export class PeriodicCalendarComponent {
  readonly periodic = input.required<PeriodicMovementT>();
  /** Every movement it created. */
  readonly movements = input.required<MovementT[]>();
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly today = input(new Date());
  /** The year shown; without it, this one. */
  readonly year = model<number>();

  readonly movementOpened = output<MovementT>();

  protected readonly shownYear = computed(() => this.year() ?? this.today().getFullYear());
  protected readonly years = computed(() =>
    periodicYears(this.periodic(), this.movements(), this.today()),
  );
  protected readonly months = computed(() =>
    periodicMonths(this.periodic(), this.movements(), this.shownYear(), this.today()).map((m) => ({
      ...m,
      name: MONTHS_SHORT[m.month],
      title: fmtMonthYear(m.year, m.month),
      mark: this.markOf(m),
    })),
  );

  private markOf(m: PeriodicMonth): Mark {
    return {
      ...this.lookOf(m.state, m.movements.length),
      text: `${fmtMonthYear(m.year, m.month)}: ${this.describe(m)}`,
    };
  }

  private describe({ state, movements }: PeriodicMonth): string {
    if (movements.length > 1) {
      const waiting = movements.filter((m) => m.isTentative).length;
      return `${movements.length} movements${waiting ? `, ${waiting} to confirm` : ''}`;
    }
    if (movements.length) {
      const [m] = movements;
      const amount = fmtMoney(signedCents(m), { sign: true });
      return `${amount} on ${fmtShortDate(m.date, this.today())}${m.isTentative ? ', to confirm' : ''}`;
    }
    if (state === 'before') return 'it hadn’t started';
    return state === 'none' ? 'no movement' : 'still to come';
  }

  private lookOf(state: PeriodicMonth['state'], count: number): Mark {
    const base = { text: '', count: null };
    const several = count > 1;
    switch (state) {
      case 'tentative':
        return {
          ...base,
          color: 'var(--color-warning)',
          icon: null,
          count: several ? count : null,
        };
      case 'received':
        return {
          ...base,
          color: 'var(--color-positive)',
          icon: several ? 'lucideCheckCheck' : 'lucideCheck',
          count: several ? count : null,
        };
      case 'none':
        return { ...base, color: 'var(--color-negative)', icon: 'lucideX' };
      default:
        return { ...base, color: 'var(--muted-foreground)', icon: 'lucideMinus' };
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDatePickerImports } from '@spartan-ng/helm/date-picker';
import { type MonthRef, currentMonth, fmtMonthYear, monthIndex, shiftMonth } from '../../utils';

const toDate = (m: MonthRef | null): Date | undefined =>
  m ? new Date(m.year, m.month, 1) : undefined;

/** Picks a month, on spartan's month and year picker. */
@Component({
  selector: 'app-month-select',
  imports: [HlmButton, HlmDatePickerImports, NgIcon],
  providers: [provideIcons({ lucideChevronLeft, lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './month-select.component.html',
  host: { class: 'flex items-center gap-1' },
})
export class MonthSelectComponent {
  /** `null`: none chosen, which shows `placeholder`. */
  readonly value = input.required<MonthRef | null>();
  readonly placeholder = input('Pick a month');
  /** Previous and next month, at the sides. */
  readonly arrows = input(false);
  /** Offers going back to none, with this text ("Any month"). */
  readonly clearText = input<string | null>(null);
  readonly min = input<MonthRef | null>(null);
  readonly max = input<MonthRef | null>(null);
  readonly disabled = input(false);
  /** For a `<label for>`. */
  readonly buttonId = input(`month-select-${nextId++}`);
  readonly valueChange = output<MonthRef | null>();

  protected readonly date = computed(() => toDate(this.value()));
  protected readonly minDate = computed(() => toDate(this.min()));
  protected readonly maxDate = computed(() => toDate(this.max()));
  protected readonly formatDate = (d: Date) => fmtMonthYear(d.getFullYear(), d.getMonth());

  protected canPick(month: MonthRef): boolean {
    const [min, max] = [this.min(), this.max()];
    return (
      (!min || monthIndex(month) >= monthIndex(min)) &&
      (!max || monthIndex(month) <= monthIndex(max))
    );
  }

  protected canStep(delta: number): boolean {
    const value = this.value();
    return !this.disabled() && !!value && this.canPick(shiftMonth(value, delta));
  }

  protected step(delta: number): void {
    const value = this.value();
    if (value && this.canStep(delta)) this.valueChange.emit(shiftMonth(value, delta));
  }

  protected canPickCurrent(): boolean {
    return this.canPick(currentMonth());
  }

  protected pickCurrent(): void {
    this.valueChange.emit(currentMonth());
  }

  protected pick(date: Date | null): void {
    if (date) this.valueChange.emit({ year: date.getFullYear(), month: date.getMonth() });
  }
}

let nextId = 0;

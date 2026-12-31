import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MoneyPipe } from '../../pipes/money.pipe';
import { moneyColor } from '../../utils';
import { CutTextComponent } from '../cut-text/cut-text.component';
import { ChoosableCard, SELECTED_CARD } from '../movement-card/choosable-card';
import { type CompoundOption, ownerText, totalOf } from './compound-options';

/** A group as the movement's card shows a movement: its name, month, number of movements and total. */
@Component({
  selector: 'app-compound-card',
  imports: [CutTextComponent, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (option().compound.isAnomalous) {
      <!-- In the padding, so the names stay aligned. -->
      <span class="absolute top-1/2 left-1.5 size-1.5 -translate-y-1/2 rounded-full bg-info"></span>
    }
    <div class="min-w-0 flex-1">
      <app-cut-text class="type-ui" [text]="option().compound.name" [notes]="notes()" />
      <div class="type-caption truncate">{{ line() }}</div>
    </div>
    <span class="type-amount shrink-0 whitespace-nowrap" [style.color]="color()">{{
      total() | money: true
    }}</span>
  `,
})
export class CompoundCardComponent extends ChoosableCard {
  readonly option = input.required<CompoundOption>();

  /** Clicked, or Enter or Space pressed on it. */
  readonly activated = output<CompoundOption>();

  protected readonly total = computed(() => totalOf(this.option()));
  protected readonly color = computed(() => moneyColor(this.total()));
  protected readonly line = computed(() => {
    const { compound, movements } = this.option();
    const count = `${movements.length} ${movements.length === 1 ? 'movement' : 'movements'}`;
    return `${ownerText(compound.ownerMonth)} · ${count}`;
  });
  protected readonly notes = computed(() =>
    this.option().compound.isAnomalous
      ? ['Anomalous, like all its movements: left out of the statistics without anomalies.']
      : [],
  );
  protected readonly cardClass = computed(
    () => `${this.selected() ? SELECTED_CARD : 'hover:bg-hover'} py-2`,
  );

  protected activate(): void {
    this.activated.emit(this.option());
  }
}

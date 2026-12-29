import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { moneyColor } from '../../utils';
import { type MoneyState, chooseType, typeAmount } from './money-state';

type AmountState = Pick<MoneyState, 'amount' | 'isPositive'>;

/** An amount and whether it's an expense or an income, which its sign tells: changing one changes the other. */
@Component({
  selector: 'app-amount-field',
  imports: [HlmInputGroupImports, HlmToggleGroupImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="type-ui text-label-foreground" [attr.for]="inputId()">Amount</label>
    <div class="flex min-w-0 gap-2">
      @if (!fixedType()) {
        <hlm-toggle-group
          type="single"
          variant="outline"
          class="shrink-0"
          aria-label="Type"
          [nullable]="false"
          [value]="state().isPositive ? 'income' : 'expense'"
          (valueChange)="setType($event)"
        >
          <button hlmToggleGroupItem value="expense">Expense</button>
          <button hlmToggleGroupItem value="income">Income</button>
        </hlm-toggle-group>
      }
      <hlm-input-group class="min-w-0 flex-1">
        <input
          #field
          hlmInputGroupInput
          class="font-mono font-semibold"
          inputmode="decimal"
          autocomplete="off"
          [id]="inputId()"
          [style.color]="color()"
          [forceInvalid]="!!error()"
          [value]="state().amount"
          (input)="type(field.value)"
          (focus)="selectNumber(field)"
        />
        <hlm-input-group-addon align="inline-end">€</hlm-input-group-addon>
      </hlm-input-group>
    </div>
    @if (error(); as e) {
      <p class="text-negative text-xs font-medium" role="alert">{{ e }}</p>
    }
  `,
  host: { class: 'flex min-w-0 flex-col gap-1.5' },
})
export class AmountFieldComponent {
  readonly inputId = input.required<string>();
  readonly state = input.required<AmountState>();
  /** The type can't be changed, whatever sign is typed. */
  readonly fixedType = input(false);
  readonly error = input<string>();
  readonly changed = output<AmountState>();

  protected readonly color = computed(() => moneyColor(this.state().isPositive ? 1 : -1));

  protected type(text: string): void {
    const { isPositive } = this.state();
    this.changed.emit(
      this.fixedType() ? chooseType(isPositive, text) : typeAmount(text, isPositive),
    );
  }

  protected setType(type: unknown): void {
    if (type === 'income' || type === 'expense')
      this.changed.emit(chooseType(type === 'income', this.state().amount));
  }

  /** On entering the field, what's typed replaces the number and not its sign. */
  protected selectNumber(el: HTMLInputElement): void {
    el.setSelectionRange(/^[-+]/.test(el.value) ? 1 : 0, el.value.length);
  }
}

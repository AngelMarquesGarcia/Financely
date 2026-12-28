import { Component, input, output } from '@angular/core';
import { HlmSelectImports } from '@spartan-ng/helm/select';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

/** A small select over a fixed list of options, on spartan's ("Spending ▾ per Envelope ▾"). */
@Component({
  selector: 'app-select-menu',
  imports: [HlmSelectImports],
  templateUrl: './select-menu.component.html',
})
export class SelectMenuComponent<T extends string = string> {
  readonly options = input.required<SelectOption<T>[]>();
  readonly value = input.required<T>();
  /** Its name for screen readers. Not needed when a `<label for>` points to `buttonId`. */
  readonly ariaLabel = input<string | null>(null);
  readonly buttonId = input(`select-menu-${nextId++}`);
  readonly disabled = input(false);
  /** `sm` is 32px high; `default`, 36px, like the inputs of a form. */
  readonly size = input<'default' | 'sm'>('sm');
  readonly valueChange = output<T>();

  protected readonly labelOf = (value: T): string =>
    this.options().find((o) => o.value === value)?.label ?? '';

  protected pick(value: T | null | undefined): void {
    if (value && value !== this.value()) this.valueChange.emit(value);
  }
}

let nextId = 0;

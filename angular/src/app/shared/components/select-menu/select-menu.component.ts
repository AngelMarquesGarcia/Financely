import {
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

export interface SelectOption {
  value: string;
  label: string;
}

/** Pill-shaped dropdown used by the chart selectors ("Spending ▾ per Envelope ▾"). */
@Component({
  selector: 'app-select-menu',
  templateUrl: './select-menu.component.html',
  styleUrl: './select-menu.component.scss',
})
export class SelectMenuComponent {
  readonly options = input.required<SelectOption[]>();
  readonly value = input.required<string>();
  readonly accent = input('var(--ink)');
  readonly alignRight = input(false);
  readonly valueChange = output<string>();

  protected readonly open = signal(false);
  protected readonly currentLabel = computed(
    () => this.options().find((o) => o.value === this.value())?.label ?? '',
  );

  private readonly host = inject(ElementRef<HTMLElement>);

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    if (!this.host.nativeElement.contains(target as Node)) this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }

  protected pick(value: string): void {
    this.open.set(false);
    if (value !== this.value()) this.valueChange.emit(value);
  }
}

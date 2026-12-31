import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BrnCombobox } from '@spartan-ng/brain/combobox';
import { HlmComboboxImports } from '@spartan-ng/helm/combobox';
import {
  SEARCH_OPTIONS_SHOWN,
  type SearchOption,
  orderedOptions,
  visibleOptions,
} from './search-options';

/** A select that filters its options as you type, on spartan's combobox. */
@Component({
  selector: 'app-search-select',
  imports: [HlmComboboxImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search-select.component.html',
  host: { class: 'block' },
})
export class SearchSelectComponent<T extends string | number = number> {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly combobox = viewChild.required<BrnCombobox<T>>(BrnCombobox);

  readonly options = input.required<SearchOption<T>[]>();
  readonly value = input.required<T | null>();
  /** How many options to show, besides the pinned ones. */
  readonly limit = input(SEARCH_OPTIONS_SHOWN);
  readonly placeholder = input('Start typing…');
  readonly disabled = input(false);
  /** Marks it as wrong. The message goes below it, where it's used. */
  readonly invalid = input(false);
  /** For a `<label for>`. */
  readonly inputId = input(`search-select-${nextId++}`);
  /** `null` when the text is emptied. */
  readonly valueChange = output<T | null>();

  protected readonly search = signal('');
  protected readonly ordered = computed(() => orderedOptions(this.options()));
  private readonly visible = computed(() =>
    visibleOptions(this.options(), this.search(), this.limit()),
  );
  private readonly shown = computed(() => new Set(this.visible().shown.map((o) => o.value)));
  protected readonly hiddenCount = computed(() => this.visible().hidden);
  /**
   * Every option is in the list and this hides the ones that don't go, instead of leaving them out:
   * spartan highlights the first match before a shorter list would be drawn, so Enter would pick
   * one of the old ones.
   */
  protected readonly isShown = (value: T): boolean => this.shown().has(value);
  protected readonly labelOf = (value: T): string =>
    this.options().find((o) => o.value === value)?.label ?? '';

  protected pick(value: T | null | undefined): void {
    if (value == null && this.element.nativeElement.querySelector('input')?.value) {
      // Not emptied by the user: spartan does it on Escape with the list closed. Keep it.
      this.combobox().value.set(this.value());
      return;
    }
    if ((value ?? null) !== this.value()) this.valueChange.emit(value ?? null);
  }

  /** Selects the chosen option's name on entering the field, so typing replaces it. */
  protected selectText(event: Event): void {
    const el = event.target;
    if (!(el instanceof HTMLInputElement) || el.selectionStart !== el.selectionEnd) return;
    if (!this.search() && el.value) el.select();
  }
}

let nextId = 0;

import { Component, computed, input, signal } from '@angular/core';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';

/**
 * One line of text, cut with "…" when it doesn't fit. Its tooltip has the whole text, only if it was
 * cut, and then any `notes`, each on its own line.
 */
@Component({
  selector: 'app-cut-text',
  imports: [HlmTooltipImports],
  template: `
    <span
      class="block truncate"
      [attr.tabindex]="notes().length ? 0 : null"
      [hlmTooltip]="lines"
      [tooltipDisabled]="!tooltip().length"
      (pointerenter)="measure($event.currentTarget)"
      (focus)="measure($event.currentTarget)"
      >{{ text() }}</span
    >
    <ng-template #lines>
      @for (line of tooltip(); track $index) {
        <span class="block">{{ line }}</span>
      }
    </ng-template>
  `,
  host: { class: 'block min-w-0' },
})
export class CutTextComponent {
  readonly text = input.required<string>();
  /** More to say about it, after the text. With any, it can be focused. */
  readonly notes = input<string[]>([]);

  private readonly cut = signal(false);
  protected readonly tooltip = computed(() =>
    this.cut() ? [this.text(), ...this.notes()] : this.notes(),
  );

  /** Measured on hover or focus, before the tooltip's delay ends: no observers while nobody looks. */
  protected measure(el: EventTarget | null): void {
    if (el instanceof HTMLElement) this.cut.set(el.scrollWidth > el.clientWidth);
  }
}

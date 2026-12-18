import { Component, input } from '@angular/core';
import type { TagT } from '@shared/types';

/** A tag as the style guide draws it: a colour square and the name, cut if it doesn't fit. */
@Component({
  selector: 'app-tag',
  template: `
    <span
      class="size-2 shrink-0"
      [class.opacity-50]="muted()"
      [style.background]="tag().color"
    ></span>
    <span class="truncate">{{ tag().name }}</span>
  `,
  host: {
    class:
      'inline-flex h-6 max-w-full items-center gap-1.5 rounded-sm border border-border px-2 text-xs font-medium',
  },
})
export class TagComponent {
  readonly tag = input.required<TagT>();
  /** Its colour faded, for greyed out rows. */
  readonly muted = input(false);
}

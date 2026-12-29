import { Directive, input } from '@angular/core';

/** What a selected card looks like. It wins over any other mark. */
export const SELECTED_CARD =
  'bg-selected-row hover:bg-selected-row shadow-[inset_3px_0_0_var(--color-info)]';

/**
 * What the movement's card and the group's share: a row that fills its container and has no frame of its
 * own, activated with a click, Enter or Space. With `selected`, that chooses it instead of opening it.
 */
@Directive({
  host: {
    role: 'button',
    tabindex: '0',
    '[attr.aria-haspopup]': "selected() === null ? 'dialog' : null",
    '[attr.aria-pressed]': 'selected()',
    class:
      'relative flex cursor-pointer items-center gap-3 px-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--ring)',
    '[class]': 'cardClass()',
    '(click)': 'activate()',
    '(keydown.enter)': '$event.preventDefault(); activate()',
    '(keydown.space)': '$event.preventDefault()',
    '(keyup.space)': 'activate()',
  },
})
export abstract class ChoosableCard {
  /** Where it's there to be chosen: whether it is. `null` where a click opens it. */
  readonly selected = input<boolean | null>(null);

  /** Its background and padding. */
  protected abstract cardClass(): string;
  protected abstract activate(): void;
}

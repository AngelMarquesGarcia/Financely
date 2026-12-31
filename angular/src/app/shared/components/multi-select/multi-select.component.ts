import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown } from '@ng-icons/lucide';
import { foldText } from '@shared/text';
import { BrnComboboxMultiple } from '@spartan-ng/brain/combobox';
import { HlmComboboxImports } from '@spartan-ng/helm/combobox';
import { TagComponent } from '../tag/tag.component';

/** Anything that can be picked: an envelope, a category, a tag… */
export interface PickableEntity {
  id: number;
  name: string;
  color: string;
}

/** What's picked: some, or all of them, which is the same as not filtering. Empty only without `allowAll`. */
export type EntitySelection = readonly number[] | 'all';

/** The list's "All" option. No entity has this id. */
const ALL_ID = -1;

/**
 * Picks several envelopes, categories or tags, or all of them, on spartan's multiple combobox. What's
 * picked shows below the field; a click on one removes it.
 */
@Component({
  selector: 'app-multi-select',
  imports: [HlmComboboxImports, NgIcon, TagComponent],
  providers: [provideIcons({ lucideChevronDown })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './multi-select.component.html',
  host: { class: 'flex flex-col gap-1.5' },
})
export class MultiSelectComponent {
  private readonly injector = inject(Injector);
  private readonly combobox = viewChild.required<BrnComboboxMultiple<number>>(BrnComboboxMultiple);

  /** What they are, in plural ("Envelopes"): the label. */
  readonly label = input.required<string>();
  readonly options = input.required<PickableEntity[]>();
  readonly value = input.required<EntitySelection>();
  readonly disabled = input(false);
  /** Off, there's no "All" and nothing picked means none: for the tags something has, not for a filter. */
  readonly allowAll = input(true);
  readonly valueChange = output<EntitySelection>();

  protected readonly inputId = `multi-select-${nextId++}`;
  protected readonly all = { name: 'All' };
  protected readonly search = signal('');

  protected readonly pickedIds = computed<number[]>(() => {
    const value = this.value();
    return value === 'all' ? [] : [...value];
  });
  protected readonly picked = computed(() => {
    const byId = new Map(this.options().map((o) => [o.id, o]));
    return this.pickedIds().flatMap((id) => byId.get(id) ?? []);
  });
  protected readonly offered = computed<{ id: number; name: string; color?: string }[]>(() => [
    ...(this.allowAll() ? [{ id: ALL_ID, name: 'All' }] : []),
    ...this.options(),
  ]);
  private readonly shown = computed(() => {
    const picked = new Set(this.pickedIds());
    if (!picked.size) picked.add(ALL_ID);
    const query = foldText(this.search().trim());
    return new Set(
      this.offered()
        .filter((o) => !picked.has(o.id) && foldText(o.name).includes(query))
        .map((o) => o.id),
    );
  });
  /** Hides what's picked and what doesn't match. They stay in the list: see `SearchSelectComponent.isShown`. */
  protected readonly isShown = (id: number): boolean => this.shown().has(id);

  protected change(ids: number[] | null | undefined): void {
    if (!ids) {
      // Only Escape with the list closed gives this: spartan empties it. Keep what's picked.
      this.combobox().value.set(this.pickedIds());
      return;
    }
    const none = !ids.length || ids.includes(ALL_ID);
    this.valueChange.emit(none && this.allowAll() ? 'all' : ids);
    // What was just picked goes from the list: leave the highlight on the next one, or a second
    // Enter would take it out again.
    afterNextRender(
      () => {
        const { keyManager } = this.combobox();
        if (keyManager.activeItem && !keyManager.activeItem.visible())
          keyManager.setNextItemActive();
      },
      { injector: this.injector },
    );
  }

  protected remove(id: number): void {
    this.change(this.pickedIds().filter((p) => p !== id));
  }
}

let nextId = 0;

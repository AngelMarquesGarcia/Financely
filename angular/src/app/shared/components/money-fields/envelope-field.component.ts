import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleAlert, lucideTrash2 } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import type { EnvelopeT } from '@shared/types';
import { envelopeColor } from '../../chart-data';
import { fmtMoney } from '../../utils';
import type { SearchOption } from '../search-select/search-options';
import { SearchSelectComponent } from '../search-select/search-select.component';
import {
  type MoneyErrors,
  type MoneyState,
  SPLIT,
  type SplitRow,
  hasContent,
  splitRest,
  withFreeRow,
} from './money-state';

/**
 * Which envelope an amount is in, or how it's split between several, with a banner while the split
 * doesn't add up. Its content, if any, goes under the envelope, as a hint.
 */
@Component({
  selector: 'app-envelope-field',
  imports: [HlmButton, HlmInputGroupImports, NgIcon, SearchSelectComponent],
  providers: [provideIcons({ lucideCircleAlert, lucideTrash2 })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './envelope-field.component.html',
  host: { class: 'block min-w-0' },
})
export class EnvelopeFieldComponent {
  /** The form's: what its fields' ids start with. */
  readonly fieldId = input.required<string>();
  readonly state = input.required<MoneyState>();
  /** The ones of the account. */
  readonly envelopes = input.required<EnvelopeT[]>();
  readonly splittable = input(true);
  readonly disabled = input(false);
  readonly errors = input<Pick<MoneyErrors, 'envelope' | 'split'>>({});
  readonly changed = output<Partial<MoneyState>>();

  private readonly envelopeList = computed<SearchOption[]>(() =>
    this.envelopes().map((e) => ({
      value: e.id,
      label: e.name,
      color: envelopeColor(this.envelopes(), e.id),
      pinned: e.isDefault,
    })),
  );
  protected readonly options = computed<SearchOption[]>(() => [
    ...this.envelopeList(),
    ...(this.splittable() ? [{ value: SPLIT, label: 'Split…', pinned: true }] : []),
  ]);

  /** The banner's text, for a split that doesn't add up. */
  protected readonly restText = computed(() => {
    const rest = splitRest(this.state());
    if (!rest) return '';
    return `Totals don’t add up. ${rest > 0 ? 'Missing' : 'Excess'} ${fmtMoney(Math.abs(rest))}`;
  });

  protected readonly SPLIT = SPLIT;
  protected readonly hasContent = hasContent;

  /** The envelopes a row can take: not the ones in the others. */
  protected optionsFor(row: SplitRow): SearchOption[] {
    const taken = new Set(this.state().split.map((r) => r.envelopeId));
    return this.envelopeList().filter((o) => o.value === row.envelopeId || !taken.has(o.value));
  }

  protected setRow(key: number, changes: Partial<SplitRow>): void {
    this.setRows(this.state().split.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  }

  protected deleteRow(key: number): void {
    this.setRows(this.state().split.filter((r) => r.key !== key));
  }

  private setRows(rows: SplitRow[]): void {
    this.changed.emit({ split: withFreeRow(rows, this.envelopes().length) });
  }
}

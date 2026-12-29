import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideInfo } from '@ng-icons/lucide';
import type { MovementT } from '@shared/types';
import { MoneyPipe } from '../../pipes/money.pipe';
import { fmtShortDate, moneyColor, signedCents } from '../../utils';
import { CutTextComponent } from '../cut-text/cut-text.component';
import { mostRecentFirst } from '../movement-list/movement-rows';
import { type CompoundOption, effectsOn } from './compound-options';

/** A group's movements, one line each, and what joining it changes for the movement. */
@Component({
  selector: 'app-compound-preview',
  imports: [CutTextComponent, MoneyPipe, NgIcon],
  providers: [provideIcons({ lucideInfo })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (effect of effects(); track effect) {
      <p class="type-ui flex shrink-0 gap-2">
        <ng-icon name="lucideInfo" class="mt-0.5 shrink-0 text-info" />
        <span>{{ effect }}</span>
      </p>
    }
    <ul class="min-h-0 overflow-y-auto" tabindex="0" aria-label="Its movements">
      @for (m of movements(); track m.id) {
        <li
          class="type-ui flex items-center gap-3 border-b border-(--divider) py-1.5 last:border-b-0"
        >
          <span class="type-caption w-20 shrink-0 font-mono">{{ m.date }}</span>
          <app-cut-text class="min-w-0 flex-1" [text]="m.name" />
          <span class="shrink-0 font-mono text-xs" [style.color]="m.color">{{
            m.cents | money: true
          }}</span>
        </li>
      }
    </ul>
  `,
  host: { class: 'flex min-h-0 flex-col gap-2' },
})
export class CompoundPreviewComponent {
  readonly option = input.required<CompoundOption>();
  /** The one that would join it. */
  readonly movement = input.required<MovementT>();

  protected readonly effects = computed(() => effectsOn(this.movement(), this.option()));
  protected readonly movements = computed(() =>
    mostRecentFirst(this.option().movements).map((m) => ({
      id: m.id,
      name: m.name,
      date: fmtShortDate(m.date),
      cents: signedCents(m),
      color: moneyColor(signedCents(m)),
    })),
  );
}

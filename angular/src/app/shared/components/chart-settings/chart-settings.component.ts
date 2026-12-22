import { Component, input, model } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSettings } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import {
  type ChartLook,
  LEGEND_OPTIONS,
  LEGEND_POSITION_OPTIONS,
  type LookToggle,
  THICKNESS_OPTIONS,
} from '../../chart-look';
import { SelectMenuComponent } from '../select-menu/select-menu.component';

/** The gear in a chart's header: a popover with its look options. The chart keeps and saves them. */
@Component({
  selector: 'app-chart-settings',
  imports: [HlmButton, HlmCheckbox, HlmPopoverImports, NgIcon, SelectMenuComponent],
  providers: [provideIcons({ lucideSettings })],
  templateUrl: './chart-settings.component.html',
})
export class ChartSettingsComponent<L extends ChartLook> {
  readonly look = model.required<L>();
  /** The chart's own on/off options, in the order to list them. */
  readonly toggles = input.required<LookToggle<L>[]>();
  /** What `thickness` is about: "Bars", "Ring". */
  readonly thicknessLabel = input.required<string>();

  protected readonly uid = `chart-settings-${nextId++}-`;
  protected readonly legends = LEGEND_OPTIONS;
  protected readonly positions = LEGEND_POSITION_OPTIONS;
  protected readonly thicknesses = THICKNESS_OPTIONS;

  protected set<K extends keyof L>(key: K, value: L[K] | boolean): void {
    this.look.update((l) => ({ ...l, [key]: value }));
  }
}

let nextId = 0;

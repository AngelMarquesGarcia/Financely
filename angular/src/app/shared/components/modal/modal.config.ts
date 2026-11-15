import type { EnvironmentProviders } from '@angular/core';
import { makeEnvironmentProviders } from '@angular/core';
import { cssClassesToArray, provideBrnDialogDefaultOptions } from '@spartan-ng/brain/dialog';
import { hlmDialogOverlayClass } from '@spartan-ng/helm/dialog';
import { hlm } from '@spartan-ng/helm/utils';

/** The dimmed backdrop behind every dialog: spartan's animation, our theme colour, no blur. */
export const DIALOG_BACKDROP_CLASS = hlm(
  hlmDialogOverlayClass,
  'bg-backdrop backdrop-blur-none supports-backdrop-filter:backdrop-blur-none',
);

/**
 * App-wide defaults for dialogs opened with spartan's `BrnDialogService` (modals). The page behind
 * stays locked (spartan's default block scroll strategy); Esc and backdrop go through the modal
 * frame's `dismissible` and `dirty` rules.
 */
export function provideModals(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideBrnDialogDefaultOptions({ backdropClass: cssClassesToArray(DIALOG_BACKDROP_CLASS) }),
  ]);
}

import { Directive, signal } from '@angular/core';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';

let previewSeq = 0;

/**
 * For the test pages: shows a modal in the page instead of in a dialog, so several can be compared
 * at once. Goes on the component that contains the `<app-modal>`; its ×, Close and Esc do nothing.
 */
@Directive({
  selector: '[appModalPreview]',
  providers: [
    {
      provide: BrnDialogRef,
      useFactory: () => ({
        dialogId: `preview-${previewSeq++}`,
        state: signal('open').asReadonly(),
        open: true,
        close: () => undefined,
      }),
    },
  ],
})
export class ModalPreview {}

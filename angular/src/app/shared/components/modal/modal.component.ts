import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { type Observable, of, tap } from 'rxjs';
import { lucideX } from '@ng-icons/lucide';
import { BrnDialogRef, BrnDialogTitle } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { NotificationService } from '../../../core/notifications/notification.service';
import { contrastRatio, contrastText } from './contrast';
import { ModalFooter } from './modal-footer.directive';
import { ModalPreview } from './modal-preview.directive';

/** How the header or footer is set apart from the body (design HTML, section 06). */
export type ModalSection = 'none' | 'band' | 'line' | 'hairline';
/** `brand`: the header painted in the modal's colour (look 9). */
export type ModalHeader = ModalSection | 'brand';
export type ModalSize = 'md' | 'lg' | 'xl' | 'full';
/**
 * What `color` recolours: `accents` the brand header, edge and lines; `all` replaces the brand
 * colour for everything inside the modal (title, labels, buttons, focus ring, input borders).
 */
export type ModalColorScope = 'accents' | 'all';

/**
 * The modal stack: the open modals, each over the one before, with the frame each shows now. Kept so
 * only the top one can be closed, and to close them all when another page opens.
 */
const stack: { ref: BrnDialogRef; frame: ModalComponent }[] = [];
let descriptionSeq = 0;

/** Whether another modal is open over it. One already playing its closing animation doesn't count. */
function isCovered(ref: BrnDialogRef): boolean {
  return stack.slice(stack.findIndex((e) => e.ref === ref) + 1).some((e) => e.ref.open);
}

/**
 * The frame every modal is built on: header (title, optional description, ×), a body that scrolls
 * when it doesn't fit, and a footer. Open it with spartan's `BrnDialogService` (a template or a
 * component whose template is wrapped in `<app-modal>`). Usage: docs/functional/frontend/modals.md. Rules: docs/functional/frontend/overlays.md.
 *
 * Import `ModalImports` (the frame and `appModalFooter`).
 *
 * Footer: an element marked `appModalFooter` replaces the default Close button; an empty
 * `<div appModalFooter></div>` removes the footer. In the footer, `#m` plus `m.dismiss()` cancels
 * (asking first when `dirty`) and `m.close(result)` closes with a result.
 */
@Component({
  selector: 'app-modal',
  imports: [BrnDialogTitle, HlmButton, NgIcon],
  providers: [provideIcons({ lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Global styles (prefixed mf- / modal-) so they reach projected content (footer buttons).
  encapsulation: ViewEncapsulation.None,
  host: {
    class:
      'mf data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 duration-100',
    '[class.mf-edge]': 'edge()',
    '[attr.data-state]': 'ref.state()',
    '[attr.data-size]': 'size()',
    '[attr.data-header]': 'header()',
    '[style.--modal-color]': 'color() ?? null',
    '[style.--modal-color-foreground]': 'colorForeground()',
    // colorScope="all": the brand roles re-resolve on [data-brand] (tailwind.css).
    '[attr.data-brand]': "tinted() ? '' : null",
    '[style.--brand]': 'tinted() ? color() : null',
    '[style.--brand-foreground]': 'tinted() ? colorForeground() : null',
    '[style.--brand-hover]': "tinted() ? 'color-mix(in oklab, ' + color() + ' 86%, black)' : null",
    '[style.--brand-soft]':
      "tinted() ? 'color-mix(in oklab, ' + color() + ' 14%, transparent)' : null",
    '[style.--brand-text]': 'brandText()',
  },
  styles: `
    /* The dialog around the modal can have the focus (autoFocus: 'dialog'): no square outline then. */
    cdk-dialog-container:has(app-modal) {
      outline: none;
    }
    app-modal.mf {
      --mf-color: var(--modal-color, var(--brand));
      --mf-color-foreground: var(--modal-color-foreground, var(--brand-foreground));
      --mf-head-top: 20px;
      position: relative;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      width: 560px;
      max-width: calc(100vw - 2rem);
      max-height: calc(100vh - 4rem);
      overflow: hidden;
      background: var(--dlg-bg);
      color: var(--dlg-fg);
      border: 1px solid var(--dlg-border);
      border-radius: var(--radius-xl);
      box-shadow: var(--dlg-shadow);
      font-size: var(--text-ui);
    }
    app-modal.mf[data-size='lg'] {
      width: 720px;
    }
    app-modal.mf[data-size='xl'] {
      width: 960px;
    }
    app-modal.mf[data-size='full'] {
      width: calc(100vw - 64px);
      height: calc(100vh - 64px);
      max-height: calc(100vh - 64px);
    }
    app-modal.mf-edge {
      border-top: 4px solid var(--mf-color);
    }
    app-modal.mf:not([data-header='none']) {
      --mf-head-top: 16px;
    }

    .mf-head {
      padding: var(--mf-head-top) 56px 8px 24px;
    }
    app-modal.mf:not([data-header='none']) .mf-head {
      padding-bottom: 16px;
    }
    app-modal.mf[data-header='band'] .mf-head {
      background: var(--dlg-band);
    }
    app-modal.mf[data-header='hairline'] .mf-head {
      border-bottom: 1px solid var(--dlg-border);
    }
    app-modal.mf[data-header='brand'] .mf-head {
      background: var(--mf-color);
    }
    .mf-title {
      margin: 0;
      font-size: var(--text-card-title);
      line-height: var(--text-card-title--line-height);
      font-weight: var(--text-card-title--font-weight);
      color: var(--dlg-title);
    }
    .mf-desc {
      margin: 2px 0 0;
      font-size: 12px;
      line-height: 1.4;
      color: var(--overlay-muted);
    }
    app-modal.mf[data-header='brand'] :is(.mf-title, .mf-x) {
      color: var(--mf-color-foreground);
    }
    app-modal.mf[data-header='brand'] .mf-desc {
      color: var(--mf-color-foreground);
      opacity: 0.8;
    }

    .mf-line {
      flex: none;
      height: 3px;
      margin: 0 24px;
      border-radius: 2px;
      background: var(--mf-color);
    }

    .mf-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding: 8px 24px;
    }
    app-modal.mf:not([data-header='none']) .mf-body {
      padding-top: 16px;
    }
    .mf-body:has(+ .mf-foot-wrap .mf-foot-set) {
      padding-bottom: 16px;
    }
    .mf-body:has(+ .mf-foot-wrap [appModalFooter]:empty) {
      padding-bottom: 24px;
    }

    .mf-foot {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 12px;
      padding: 16px 24px 20px;
    }
    .mf-foot.mf-foot-set {
      padding: 16px 24px;
    }
    .mf-foot.mf-foot-band {
      background: var(--dlg-band);
    }
    .mf-foot.mf-foot-hairline {
      border-top: 1px solid var(--dlg-border);
    }
    /* The consumer's footer element lays its buttons out in the footer's row. */
    .mf-foot > [appModalFooter] {
      display: contents;
    }
    /* An empty <div appModalFooter></div> means no footer: hide it with its divider and padding. */
    .mf-foot-wrap:has([appModalFooter]:empty) {
      display: none;
    }

    .mf-x {
      position: absolute;
      top: var(--mf-head-top);
      right: 20px;
      display: flex;
      align-items: center;
      height: calc(var(--text-card-title) * var(--text-card-title--line-height));
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--overlay-muted);
      font-size: 18px;
      cursor: pointer;
      transition: color var(--duration-fast) var(--ease-standard);
    }
    .mf-x:hover {
      color: var(--dlg-fg);
    }

    /* Footer buttons: add to hlmBtn. Primary on the far right, Cancel left of it, others far left. */
    .mf .modal-btn {
      border: 1px solid var(--dlg-cancel-border);
      background: var(--dlg-cancel-bg);
      color: var(--dlg-cancel-fg);
      padding-inline: 16px;
    }
    .mf .modal-btn:hover {
      background: var(--dlg-cancel-hover);
    }
    .mf .modal-btn-primary {
      border: 1px solid var(--dlg-confirm);
      background: var(--dlg-confirm);
      color: var(--dlg-confirm-foreground);
      font-weight: 600;
      padding-inline: 16px;
    }
    .mf .modal-btn-primary:hover {
      background: var(--dlg-confirm-hover);
    }
    .mf .modal-btn-danger {
      border: 1px solid var(--destructive);
      background: var(--destructive);
      color: var(--color-white);
      font-weight: 600;
      padding-inline: 16px;
    }
    .mf .modal-btn-danger:hover {
      background: var(--color-negative-hover);
    }
    .mf :is(.modal-btn, .modal-btn-primary, .modal-btn-danger):focus-visible {
      outline: none;
      box-shadow:
        0 0 0 2px var(--dlg-bg),
        0 0 0 4px var(--dlg-ring);
    }
  `,
  template: `
    <div class="mf-head">
      <h2 brnDialogTitle class="mf-title">{{ title() }}</h2>
      @if (description()) {
        <p class="mf-desc" [id]="descriptionId">{{ description() }}</p>
      }
    </div>
    @if (header() === 'line') {
      <div class="mf-line"></div>
    }

    <div class="mf-body">
      <ng-content />
    </div>

    <div class="mf-foot-wrap">
      @if (footer() === 'line') {
        <div class="mf-line"></div>
      }
      <div
        class="mf-foot"
        [class.mf-foot-set]="footer() !== 'none'"
        [class.mf-foot-band]="footer() === 'band'"
        [class.mf-foot-hairline]="footer() === 'hairline'"
      >
        <ng-content select="[appModalFooter]" />
        <!-- A query, not ng-content's fallback: that one counts an @if around the footer as
             content even when the condition is false. -->
        @if (!footerContent()) {
          <button hlmBtn type="button" class="modal-btn" (click)="dismiss()">Close</button>
        }
      </div>
    </div>

    <!-- Last in the DOM so a modal opens with focus on its first field, not on the ×. -->
    @if (closeButton()) {
      <button type="button" class="mf-x" aria-label="Close" (click)="dismiss()">
        <ng-icon name="lucideX" />
      </button>
    }
  `,
})
export class ModalComponent {
  readonly title = input.required<string>();
  readonly description = input<string>();
  /** Show the × in the header. */
  readonly closeButton = input(true, { transform: booleanAttribute });
  /** Whether Esc and a backdrop click close it. The × and the footer buttons always work. */
  readonly dismissible = input(true, { transform: booleanAttribute });
  /** Unsaved changes: closing without a result asks "Discard changes?" first. */
  readonly dirty = input(false, { transform: booleanAttribute });
  readonly header = input<ModalHeader>('none');
  readonly footer = input<ModalSection>('none');
  /** Accent stripe along the top edge (look 10). */
  readonly edge = input(false, { transform: booleanAttribute });
  /**
   * Replaces the theme's brand colour for the brand header, the edge and the lines (e.g. an
   * envelope's colour); with `colorScope="all"`, for everything inside. Any CSS colour, including
   * `var(--color-…)`; the frame picks readable text for it.
   */
  readonly color = input<string>();
  readonly colorScope = input<ModalColorScope>('accents');
  readonly size = input<ModalSize>('md');
  /**
   * What Cancel, × and Esc do instead of closing, for one that took the place of another (a form, of its
   * detail): go back to it. A backdrop click still closes it all.
   */
  readonly back = input<() => void>();
  /**
   * Asks instead of "Discard changes?", when `dirty`: emits whether to leave. For one with more to offer
   * than discarding. Opening another page still asks the usual question.
   */
  readonly askToLeave = input<() => Observable<boolean>>();

  protected readonly ref = inject(BrnDialogRef);
  protected readonly footerContent = contentChild(ModalFooter);
  private readonly notifications = inject(NotificationService);
  protected readonly descriptionId = `modal-desc-${descriptionSeq++}`;
  /** `color` and the dialog background as hex, read from the page once rendered. */
  private readonly resolved = signal<{ color: string; background: string } | null>(null);
  protected readonly tinted = computed(() => !!this.color() && this.colorScope() === 'all');
  /** Header text on the modal's colour: dark or white, whichever contrasts more. */
  protected readonly colorForeground = computed(() => {
    const color = this.resolved()?.color ?? this.color();
    return color ? contrastText(color) : null;
  });
  /** The colour used as text (title, labels, Cancel), unless it's too faint on the background. */
  protected readonly brandText = computed(() => {
    const resolved = this.resolved();
    if (!this.tinted() || !resolved) return null;
    const ratio = contrastRatio(resolved.color, resolved.background);
    return ratio !== null && ratio < 4.5 ? 'var(--dlg-fg)' : null;
  });
  private asking = false;

  constructor() {
    // One shown in a test page isn't open: it isn't in the stack.
    const preview = inject(ModalPreview, { optional: true }) !== null;
    if (!preview) this.joinStack();

    // spartan calls this ref's dismiss(reason) on Esc ('escape'), a backdrop click ('backdrop') and
    // a click outside the dialog that isn't on the backdrop ('outside': toasts and popups, which
    // sit above the backdrop). Replace it on this instance so our rules apply instead of spartan's.
    this.ref.dismiss = (reason) => {
      if (reason === 'outside') return false; // clicking a toast never closes the modal
      if (!this.ref.open || !this.dismissible() || isCovered(this.ref)) return false;
      if (reason === 'backdrop') this.leave(() => this.ref.close());
      else this.dismiss();
      return true;
    };

    // Resolve `color` (which may be a var()) and the background to hex, for the contrast checks.
    const host = inject(ElementRef<HTMLElement>);
    const injector = inject(Injector);
    effect(() => {
      if (!this.color()) return;
      afterNextRender(
        () => {
          const style = getComputedStyle(host.nativeElement);
          this.resolved.set({
            color: style.getPropertyValue('--modal-color').trim(),
            background: style.getPropertyValue('--dlg-bg').trim(),
          });
        },
        { injector },
      );
    });

    // One that takes another's place in an open dialog (a detail that turns into its form): what had
    // the focus is gone, so keep it in the dialog, or the keyboard would be left outside.
    afterNextRender(() => {
      if (preview || document.activeElement !== document.body) return;
      host.nativeElement.closest('[role="dialog"], [role="alertdialog"]')?.focus();
    });

    // Point the dialog's aria-describedby at the description directly. spartan's way
    // (registerDescription / its description directive) changes a binding of the CDK container
    // that isn't re-checked, which throws NG0100 in dev mode for dialogs opened from code.
    afterNextRender(() => {
      if (!this.description()) return;
      host.nativeElement
        .closest('[role="dialog"], [role="alertdialog"]')
        ?.setAttribute('aria-describedby', this.descriptionId);
    });
  }

  /** Cancel, × and Esc: close without a result, or go `back`. Asks first when `dirty`. */
  dismiss(): void {
    this.leave(this.back() ?? (() => this.ref.close()));
  }

  /** Runs `then` at once, or when `dirty`, if the user agrees to discard the changes. */
  private leave(then: () => void): void {
    if (!this.dirty()) {
      then();
      return;
    }
    if (this.asking) return;
    this.asking = true;
    const ask = this.askToLeave() ?? (() => this.askToDiscard());
    ask().subscribe((leave) => {
      this.asking = false;
      if (leave) then();
    });
  }

  private askToDiscard(): Observable<boolean> {
    return this.notifications.confirm({
      title: 'Discard changes?',
      text: 'The changes you made here will be lost.',
      confirmText: 'Discard',
      destructive: true,
    });
  }

  /** Close with a result, which the opener receives from the ref's `closed$`. Never asks. */
  close(result?: unknown): void {
    this.ref.close(result);
  }

  /** Adds its dialog to the stack, unless it takes another's place in one already there. */
  private joinStack(): void {
    const ref = this.ref;
    const entry = stack.find((e) => e.ref === ref);
    if (entry) {
      entry.frame = this;
      return;
    }
    stack.push({ ref, frame: this });
    ref.closed$.subscribe(() =>
      stack.splice(
        stack.findIndex((e) => e.ref === ref),
        1,
      ),
    );
    // Replaced on this ref, so that nobody, its opener included, closes it from under another.
    const close = ref.close.bind(ref);
    ref.close = (result) => {
      if (ref.open && isCovered(ref)) {
        throw new Error('Another modal is open over this one: close that one first.');
      }
      close(result);
    };
  }

  /**
   * Another page is opening (docs/functional/frontend/overlays.md, _All overlays_): close every open
   * modal without a result, asking first, once, when any is `dirty`. Emits whether the page may open
   * (false: the user kept editing, and none was closed). True at once when no modal is open.
   */
  static closeForNavigation(): Observable<boolean> {
    const open = stack.filter((e) => e.ref.open).reverse();
    const closeAll = (): void => open.forEach((e) => e.ref.close());
    const dirty = open.find((e) => e.frame.dirty());
    if (!dirty) {
      closeAll();
      return of(true);
    }
    return dirty.frame.notifications
      .confirm({
        title: 'Discard changes?',
        text:
          open.length > 1
            ? 'Opening another page closes these windows, and the changes you made in them will be lost.'
            : 'Opening another page closes this window, and the changes you made here will be lost.',
        confirmText: 'Discard',
        destructive: true,
      })
      .pipe(
        tap((discard) => {
          if (discard) closeAll();
        }),
      );
  }
}

/** What a template or component using the frame imports. */
export const ModalImports = [ModalComponent, ModalFooter] as const;

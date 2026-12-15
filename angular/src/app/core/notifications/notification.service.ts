import { Injectable, inject, signal } from '@angular/core';
import { toast as sonner } from '@spartan-ng/brain/sonner';
import type { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { type Observable, map } from 'rxjs';
import {
  type NotificationDialogConfig,
  NotificationDialogComponent,
  type NotificationDialogResult,
} from './notification-dialog.component';
import { NotificationToastComponent } from './notification-toast.component';
import type {
  AlertOptions,
  ConfirmOptions,
  NotificationCorner,
  NotificationType,
  NotifyErrorOptions,
  PromptOptions,
} from './notification.types';
import { Prompt, type PromptSetup, type Simplify } from './prompt';
import { AppError } from '@shared/error-codes';
import { ErrorTextService } from '../services/error-text.service';

export const MAX_VISIBLE_NOTIFICATIONS = 15;
/**
 * Sonner's own timeout, effectively "never" (~11 days). Not Infinity: when a toast is updated,
 * Sonner restarts its timer with setTimeout(…, duration), and setTimeout treats Infinity as 0,
 * so a repeated notification would vanish at once.
 */
const SONNER_NEVER_MS = 1_000_000_000;
const CORNER_KEY = 'financely.notificationCorner';
const CORNERS: readonly NotificationCorner[] = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
];

/** Blocking dialogs over a dimmed backdrop (style guide, section 05); colours are theme roles. */
const DIALOG_CONTENT_CLASS =
  'bg-dlg-bg text-dlg-fg border border-dlg-border shadow-(--dlg-shadow) rounded-lg ring-0 p-6 gap-0 sm:max-w-[400px]';
const DIALOG_BACKDROP_CLASS = 'bg-backdrop! backdrop-blur-none!';

/**
 * The app's preset overlays: Alert, Confirm and Prompt (blocking dialogs) and toasts and popups.
 * API: docs/functional/frontend/notification-service.md. Terms and rules: docs/functional/frontend/overlays.md.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly dialogs = inject(HlmDialogService);
  private readonly errorText = inject(ErrorTextService);
  private openDialogRef: BrnDialogRef<NotificationDialogResult | undefined> | null = null;
  /** Notifications on screen, by identity: how many times shown, and their Sonner id. */
  private readonly onScreen = new Map<string, { count: number; sonnerId: string }>();
  private sonnerSeq = 0;
  private dialogSeq = 0;

  /** Where toasts and popups appear. App-wide; never set per call. */
  readonly corner = signal<NotificationCorner>(readCorner());
  /** How many toasts and popups show at once; the rest wait hidden. Tunable on /test/notifications. */
  readonly maxVisible = signal(MAX_VISIBLE_NOTIFICATIONS);
  /** True while the pointer is over the notification stack; toasts' countdowns pause. */
  readonly paused = signal(false);

  // ── Blocking presets ──────────────────────────────────────────────────────────────────────────

  /** Emits once when closed, however it closes. */
  alert({ title, text, buttonText = 'Ok', dismissible = true }: AlertOptions): Observable<void> {
    return this.openDialog(
      {
        title,
        items: [{ kind: 'text', text }],
        confirmText: buttonText,
        cancelText: null,
        destructive: false,
      },
      dismissible,
    ).pipe(map(() => undefined));
  }

  /** `true` = confirmed; `false` = cancelled or dismissed. */
  confirm({
    title,
    text,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    destructive = false,
    dismissible = true,
  }: ConfirmOptions): Observable<boolean> {
    return this.openDialog(
      { title, items: [{ kind: 'text', text }], confirmText, cancelText, destructive },
      dismissible,
    ).pipe(map((result) => result !== undefined));
  }

  /** One plain text value. `null` = cancelled or dismissed. */
  prompt({
    title,
    text,
    label = '',
    placeholder = '',
    initialValue = '',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    destructive = false,
    dismissible = true,
  }: PromptOptions): Observable<string | null> {
    let p = this.createPrompt({ title, confirmText, cancelText, destructive, dismissible });
    if (text) p = p.addText(text);
    return this.openPrompt(
      p.addTextInput('value', { label, placeholder, initial: initialValue }),
    ).pipe(map((result) => result?.value ?? null));
  }

  /** An empty prompt (title and buttons) to add text and inputs to, then open with `openPrompt`. */
  createPrompt(setup: PromptSetup): Prompt {
    return new Prompt(setup);
  }

  /** `null` = cancelled or dismissed. Throws if the prompt has no inputs. */
  openPrompt<T extends object>(
    prompt: Prompt<T> & (keyof T extends never ? never : unknown),
  ): Observable<Simplify<T> | null> {
    const { title, confirmText, cancelText, destructive, dismissible, items } = prompt.config;
    if (!items.some((item) => item.kind === 'field')) {
      throw new Error('A prompt needs at least one input before it is opened.');
    }
    return this.openDialog(
      { title, items, confirmText, cancelText, destructive },
      dismissible,
    ).pipe(map((result) => (result ? (result.values as Simplify<T>) : null)));
  }

  /**
   * Closes the open alert, confirm or prompt without a result, as Cancel would (another page is
   * opening). Does nothing when none is open.
   */
  closeDialog(): void {
    // Free the slot now, not when the closing animation ends, so another one can open right away.
    const ref = this.openDialogRef;
    this.openDialogRef = null;
    ref?.close(undefined);
  }

  private openDialog(
    content: Omit<NotificationDialogConfig, 'descriptionId'>,
    dismissible: boolean,
  ): Observable<NotificationDialogResult | undefined> {
    if (this.openDialogRef) {
      throw new Error(
        'An alert, confirm or prompt is already open; only one can be open at a time.',
      );
    }
    // Set here rather than with spartan's hlmDialogDescription, which registers itself too late
    // for the dialog container (NG0100 in dev mode).
    const config = { ...content, descriptionId: `nd-desc-${this.dialogSeq++}` };
    const describedBy = config.items
      .map((item, i) => (item.kind === 'text' ? `${config.descriptionId}-${i}` : null))
      .filter((id) => id !== null)
      .join(' ');
    const ref = this.dialogs.open<NotificationDialogResult | undefined>(
      NotificationDialogComponent,
      {
        context: { config },
        role: 'alertdialog',
        showCloseButton: false,
        disableClose: !dismissible,
        autoFocus: '[data-autofocus]',
        ariaDescribedBy: describedBy || null,
        contentClass: DIALOG_CONTENT_CLASS,
        backdropClass: DIALOG_BACKDROP_CLASS,
      },
    );
    this.openDialogRef = ref;
    ref.closed$.subscribe(() => {
      if (this.openDialogRef === ref) this.openDialogRef = null;
    });
    return ref.closed$;
  }

  // ── Toasts and popups ─────────────────────────────────────────────────────────────────────────

  toast(type: NotificationType, title: string): void {
    this.show('toast', type, title);
  }
  toastSuccess(title: string): void {
    this.toast('success', title);
  }
  toastError(title: string): void {
    this.toast('error', title);
  }
  toastWarning(title: string): void {
    this.toast('warning', title);
  }
  toastInfo(title: string): void {
    this.toast('info', title);
  }

  /** With `text` it's the big popup (title over a body). */
  popup(type: NotificationType, title: string, text?: string): void {
    this.show('popup', type, title, text);
  }
  popupSuccess(title: string, text?: string): void {
    this.popup('success', title, text);
  }
  popupError(title: string, text?: string): void {
    this.popup('error', title, text);
  }
  popupWarning(title: string, text?: string): void {
    this.popup('warning', title, text);
  }
  popupInfo(title: string, text?: string): void {
    this.popup('info', title, text);
  }

  /**
   * Shows a caught error, the same way the global ErrorHandler does, so handled and unhandled errors
   * look alike. Only shows it: never logs or rethrows.
   * - Default: a toast of the error's severity (an AppError's; `error` for anything else), titled
   *   with its text (the code's text, or the generic text).
   * - `as: 'popup'` shows a popup instead; `text` is its body (ignored by a toast).
   * - `type` and `title` override the defaults.
   */
  notifyError(error: unknown, options: NotifyErrorOptions = {}): void {
    const type = options.type ?? (error instanceof AppError ? error.severity : 'error');
    const title = options.title ?? this.errorText.describe(error);
    if (options.as === 'popup') this.popup(type, title, options.text);
    else this.toast(type, title);
  }

  setCorner(corner: NotificationCorner): void {
    this.corner.set(corner);
    try {
      localStorage.setItem(CORNER_KEY, corner);
    } catch {
      // Storage unavailable: the choice lasts for this session only.
    }
  }

  /**
   * Shows a toast or popup, or, when the same one is already on screen, bumps its count. Sonner
   * updates a toast in place when it's shown again with an existing id.
   */
  private show(kind: 'toast' | 'popup', type: NotificationType, title: string, text?: string) {
    const key = JSON.stringify([kind, type, title, text ?? null]);
    const entry = this.onScreen.get(key) ?? { count: 0, sonnerId: `n${this.sonnerSeq++}` };
    entry.count++;
    this.onScreen.set(key, entry);
    sonner.custom(NotificationToastComponent, {
      id: entry.sonnerId,
      duration: SONNER_NEVER_MS, // the component runs its own countdown
      componentProps: {
        kind,
        type,
        title,
        text,
        count: entry.count,
        paused: this.paused,
        close: () => this.close(key),
      },
      onDismiss: () => this.onScreen.delete(key), // swiped away
    });
  }

  private close(key: string): void {
    const entry = this.onScreen.get(key);
    if (!entry) return;
    // Forget it now, so a repeat during the exit animation starts a new notification.
    this.onScreen.delete(key);
    // `delete` plays Sonner's exit animation; `dismiss` would remove it at once.
    sonner.custom(NotificationToastComponent, { id: entry.sonnerId, delete: true });
  }
}

function readCorner(): NotificationCorner {
  try {
    const saved = localStorage.getItem(CORNER_KEY);
    return CORNERS.find((c) => c === saved) ?? 'top-right';
  } catch {
    return 'top-right';
  }
}

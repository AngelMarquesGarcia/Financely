import { ChangeDetectionStrategy, Component, inject, ViewEncapsulation } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  type ValidatorFn,
  Validators,
} from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleX } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmDialogTitle } from '@spartan-ng/helm/dialog';
import { HlmInput } from '@spartan-ng/helm/input';
import type { PromptField, PromptItem } from './prompt';

/** What `NotificationService` passes to the dialog. Alert, Confirm and Prompt all use it. */
export interface NotificationDialogConfig {
  title: string;
  items: readonly PromptItem[];
  confirmText: string;
  /** `null` hides Cancel (Alert). */
  cancelText: string | null;
  destructive: boolean;
  /** Text items get `<descriptionId>-<index>` as id; the service points aria-describedby at them. */
  descriptionId: string;
}

/** Closing with this means "confirmed"; closing with `undefined` means cancelled or dismissed. */
export interface NotificationDialogResult {
  values: Record<string, unknown>;
}

let nextId = 0;

/**
 * The body of the blocking presets: title, text and fields in order, then Cancel / Confirm.
 * Private to `NotificationService`; open it through the service, never directly.
 */
@Component({
  selector: 'app-notification-dialog',
  imports: [ReactiveFormsModule, NgIcon, HlmButton, HlmCheckbox, HlmInput, HlmDialogTitle],
  providers: [provideIcons({ lucideCircleX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Global styles (prefixed nd-) so the :has() highlight rule isn't rewritten by emulation.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .nd-item {
      transition: opacity var(--duration-fast) var(--ease-standard);
    }
    /* Hovering or focusing a disabled Confirm dims everything except the failing fields. */
    .nd:has(.nd-confirm[aria-disabled='true']:is(:hover, :focus-visible))
      .nd-item:not(.nd-failing) {
      opacity: 0.2;
      transition-delay: 250ms;
    }
    /* Errors of untouched fields stay hidden until that highlight shows them. */
    .nd-error:not(.nd-error-shown) {
      max-height: 0;
      opacity: 0;
      overflow: hidden;
      transition:
        opacity var(--duration-fast) var(--ease-standard),
        max-height var(--duration-fast) var(--ease-standard);
    }
    .nd:has(.nd-confirm[aria-disabled='true']:is(:hover, :focus-visible)) .nd-error {
      max-height: 2rem;
      opacity: 1;
      transition-delay: 250ms;
    }
    /* The button Enter activates: a 2px gap in the dialog colour plus a 2px ring, also on
       programmatic focus. */
    .nd-btn:focus {
      outline: none;
      box-shadow:
        0 0 0 2px var(--dlg-bg),
        0 0 0 4px var(--dlg-ring);
    }
  `,
  template: `
    <form class="nd flex flex-col gap-2" [formGroup]="form" (submit)="submit($event)" novalidate>
      <h2 hlmDialogTitle class="nd-item type-card-title text-dlg-title">{{ config.title }}</h2>

      @for (item of config.items; track $index) {
        @if (item.kind === 'text') {
          <p
            class="nd-item whitespace-pre-line text-dlg-fg"
            [id]="config.descriptionId + '-' + $index"
          >
            {{ item.text }}
          </p>
        } @else {
          @let error = errorFor(item);
          <div class="nd-item mt-2 flex flex-col gap-1.5" [class.nd-failing]="error">
            @switch (item.type) {
              @case ('checkbox') {
                <div class="flex items-center gap-2">
                  <hlm-checkbox
                    [inputId]="idFor(item)"
                    [formControlName]="item.name"
                    class="border-dlg-input data-checked:border-dlg-confirm data-checked:bg-dlg-confirm data-checked:text-dlg-confirm-foreground"
                  />
                  <label [for]="idFor(item)" class="text-dlg-fg">{{ item.label }}</label>
                </div>
              }
              @case ('number') {
                @if (item.label) {
                  <label [for]="idFor(item)" class="font-medium text-dlg-label">{{
                    item.label
                  }}</label>
                }
                <input
                  hlmInput
                  type="number"
                  [id]="idFor(item)"
                  [formControlName]="item.name"
                  [placeholder]="item.placeholder"
                  [attr.aria-label]="item.label ? null : config.title"
                  [attr.data-autofocus]="item === firstField ? '' : null"
                  class="h-9 rounded-md border-dlg-input bg-dlg-field text-dlg-field-fg placeholder:text-overlay-muted focus-visible:ring-0 focus-visible:border-dlg-focus-border focus-visible:shadow-[inset_0_0_0_1px_var(--dlg-focus-border)] data-[matches-spartan-invalid=true]:ring-0 data-[matches-spartan-invalid=true]:border-negative data-[matches-spartan-invalid=true]:shadow-[inset_0_0_0_1px_var(--color-negative)]"
                />
              }
              @default {
                @if (item.label) {
                  <label [for]="idFor(item)" class="font-medium text-dlg-label">{{
                    item.label
                  }}</label>
                }
                <input
                  hlmInput
                  type="text"
                  [id]="idFor(item)"
                  [formControlName]="item.name"
                  [placeholder]="item.placeholder"
                  [attr.aria-label]="item.label ? null : config.title"
                  [attr.data-autofocus]="item === firstField ? '' : null"
                  class="h-9 rounded-md border-dlg-input bg-dlg-field text-dlg-field-fg placeholder:text-overlay-muted focus-visible:ring-0 focus-visible:border-dlg-focus-border focus-visible:shadow-[inset_0_0_0_1px_var(--dlg-focus-border)] data-[matches-spartan-invalid=true]:ring-0 data-[matches-spartan-invalid=true]:border-negative data-[matches-spartan-invalid=true]:shadow-[inset_0_0_0_1px_var(--color-negative)]"
                />
              }
            }
            @if (error) {
              <p
                class="nd-error flex items-center gap-1.5 text-xs font-medium text-dlg-fg"
                [class.nd-error-shown]="isTouched(item)"
              >
                <ng-icon name="lucideCircleX" class="shrink-0 text-negative" />{{ error }}
              </p>
            }
          </div>
        }
      }

      <ul class="sr-only" [id]="uid + '-errors'">
        @for (message of failingMessages(); track $index) {
          <li>{{ message }}</li>
        }
      </ul>

      <div class="mt-4 flex flex-wrap justify-end gap-3">
        @if (config.cancelText !== null) {
          <button
            hlmBtn
            type="button"
            class="nd-btn nd-item border-dlg-cancel-border bg-dlg-cancel-bg px-4 text-dlg-cancel-fg hover:bg-dlg-cancel-hover"
            [attr.data-autofocus]="focusTarget === 'cancel' ? '' : null"
            (click)="cancel()"
          >
            {{ config.cancelText }}
          </button>
        }
        @if (config.destructive) {
          <button
            hlmBtn
            type="submit"
            class="nd-btn nd-confirm border-destructive bg-destructive px-4 font-semibold text-white hover:bg-negative-hover aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-destructive"
            [attr.aria-disabled]="form.invalid || null"
            [attr.aria-describedby]="form.invalid ? uid + '-errors' : null"
            [attr.data-autofocus]="focusTarget === 'confirm' ? '' : null"
          >
            {{ config.confirmText }}
          </button>
        } @else {
          <button
            hlmBtn
            type="submit"
            class="nd-btn nd-confirm border-dlg-confirm bg-dlg-confirm px-4 font-semibold text-dlg-confirm-foreground hover:bg-dlg-confirm-hover aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-dlg-confirm"
            [attr.aria-disabled]="form.invalid || null"
            [attr.aria-describedby]="form.invalid ? uid + '-errors' : null"
            [attr.data-autofocus]="focusTarget === 'confirm' ? '' : null"
          >
            {{ config.confirmText }}
          </button>
        }
      </div>
    </form>
  `,
})
export class NotificationDialogComponent {
  private readonly ref = inject<BrnDialogRef<NotificationDialogResult | undefined>>(BrnDialogRef);
  protected readonly config = injectBrnDialogContext<{ config: NotificationDialogConfig }>().config;

  protected readonly uid = `nd-${nextId++}`;

  constructor() {
    // Clicking a toast or popup (outside the dialog, above the backdrop) must not cancel it.
    // spartan's own option for that also blocks backdrop clicks, so filter the reason instead:
    // keep spartan's dismiss() and pass every other reason on to it.
    const spartanDismiss = this.ref.dismiss.bind(this.ref);
    this.ref.dismiss = (reason) => (reason === 'outside' ? false : spartanDismiss(reason));
  }

  private readonly fields = this.config.items.filter(
    (item): item is PromptField => item.kind === 'field',
  );
  protected readonly firstField = this.fields.find((f) => f.type !== 'checkbox');

  /** Prompts start in their first input; Confirm otherwise, or Cancel when destructive. */
  protected readonly focusTarget: 'input' | 'confirm' | 'cancel' = this.firstField
    ? 'input'
    : this.config.destructive && this.config.cancelText !== null
      ? 'cancel'
      : 'confirm';

  protected readonly form = new FormGroup(
    Object.fromEntries(
      this.fields.map((f) => [f.name, new FormControl(f.initial, validatorsFor(f))]),
    ),
  );

  protected idFor(field: PromptField): string {
    return `${this.uid}-${field.name}`;
  }

  protected isTouched(field: PromptField): boolean {
    return this.form.controls[field.name].touched;
  }

  /** The message of the first failing check of a field, or null when it passes. */
  protected errorFor(field: PromptField): string | null {
    const control = this.form.controls[field.name];
    if (control.hasError('required')) {
      return field.type === 'checkbox' ? 'Tick this to continue.' : `${field.label} is required.`;
    }
    return field.validators.find((v) => v.check(control) !== null)?.message ?? null;
  }

  protected failingMessages(): string[] {
    return this.fields.map((f) => this.errorFor(f)).filter((m): m is string => m !== null);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.ref.close({ values: this.form.getRawValue() });
  }

  protected cancel(): void {
    this.ref.close(undefined);
  }
}

function validatorsFor(field: PromptField): ValidatorFn[] {
  const required = field.type === 'checkbox' ? Validators.requiredTrue : Validators.required;
  return [...(field.required ? [required] : []), ...field.validators.map((v) => v.check)];
}

import type { ValidatorFn } from '@angular/forms';

/**
 * A check on one prompt field: an Angular validator plus the message shown when it fails.
 * `V` is the field's value type; it only exists so a number check can't be given to a text field.
 */
export interface PromptValidator<V> {
  check: ValidatorFn;
  message: string;
  readonly valueType?: V;
}

export interface TextInputOptions {
  label: string;
  placeholder?: string;
  /** @default '' */
  initial?: string;
  /** Message: "<label> is required." @default false */
  required?: boolean;
  validators?: PromptValidator<string>[];
}

export interface NumberInputOptions {
  label: string;
  placeholder?: string;
  initial?: number;
  /** Also makes the result type `number` instead of `number | null`. @default false */
  required?: boolean;
  validators?: PromptValidator<number | null>[];
}

export interface CheckboxOptions {
  label: string;
  /** @default false */
  initial?: boolean;
  /** Must be ticked to confirm ("I understand this can't be undone"). @default false */
  required?: boolean;
}

export interface PromptSetup {
  title: string;
  /** @default 'Confirm' */
  confirmText?: string;
  /** @default 'Cancel' */
  cancelText?: string;
  /** Red confirm button. @default false */
  destructive?: boolean;
  /** Backdrop click and Esc close it. @default true */
  dismissible?: boolean;
}

export type PromptFieldType = 'text' | 'number' | 'checkbox';

export interface PromptField {
  kind: 'field';
  type: PromptFieldType;
  name: string;
  label: string;
  placeholder: string;
  initial: string | number | boolean | null;
  required: boolean;
  validators: PromptValidator<unknown>[];
}

export type PromptItem = { kind: 'text'; text: string } | PromptField;

/** No fields yet. */
export type EmptyPromptResult = Record<never, never>;

/** Rejects a field name that's already in the prompt. */
export type NewKey<K extends string, T> = K extends keyof T ? never : K;

/** Flattens `A & B & C` into one object type, so the result reads `{ a: …; b: … }` on hover. */
export type Simplify<T> = { [K in keyof T]: T[K] };

/**
 * A configurable prompt: create it with `NotificationService.createPrompt`, add text and inputs in
 * the order they should appear, then open it with `NotificationService.openPrompt`.
 *
 * `T` is the shape of the result; each `add…Input` call adds its field to it.
 *
 * Every method changes this prompt and returns it, so calls are meant to be chained in one go.
 * Don't branch from a stored prompt: `base.addTextInput(…)` and `base.addCheckbox(…)` both add to
 * `base` itself, while their types each only know about their own field.
 */
export class Prompt<T extends object = EmptyPromptResult> {
  /** Type-only: carries `T` so prompts with different fields have different types. */
  declare readonly resultType?: T;

  private _title: string;
  private _confirmText: string;
  private _cancelText: string;
  private _destructive: boolean;
  private _dismissible: boolean;
  private readonly _items: PromptItem[] = [];

  constructor({
    title,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    destructive = false,
    dismissible = true,
  }: PromptSetup) {
    this._title = title;
    this._confirmText = confirmText;
    this._cancelText = cancelText;
    this._destructive = destructive;
    this._dismissible = dismissible;
  }

  /** Read-only view used by `NotificationService` to render the prompt. */
  get config() {
    return {
      title: this._title,
      confirmText: this._confirmText,
      cancelText: this._cancelText,
      destructive: this._destructive,
      dismissible: this._dismissible,
      items: [...this._items] as readonly PromptItem[],
    };
  }

  title(text: string): this {
    this._title = text;
    return this;
  }

  confirmText(text: string): this {
    this._confirmText = text;
    return this;
  }

  cancelText(text: string): this {
    this._cancelText = text;
    return this;
  }

  destructive(on = true): this {
    this._destructive = on;
    return this;
  }

  dismissible(on = true): this {
    this._dismissible = on;
    return this;
  }

  /** A paragraph of text, placed where it's added. */
  addText(text: string): this {
    this._items.push({ kind: 'text', text });
    return this;
  }

  /** An empty field gives `''`. */
  addTextInput<K extends string>(
    name: NewKey<K, T>,
    { label, placeholder = '', initial = '', required = false, validators = [] }: TextInputOptions,
  ): Prompt<T & Record<K, string>> {
    return this.addField('text', name, label, placeholder, initial, required, validators);
  }

  /** An empty field gives `null`, unless it's `required`. */
  addNumberInput<K extends string, const O extends NumberInputOptions>(
    name: NewKey<K, T>,
    options: O,
  ): Prompt<T & Record<K, O extends { required: true } ? number : number | null>> {
    const { label, placeholder = '', initial = null, required = false, validators = [] } = options;
    return this.addField('number', name, label, placeholder, initial, required, validators);
  }

  addCheckbox<K extends string>(
    name: NewKey<K, T>,
    { label, initial = false, required = false }: CheckboxOptions,
  ): Prompt<T & Record<K, boolean>> {
    return this.addField('checkbox', name, label, '', initial, required, []);
  }

  private addField<R extends object>(
    type: PromptFieldType,
    name: string,
    label: string,
    placeholder: string,
    initial: string | number | boolean | null,
    required: boolean,
    validators: PromptValidator<unknown>[],
  ): Prompt<R> {
    if (this._items.some((item) => item.kind === 'field' && item.name === name)) {
      throw new Error(`Prompt already has a field named "${name}".`);
    }
    this._items.push({
      kind: 'field',
      type,
      name,
      label,
      placeholder,
      initial,
      required,
      validators,
    });
    return this as unknown as Prompt<R>;
  }
}

import { type AbstractControl, Validators } from '@angular/forms';
import type { PromptValidator } from './prompt';

/** Checks for `Prompt` fields. Each pairs an Angular validator with the message shown on failure. */

export function minLength(n: number, message: string): PromptValidator<string> {
  return { check: Validators.minLength(n), message };
}

export function maxLength(n: number, message: string): PromptValidator<string> {
  return { check: Validators.maxLength(n), message };
}

export function pattern(re: RegExp, message: string): PromptValidator<string> {
  return { check: Validators.pattern(re), message };
}

/** The value must be exactly `expected` ("type the account name to delete it"). */
export function equals(expected: string, message: string): PromptValidator<string> {
  return {
    check: (c: AbstractControl) => (c.value === expected ? null : { equals: { expected } }),
    message,
  };
}

export function min(n: number, message: string): PromptValidator<number | null> {
  return { check: Validators.min(n), message };
}

export function max(n: number, message: string): PromptValidator<number | null> {
  return { check: Validators.max(n), message };
}

/** Any other check: `test` returns true when the value is fine. */
export function custom<V>(test: (value: V) => boolean, message: string): PromptValidator<V> {
  return {
    check: (c: AbstractControl) => (test(c.value as V) ? null : { custom: true }),
    message,
  };
}

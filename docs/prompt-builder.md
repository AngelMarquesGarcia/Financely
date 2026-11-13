> **Superseded** by `notification-service.md` (section "Prompt, configured"), which is the agreed
> API. Kept as the original handoff; safe to delete.

# Prompt Builder – Architecture and TypeScript Requirements

I want to implement a fluent API for dynamically constructing modal prompts, conceptually similar to the native `window.prompt()`, but supporting multiple input fields, validation, and structured return values.

## 1. API design

The API should look approximately like this:

```typescript
const result = await firstValueFrom(
  ModalFactory.create()
    .title('User registration')
    .addTextInput('firstName', {
      label: 'First name',
      placeholder: 'John',
      validators: [Validators.required()],
    })
    .addNumberInput('age', {
      label: 'Age',
      validators: [Validators.min(18)],
    })
    .addCheckbox('newsletter', {
      label: 'Subscribe to newsletter',
    })
    .submitButton('Register')
    .cancelButton('Cancel')
    .open(),
);
```

The API is illustrative. Feel free to adjust naming and signatures to fit the existing project architecture.

## 2. Generic type accumulation (particularly important)

The builder must use TypeScript generics to infer the resulting object type from the fields registered through chained method calls.

Conceptually:

```typescript
class PromptBuilder<T extends object = {}> {
  addTextInput<K extends string>(
    name: K,
    options?: InputOptions,
  ): PromptBuilder<T & Record<K, string>>;

  addNumberInput<K extends string>(
    name: K,
    options?: InputOptions,
  ): PromptBuilder<T & Record<K, number>>;

  addCheckbox<K extends string>(
    name: K,
    options?: CheckboxOptions,
  ): PromptBuilder<T & Record<K, boolean>>;

  open(): Observable<PromptResult<T>>;
}
```

Each method extends the accumulated generic type with a new property.

For example:

```typescript
PromptBuilder.addTextInput('firstName').addNumberInput('age').addCheckbox('newsletter');
```

Should produce the following inferred result:

```typescript
{
  firstName: string;
  age: number;
  newsletter: boolean;
}
```

Do not fall back to `any` for the public API typing.

Ideally, prevent duplicate field names at compile time and enforce this at runtime as well.

## 3. Runtime implementation

The generic types are compile-time constructs. The actual builder must separately maintain a runtime collection of field configurations.

Each field should contain its identifier, type, label, placeholder, validators, and any other relevant configuration.

The builder should accumulate these configurations as methods are chained.

The generic type changes must accurately reflect the values produced by the runtime implementation.

For example, number inputs must be converted from their HTML string representation into actual numbers.

## 4. Validation

Implement a reusable validator system.

Validators should be independent functions that receive a value and return either a validation error or `null`.

Support synchronous validators initially, but leave room for asynchronous validators.

Validation should happen on blur and on submission.

If validation fails:

- Display the corresponding errors.
- Keep the modal open.
- Do not emit a result.

## 5. Observable-based submission

`open()` must return an RxJS Observable.

The Observable should emit exactly once and complete when:

- The user successfully submits the form.
- The user cancels or closes the modal.

Cancellation must be distinguishable from successful submission.

For example, a discriminated union:

```typescript
type PromptResult<T> = { submitted: true; data: T } | { submitted: false };
```

A successful submission should contain the correctly typed and validated object.

## 6. Implementation considerations

Separate responsibilities where appropriate:

- PromptBuilder: Fluent API and configuration accumulation.
- FormEngine: Values, validation, and submission.
- ModalRenderer: Actual UI rendering and interaction.

Adapt this architecture to the existing project rather than introducing unnecessary abstractions.

## 7. Tests

Please include TypeScript type-level tests or equivalent compile-time examples demonstrating that:

- Field names are correctly inferred.
- Each field has its corresponding value type.
- Types accumulate correctly across chained calls.
- Duplicate field names are rejected if feasible.
- `open()` exposes the correct Observable result type.
- Cancellation is correctly represented.

Also include runtime tests for validation, value conversion, submission, cancellation, and modal lifecycle.

Before implementing, inspect the existing architecture and explain how you intend to integrate this feature.

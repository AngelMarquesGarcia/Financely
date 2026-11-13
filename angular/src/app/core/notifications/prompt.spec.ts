import { expectTypeOf } from 'vitest';
import type { Observable } from 'rxjs';
import { Prompt } from './prompt';
import { equals, min } from './prompt-validators';
import type { NotificationService } from './notification.service';

// Type-level checks run when the spec is type-checked (tsc -p tsconfig.spec.json); the runtime
// tests below cover behaviour.

describe('Prompt types', () => {
  it('accumulates one property per field, typed by the field', () => {
    const p = new Prompt({ title: 'T' })
      .addTextInput('name', { label: 'Name' })
      .addNumberInput('budget', { label: 'Budget' })
      .addNumberInput('count', { label: 'Count', required: true })
      .addCheckbox('rollover', { label: 'Roll over' });

    // Never called: only its return type is checked.
    const open = (service: NotificationService) => service.openPrompt(p);
    expectTypeOf(open).returns.toEqualTypeOf<
      Observable<{ name: string; budget: number | null; count: number; rollover: boolean } | null>
    >();
  });

  it('rejects mistakes at compile time', () => {
    const p = new Prompt({ title: 'T' }).addTextInput('name', { label: 'Name' });
    // @ts-expect-error duplicate field name
    expect(() => p.addTextInput('name', { label: 'Again' })).toThrow();
    // @ts-expect-error a number check on a text field
    new Prompt({ title: 'T' }).addTextInput('x', { label: 'X', validators: [min(0, 'm')] });
    // A text check on a text field is fine.
    new Prompt({ title: 'T' }).addTextInput('y', { label: 'Y', validators: [equals('a', 'm')] });

    const service = null as unknown as NotificationService;
    // @ts-expect-error a prompt with no inputs can't be opened
    const openEmpty = () => service.openPrompt(new Prompt({ title: 'Empty' }));
    expect(openEmpty).toBeTypeOf('function');
  });
});

describe('Prompt', () => {
  it('keeps text and fields in the order they were added', () => {
    const p = new Prompt({ title: 'T' })
      .addText('Intro')
      .addTextInput('a', { label: 'A' })
      .addText('Middle')
      .addCheckbox('b', { label: 'B' });
    expect(p.config.items.map((i) => (i.kind === 'text' ? i.text : i.name))).toEqual([
      'Intro',
      'a',
      'Middle',
      'b',
    ]);
  });

  it('returns itself from every call (meant to be chained)', () => {
    const p = new Prompt({ title: 'T' });
    expect(p.addText('x')).toBe(p);
    expect(p.addTextInput('a', { label: 'A' })).toBe(p);
    expect(p.title('New')).toBe(p);
    expect(p.config.title).toBe('New');
  });

  it('applies defaults', () => {
    const p = new Prompt({ title: 'T' }).addNumberInput('n', { label: 'N' });
    expect(p.config).toMatchObject({
      confirmText: 'Confirm',
      cancelText: 'Cancel',
      destructive: false,
      dismissible: true,
    });
    expect(p.config.items[0]).toMatchObject({ initial: null, required: false, placeholder: '' });
  });

  it('throws on a duplicate field name', () => {
    const p = new Prompt({ title: 'T' }).addTextInput('a', { label: 'A' });
    expect(() => (p as Prompt).addCheckbox('a', { label: 'Again' })).toThrow(/already has a field/);
  });
});

import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { BrnTooltip } from '@spartan-ng/brain/tooltip';
import { CutTextComponent } from './cut-text.component';

describe('CutTextComponent', () => {
  const setup = (widths: { text: number; box: number }, notes: string[] = []) => {
    const fixture = TestBed.createComponent(CutTextComponent);
    fixture.componentRef.setInput('text', 'A long name');
    fixture.componentRef.setInput('notes', notes);
    fixture.detectChanges();
    const trigger = fixture.debugElement.query(By.directive(BrnTooltip));
    const el = trigger.nativeElement as HTMLElement;
    Object.defineProperty(el, 'scrollWidth', { value: widths.text });
    Object.defineProperty(el, 'clientWidth', { value: widths.box });
    el.dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    return { el, disabled: trigger.injector.get(BrnTooltip).tooltipDisabled() };
  };

  it('has no tooltip when the text fits and there are no notes', () => {
    const { el, disabled } = setup({ text: 80, box: 100 });
    expect(disabled).toBe(true);
    expect(el.hasAttribute('tabindex')).toBe(false);
  });

  it('has one when the text is cut', () => {
    expect(setup({ text: 120, box: 100 }).disabled).toBe(false);
  });

  it('has one, and can be focused, when there are notes', () => {
    const { el, disabled } = setup({ text: 80, box: 100 }, ['Tentative']);
    expect(disabled).toBe(false);
    expect(el.tabIndex).toBe(0);
  });
});

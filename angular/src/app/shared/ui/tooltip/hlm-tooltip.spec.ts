import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { BrnTooltip } from '@spartan-ng/brain/tooltip';
import { HlmTooltip } from './src/lib/hlm-tooltip';

@Component({
  imports: [HlmTooltip],
  template: `
    <button hlmTooltip="Delete">×</button>
    <button id="other">Other</button>
    <div class="cdk-overlay-container"><button id="dialog">Keep it</button></div>
  `,
})
class Host {}

describe('HlmTooltip', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const trigger = fixture.debugElement.query(By.directive(HlmTooltip));
    const button = trigger.nativeElement as HTMLButtonElement;
    const blurTo = (selector: string | null) =>
      button.dispatchEvent(
        new FocusEvent('blur', {
          relatedTarget: selector ? fixture.nativeElement.querySelector(selector) : null,
        }),
      );
    // spartan's signal: the test fails if an upgrade renames it.
    return { button, blurTo, muted: trigger.injector.get(BrnTooltip).mutableTooltipDisabled };
  };

  it('stays muted after a click while the focus is in a dialog', () => {
    const { button, blurTo, muted } = setup();
    expect(muted()).toBe(false);
    button.click();
    expect(muted()).toBe(true);
    blurTo('#dialog');
    blurTo(null);
    expect(muted()).toBe(true);
  });

  it('works again when the pointer enters or the focus moves elsewhere on the page', () => {
    const { button, blurTo, muted } = setup();
    button.click();
    button.dispatchEvent(new Event('pointerenter'));
    expect(muted()).toBe(false);
    button.click();
    blurTo('#other');
    expect(muted()).toBe(false);
  });
});

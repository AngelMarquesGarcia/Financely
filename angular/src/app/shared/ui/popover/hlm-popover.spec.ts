import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrnPopover } from '@spartan-ng/brain/popover';
import { HlmPopoverImports } from './src/index';
import { HlmPopover, PopoverSide } from './src/lib/hlm-popover';

@Component({
  imports: [HlmPopoverImports],
  template: `
    <hlm-popover [side]="side()" [align]="align()">
      <button hlmPopoverTrigger>Open</button>
      <div hlmPopoverContent *hlmPopoverPortal="let ctx">Content</div>
    </hlm-popover>
  `,
})
class Host {
  readonly side = signal<PopoverSide>('bottom');
  readonly align = signal<'start' | 'center' | 'end'>('center');
  readonly popover = viewChild.required(HlmPopover);
}

function setup(side: PopoverSide, align: 'start' | 'center' | 'end' = 'center') {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.side.set(side);
  fixture.componentInstance.align.set(align);
  fixture.detectChanges();
  return fixture.componentInstance.popover();
}

describe('HlmPopover', () => {
  it('overrides the method spartan reads its positions from (fails if an upgrade renames it)', () => {
    // Protected in spartan's typings, so read it by name.
    const spartans = (BrnPopover.prototype as unknown as Record<string, unknown>)[
      'getAttachPositions'
    ];
    expect(typeof spartans).toBe('function');
    expect(HlmPopover.prototype.getAttachPositions).not.toBe(spartans);
  });

  it('defaults to a 6px gap', () => {
    expect(setup('bottom').sideOffset()).toBe(6);
  });

  it('is the popover the trigger and content find', () => {
    const popover = setup('bottom');
    expect(popover).toBeInstanceOf(BrnPopover);
  });

  it('opens below by default and flips above', () => {
    const [first, second] = setup('bottom').getAttachPositions();
    expect(first).toMatchObject({ originY: 'bottom', overlayY: 'top', offsetY: 6 });
    expect(second).toMatchObject({ originY: 'top', overlayY: 'bottom', offsetY: -6 });
  });

  it('prefers above with side="top"', () => {
    const [first, second] = setup('top').getAttachPositions();
    expect(first).toMatchObject({ originY: 'top', overlayY: 'bottom' });
    expect(second).toMatchObject({ originY: 'bottom', overlayY: 'top' });
  });

  it('opens to the right and flips left', () => {
    const [first, second] = setup('right').getAttachPositions();
    expect(first).toMatchObject({ originX: 'end', overlayX: 'start', offsetX: 6 });
    expect(second).toMatchObject({ originX: 'start', overlayX: 'end', offsetX: -6 });
    expect(first.originY).toBe('center');
  });

  it('opens to the left, aligned to the top edge with align="start"', () => {
    const positions = setup('left', 'start').getAttachPositions();
    expect(positions[0]).toMatchObject({ originX: 'start', overlayX: 'end', originY: 'top' });
    // Then the same against the opposite edge, as spartan does for wide content.
    expect(positions.slice(2).map((p) => p.originY)).toEqual(['bottom', 'bottom']);
  });
});

import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChartLook, LookToggle } from '../../chart-look';
import { ChartSettingsComponent } from './chart-settings.component';

interface TestLook extends ChartLook {
  rounded: boolean;
}

@Component({
  imports: [ChartSettingsComponent],
  template: `<app-chart-settings thicknessLabel="Bars" [toggles]="toggles" [(look)]="look" />`,
})
class HostComponent {
  readonly toggles: LookToggle<TestLook>[] = [{ key: 'rounded', label: 'Rounded tops' }];
  readonly look = signal<TestLook>({
    rounded: false,
    thickness: 'medium',
    legend: 'ours',
    legendPosition: 'side',
  });
}

describe('ChartSettingsComponent', () => {
  const open = async () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const popover = document.querySelector<HTMLElement>('[data-slot="popover-content"]')!;
    return { fixture, popover };
  };

  it('changes only the option clicked', async () => {
    const { fixture, popover } = await open();
    popover.querySelector<HTMLElement>('[role="checkbox"]')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.look()).toEqual({
      rounded: true,
      thickness: 'medium',
      legend: 'ours',
      legendPosition: 'side',
    });
  });

  it('asks where the legend goes only for ours', async () => {
    const { fixture, popover } = await open();
    expect(popover.textContent).toContain('Legend position');
    fixture.componentInstance.look.update((l) => ({ ...l, legend: 'tanstack' }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(popover.textContent).not.toContain('Legend position');
  });
});

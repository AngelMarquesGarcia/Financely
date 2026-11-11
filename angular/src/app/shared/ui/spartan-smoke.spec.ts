import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';

@Component({ template: '<p>Dialog body</p>' })
class DialogBody {}

@Component({ imports: [HlmToasterImports], template: '<hlm-toaster />' })
class ToasterHost {}

describe('spartan wiring', () => {
  it('opens a dialog through HlmDialogService', async () => {
    const ref = TestBed.inject(HlmDialogService).open(DialogBody);
    await new Promise((r) => setTimeout(r));
    expect(document.body.textContent).toContain('Dialog body');
    ref.close();
  });

  it('shows a toast in the toaster', async () => {
    const fixture = TestBed.createComponent(ToasterHost);
    fixture.detectChanges();
    toast('Hello toast');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('Hello toast');
  });
});

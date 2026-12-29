import { Dialog } from '@angular/cdk/dialog';
import { ApplicationRef, Component, type TemplateRef, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { firstValueFrom } from 'rxjs';
import { NotificationService } from '../notifications/notification.service';
import { ModalImports } from '../../shared/components/modal/modal.component';
import { closeOverlaysGuard } from './close-overlays.guard';

@Component({
  imports: [ModalImports],
  template: `
    <ng-template #modal let-ctx>
      <app-modal title="Edit envelope" [dirty]="ctx.dirty ?? false"><p>Body</p></app-modal>
    </ng-template>
  `,
})
class Host {
  readonly modal = viewChild.required<TemplateRef<unknown>>('modal');
}

@Component({ template: '' })
class Page {}

async function settle(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    TestBed.inject(ApplicationRef).tick();
    await new Promise((r) => setTimeout(r));
  }
}

const $ = (selector: string) => document.querySelector<HTMLElement>(selector);

describe('closeOverlaysGuard', () => {
  let host: Host;
  let router: Router;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            canActivateChild: [closeOverlaysGuard],
            children: [
              { path: 'a', component: Page },
              { path: 'b', component: Page },
            ],
          },
        ]),
      ],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    host = fixture.componentInstance;
    router = TestBed.inject(Router);
    await router.navigateByUrl('/a');
  });

  afterEach(async () => {
    TestBed.inject(Dialog).closeAll();
    await settle();
  });

  function openModal(dirty = false) {
    const ref = TestBed.inject(BrnDialogService).open(host.modal(), undefined, { dirty });
    return firstValueFrom(ref.closed$);
  }

  it('lets the page open when nothing is open', async () => {
    expect(await router.navigateByUrl('/b')).toBe(true);
  });

  it('closes a clean modal without a result and opens the page', async () => {
    const closed = openModal();
    await settle();
    expect(await router.navigateByUrl('/b')).toBe(true);
    expect(await closed).toBeUndefined();
    await settle();
    expect($('app-modal')).toBeNull();
  });

  it('asks first for a dirty modal: keeping the changes cancels the navigation', async () => {
    openModal(true);
    await settle();
    const navigation = router.navigateByUrl('/b');
    await settle();
    expect(document.body.textContent).toContain('Opening another page closes this window');
    $('.nd-btn:not(.nd-confirm)')!.click(); // keep editing
    expect(await navigation).toBe(false);
    expect(router.url).toBe('/a');
    await settle();
    expect($('app-modal')).not.toBeNull();
  });

  it('asks first for a dirty modal: discarding closes it and opens the page', async () => {
    const closed = openModal(true);
    await settle();
    const navigation = router.navigateByUrl('/b');
    await settle();
    $('.nd-confirm')!.click(); // discard
    expect(await navigation).toBe(true);
    expect(await closed).toBeUndefined();
    expect(router.url).toBe('/b');
  });

  it('closes every modal, asking once if any is dirty, and none if the changes are kept', async () => {
    openModal(true);
    await settle();
    openModal();
    await settle();
    const kept = router.navigateByUrl('/b');
    await settle();
    expect(document.body.textContent).toContain('closes these windows');
    $('.nd-btn:not(.nd-confirm)')!.click(); // keep editing
    expect(await kept).toBe(false);
    await settle();
    expect(document.querySelectorAll('app-modal')).toHaveLength(2);

    const discarded = router.navigateByUrl('/b');
    await settle();
    $('.nd-confirm')!.click(); // discard
    expect(await discarded).toBe(true);
    await settle();
    expect($('app-modal')).toBeNull();
  });

  it('closes an open alert, confirm or prompt as cancelled', async () => {
    const answer = firstValueFrom(
      TestBed.inject(NotificationService).confirm({ title: 'Sure?', text: 'Really?' }),
    );
    await settle();
    expect(await router.navigateByUrl('/b')).toBe(true);
    expect(await answer).toBe(false);
  });
});

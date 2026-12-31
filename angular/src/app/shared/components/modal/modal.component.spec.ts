import { Dialog } from '@angular/cdk/dialog';
import {
  ApplicationRef,
  Component,
  type Signal,
  signal,
  type TemplateRef,
  viewChild,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { firstValueFrom } from 'rxjs';
import { contrastRatio, contrastText } from './contrast';
import { ModalImports } from './modal.component';

interface Ctx {
  description?: string;
  dirty?: boolean;
  dismissible?: boolean;
  closeButton?: boolean;
  header?: 'none' | 'band' | 'line' | 'hairline' | 'brand';
  edge?: boolean;
  size?: 'md' | 'lg' | 'xl' | 'full';
  footer?: 'default' | 'none' | 'actions';
  back?: () => void;
  color?: string;
  colorScope?: 'accents' | 'all';
  /** When true, another frame takes this one's place in the dialog. */
  swap?: Signal<boolean>;
}

@Component({
  imports: [ModalImports],
  template: `
    <ng-template #modal let-ctx>
      @if (ctx.swap?.()) {
        <app-modal title="Swapped" />
      } @else {
        <app-modal
          #m
          title="Edit envelope"
          [description]="ctx.description"
          [dirty]="ctx.dirty ?? false"
          [dismissible]="ctx.dismissible ?? true"
          [closeButton]="ctx.closeButton ?? true"
          [header]="ctx.header ?? 'none'"
          [edge]="ctx.edge ?? false"
          [size]="ctx.size ?? 'md'"
          [back]="ctx.back"
          [color]="ctx.color"
          [colorScope]="ctx.colorScope ?? 'accents'"
        >
          <p>Body</p>
          @if (ctx.footer === 'none') {
            <div appModalFooter></div>
          } @else if (ctx.footer === 'actions') {
            <div appModalFooter>
              <button class="save" (click)="m.close('saved')">Save</button>
            </div>
          }
        </app-modal>
      }
    </ng-template>
  `,
})
class Host {
  readonly modal = viewChild.required<TemplateRef<unknown>>('modal');
}

async function settle(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    TestBed.inject(ApplicationRef).tick();
    await new Promise((r) => setTimeout(r));
  }
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector);
const $$ = (selector: string) => document.querySelectorAll(selector);

describe('ModalComponent', () => {
  let host: Host;
  let dialogs: BrnDialogService;

  beforeEach(() => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    host = fixture.componentInstance;
    dialogs = TestBed.inject(BrnDialogService);
  });

  afterEach(async () => {
    TestBed.inject(Dialog).closeAll();
    await settle();
  });

  function open(ctx: Ctx = {}) {
    const ref = dialogs.open(host.modal(), undefined, ctx);
    return { ref, closed: firstValueFrom(ref.closed$) };
  }

  it('renders the title, description, × and the default Close button', async () => {
    open({ description: 'Groceries' });
    await settle();
    expect($('.mf-title')!.textContent).toContain('Edit envelope');
    expect($('.mf-desc')!.textContent).toContain('Groceries');
    expect($('.mf-x')).not.toBeNull();
    expect($('.mf-foot .modal-btn')!.textContent).toContain('Close');
    expect($('[role="dialog"]')!.getAttribute('aria-describedby')).toBe($('.mf-desc')!.id);
  });

  it('the default Close closes without a result', async () => {
    const { closed } = open();
    await settle();
    $('.mf-foot .modal-btn')!.click();
    await settle();
    expect(await closed).toBeUndefined();
  });

  it('close(result) hands the result to the opener', async () => {
    const { closed } = open({ footer: 'actions' });
    await settle();
    expect($('.mf-foot .modal-btn')).toBeNull(); // the consumer's footer replaces the default
    $('.save')!.click();
    await settle();
    expect(await closed).toBe('saved');
  });

  it('an empty appModalFooter leaves no footer buttons', async () => {
    open({ footer: 'none' });
    await settle();
    expect($('.mf-foot button')).toBeNull();
    expect($('.mf-foot [appModalFooter]')!.childElementCount).toBe(0);
  });

  it('closeButton=false hides the ×', async () => {
    open({ closeButton: false });
    await settle();
    expect($('.mf-x')).toBeNull();
  });

  it('Esc and backdrop close it when dismissible', async () => {
    const { ref, closed } = open();
    await settle();
    expect(ref.dismiss('escape')).toBe(true);
    await settle();
    expect(await closed).toBeUndefined();
    expect($('app-modal')).toBeNull();
  });

  it('a click outside that is not on the backdrop (a toast, a popup) never closes it', async () => {
    const { ref } = open();
    await settle();
    expect(ref.dismiss('outside')).toBe(false);
    await settle();
    expect($('app-modal')).not.toBeNull();
    expect(ref.dismiss('backdrop')).toBe(true);
  });

  it('Esc and backdrop do nothing when not dismissible, but the × still closes', async () => {
    const { ref, closed } = open({ dismissible: false });
    await settle();
    expect(ref.dismiss('escape')).toBe(false);
    expect(ref.dismiss('backdrop')).toBe(false);
    await settle();
    expect($('app-modal')).not.toBeNull();
    $('.mf-x')!.click();
    await settle();
    expect(await closed).toBeUndefined();
  });

  it('when dirty, dismissing asks first and only closes if confirmed', async () => {
    const { ref, closed } = open({ dirty: true });
    await settle();

    ref.dismiss('escape');
    await settle();
    expect(document.body.textContent).toContain('Discard changes?');
    $('.nd-btn:not(.nd-confirm)')!.click(); // keep editing
    await settle();
    expect($('app-modal')).not.toBeNull();

    $('.mf-x')!.click();
    await settle();
    $('.nd-confirm')!.click(); // discard
    await settle();
    expect(await closed).toBeUndefined();
    expect($('app-modal')).toBeNull();
  });

  it('with back, × and Esc go back, and the backdrop still closes', async () => {
    const back = vi.fn();
    const { ref } = open({ back });
    await settle();
    $('.mf-x')!.click();
    ref.dismiss('escape');
    await settle();
    expect(back).toHaveBeenCalledTimes(2);
    expect($('app-modal')).not.toBeNull();
    ref.dismiss('backdrop');
    await settle();
    expect(back).toHaveBeenCalledTimes(2);
    expect($('app-modal')).toBeNull();
  });

  it('with back, asks first when dirty', async () => {
    const back = vi.fn();
    const { ref } = open({ back, dirty: true });
    await settle();
    $('.mf-x')!.click();
    await settle();
    expect(back).not.toHaveBeenCalled();
    $('.nd-confirm')!.click();
    await settle();
    expect(back).toHaveBeenCalledOnce();
    expect($('app-modal')).not.toBeNull();
    ref.close();
    await settle();
  });

  it('opens over another, which waits until the top one closes', async () => {
    const below = open();
    await settle();
    const top = open();
    await settle();
    expect($$('app-modal')).toHaveLength(2);

    expect(() => below.ref.close()).toThrow(/open over this one/);
    expect(below.ref.dismiss('escape')).toBe(false);
    await settle();
    expect($$('app-modal')).toHaveLength(2);

    top.ref.close('picked');
    // The top one is still playing its animation, but the one below can already go.
    below.ref.close('saved');
    await settle();
    expect(await top.closed).toBe('picked');
    expect(await below.closed).toBe('saved');
    expect($$('app-modal')).toHaveLength(0);
  });

  it('Esc closes only the top one, and then the one below', async () => {
    open();
    await settle();
    open();
    await settle();
    const escape = () =>
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    escape();
    await settle();
    expect($$('app-modal')).toHaveLength(1);
    escape();
    await settle();
    expect($$('app-modal')).toHaveLength(0);
  });

  it('one that swaps its content stays below the one over it', async () => {
    const swap = signal(false);
    const below = open({ swap });
    await settle();
    const top = open();
    await settle();
    swap.set(true);
    await settle();
    expect($$('.mf-title')[0].textContent).toContain('Swapped');
    expect(() => below.ref.close()).toThrow(/open over this one/);
    top.ref.close();
    below.ref.close();
    await settle();
    expect($$('app-modal')).toHaveLength(0);
  });

  it('colorScope="all" makes the colour the brand colour inside the modal', async () => {
    open({ color: '#3977d5', colorScope: 'all' });
    await settle();
    const frame = $('app-modal')!;
    expect(frame.hasAttribute('data-brand')).toBe(true);
    expect(frame.style.getPropertyValue('--brand')).toBe('#3977d5');
    expect(frame.style.getPropertyValue('--brand-foreground')).toBe('var(--color-white)');
  });

  it('colorScope="accents" (the default) leaves the brand colour alone', async () => {
    open({ color: '#3977d5' });
    await settle();
    const frame = $('app-modal')!;
    expect(frame.hasAttribute('data-brand')).toBe(false);
    expect(frame.style.getPropertyValue('--brand')).toBe('');
    expect(frame.style.getPropertyValue('--modal-color')).toBe('#3977d5');
  });

  it('reflects the look and size on the host', async () => {
    open({ header: 'brand', edge: true, size: 'xl' });
    await settle();
    const frame = $('app-modal')!;
    expect(frame.getAttribute('data-header')).toBe('brand');
    expect(frame.getAttribute('data-size')).toBe('xl');
    expect(frame.classList).toContain('mf-edge');
  });
});

describe('contrastRatio', () => {
  it('measures WCAG contrast between two hex colours', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('var(--x)', '#fff')).toBeNull();
  });
});

describe('contrastText', () => {
  it('picks dark text on light colours and white on dark ones', () => {
    expect(contrastText('#e5a321')).toBe('var(--on-light)');
    expect(contrastText('#c6f04a')).toBe('var(--on-light)');
    expect(contrastText('#6b4fd8')).toBe('var(--color-white)');
    expect(contrastText('#17191c')).toBe('var(--color-white)');
    expect(contrastText('#fff')).toBe('var(--on-light)');
  });

  it('returns null for anything that is not a hex colour', () => {
    expect(contrastText('var(--color-negative)')).toBeNull();
    expect(contrastText('red')).toBeNull();
  });
});

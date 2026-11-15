import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
  type TemplateRef,
  viewChild,
} from '@angular/core';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import type { Observable } from 'rxjs';
import { NotificationService } from '../../../core/notifications/notification.service';
import { isTheme, type Theme, THEMES } from '../../../core/theme';
import {
  ModalImports,
  type ModalColorScope,
  type ModalHeader,
  type ModalSection,
  type ModalSize,
} from '../../../shared/components/modal/modal.component';
import type {
  NotificationCorner,
  NotificationType,
} from '../../../core/notifications/notification.types';
import { equals, maxLength, min } from '../../../core/notifications/prompt-validators';

/** Default of the size knob below; matches the toast component's fallback. */
const DEFAULT_NOTIFICATION_FONT_PX = 15;

const DEV_THEME_KEY = 'financely.devTheme';

function readDevTheme(): Theme {
  try {
    const saved = localStorage.getItem(DEV_THEME_KEY);
    return isTheme(saved) ? saved : 'cafe';
  } catch {
    return 'cafe';
  }
}

/** What the demo modal template receives (spartan adds `close`). */
interface DemoModal {
  title: string;
  description?: string;
  header?: ModalHeader;
  footer?: ModalSection;
  edge?: boolean;
  color?: string;
  colorScope?: ModalColorScope;
  size?: ModalSize;
  content: 'form' | 'list' | 'chart';
  closeButton?: boolean;
  dismissible?: boolean;
  footerKind?: 'default' | 'none' | 'actions';
}

const LOOKS: { label: string; header?: ModalHeader; footer?: ModalSection; edge?: boolean }[] = [
  { label: '1 · Continuous' },
  { label: '2 · Footer apart', footer: 'band' },
  { label: '3 · Header apart', header: 'band' },
  { label: '4 · Three sections', header: 'band', footer: 'band' },
  { label: '5 · Lines · three sections', header: 'line', footer: 'line' },
  { label: '6 · Lines · header apart', header: 'line' },
  { label: '7 · Lines · footer apart', footer: 'line' },
  { label: '8 · Hairlines', header: 'hairline', footer: 'hairline' },
  { label: '9 · Brand header', header: 'brand' },
  { label: '10 · Edge', edge: true },
  { label: 'Band + hairline', header: 'band', footer: 'hairline' },
];

/**
 * Dev-only page (route /test/overlays): a button for every NotificationService overlay and modal
 * look, size and behaviour, plus knobs to tune the stack. Checks behaviour; the look is the style
 * guide's job.
 */
@Component({
  selector: 'app-overlays-test',
  imports: [HlmButton, HlmInput, ModalImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-[1100px] flex-col gap-8 px-6 py-8">
      <header
        class="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground pb-4"
      >
        <div class="flex flex-col gap-1">
          <span class="type-label">Financely · dev only · test</span>
          <h1 class="type-title">Overlays</h1>
        </div>
        <div class="flex items-center gap-2">
          <span class="type-label">Theme</span>
          @for (t of themes; track t) {
            <button
              hlmBtn
              size="sm"
              [variant]="theme() === t ? 'secondary' : 'ghost'"
              (click)="theme.set(t)"
            >
              {{ t }}
            </button>
          }
        </div>
      </header>

      <section class="flex flex-col gap-4">
        <p class="type-caption">NotificationService. API: docs/notification-service.md.</p>

        <div class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <span class="type-label">Alert · Confirm · Prompt</span>
          <div class="flex flex-wrap gap-2">
            <button hlmBtn variant="outline" (click)="alert()">Alert</button>
            <button hlmBtn variant="outline" (click)="confirm(false)">Confirm</button>
            <button hlmBtn variant="outline" (click)="confirm(true)">Confirm · destructive</button>
            <button hlmBtn variant="outline" (click)="confirmNotDismissible()">
              Confirm · not dismissible
            </button>
            <button hlmBtn variant="outline" (click)="prompt()">Prompt · single call</button>
            <button hlmBtn variant="outline" (click)="newEnvelope()">Prompt · configured</button>
            <button hlmBtn variant="outline" (click)="deleteAccount()">
              Prompt · configured, destructive
            </button>
            <button hlmBtn variant="outline" (click)="twoAtOnce()">Open two at once</button>
          </div>
          <p class="type-caption">
            Last result: <span class="font-mono text-foreground">{{ lastResult() }}</span>
          </p>
        </div>

        <div class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <span class="type-label">Toasts · popups</span>
          <div class="flex flex-wrap gap-2">
            @for (t of types; track t) {
              <button hlmBtn variant="outline" (click)="notifications.toast(t, toastTitles[t])">
                Toast · {{ t }}
              </button>
            }
          </div>
          <div class="flex flex-wrap gap-2">
            @for (t of types; track t) {
              <button hlmBtn variant="outline" (click)="notifications.popup(t, popupTitles[t])">
                Popup · {{ t }}
              </button>
            }
          </div>
          <div class="flex flex-wrap gap-2">
            @for (t of types; track t) {
              <button
                hlmBtn
                variant="outline"
                (click)="notifications.popup(t, bigPopups[t][0], bigPopups[t][1])"
              >
                Big popup · {{ t }}
              </button>
            }
          </div>
          <p class="type-caption">
            Click a button again while its notification is showing to see the ×N count.
          </p>
          <div class="flex flex-wrap items-center gap-2">
            <span class="type-label">Corner</span>
            @for (c of corners; track c) {
              <button
                hlmBtn
                size="sm"
                [variant]="notifications.corner() === c ? 'secondary' : 'ghost'"
                (click)="notifications.setCorner(c)"
              >
                {{ c }}
              </button>
            }
          </div>
          <div class="flex flex-wrap items-center gap-4">
            <label class="flex items-center gap-2">
              <span class="type-label">Max visible</span>
              <input
                hlmInput
                type="number"
                class="w-20"
                min="1"
                max="20"
                [value]="notifications.maxVisible()"
                (input)="setMaxVisible($event)"
              />
            </label>
            <label class="flex items-center gap-2">
              <span class="type-label">Text size (px)</span>
              <input
                hlmInput
                type="number"
                class="w-20"
                min="10"
                max="24"
                [value]="fontPx()"
                (input)="setFontPx($event)"
              />
            </label>
            <span class="type-caption"
              >For tuning only; not saved. Icons scale with the text. Clear the stack after changing
              the size: Sonner measures each notification when it appears, so ones already showing
              can overlap.</span
            >
          </div>
        </div>
      </section>

      <section class="flex flex-col gap-4">
        <p class="type-caption">
          Modal frame (app-modal), opened with spartan's BrnDialogService. Usage: docs/modals.md.
        </p>
        <div class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <span class="type-label">Looks</span>
          <div class="flex flex-wrap gap-2">
            @for (look of looks; track look.label) {
              <button
                hlmBtn
                variant="outline"
                (click)="
                  openDemo({
                    title: 'Edit envelope',
                    description: 'Groceries · since Jan 2026',
                    header: look.header,
                    footer: look.footer,
                    edge: look.edge,
                    content: 'form',
                    footerKind: 'actions',
                  })
                "
              >
                {{ look.label }}
              </button>
            }
          </div>
          <span class="type-label"
            >Colour (accents: brand header, edge, lines · all: everything)</span
          >
          <div class="flex flex-wrap gap-2">
            @for (c of colours; track c.label) {
              <button
                hlmBtn
                variant="outline"
                (click)="
                  openDemo({
                    title: c.label,
                    description: 'color = ' + c.color,
                    header: c.header,
                    footer: 'line',
                    edge: c.edge,
                    color: c.color,
                    colorScope: c.scope,
                    content: 'form',
                    footerKind: 'actions',
                  })
                "
              >
                {{ c.label }}
              </button>
            }
          </div>
          <span class="type-label">Sizes</span>
          <div class="flex flex-wrap gap-2">
            @for (size of sizes; track size.size) {
              <button
                hlmBtn
                variant="outline"
                (click)="
                  openDemo({
                    title: size.title,
                    description: size.label,
                    header: 'line',
                    footer: 'line',
                    size: size.size,
                    content: size.content,
                  })
                "
              >
                {{ size.label }}
              </button>
            }
          </div>
          <span class="type-label">Behaviour</span>
          <div class="flex flex-wrap gap-2">
            <button
              hlmBtn
              variant="outline"
              (click)="openDemo({ title: 'No ×', closeButton: false, content: 'form' })"
            >
              No ×
            </button>
            <button
              hlmBtn
              variant="outline"
              (click)="
                openDemo({
                  title: 'Not dismissible',
                  description: 'Esc and the backdrop do nothing; × and Close work.',
                  dismissible: false,
                  content: 'form',
                })
              "
            >
              Not dismissible
            </button>
            <button
              hlmBtn
              variant="outline"
              (click)="
                openDemo({
                  title: 'No footer',
                  description: 'An empty appModalFooter element',
                  footerKind: 'none',
                  content: 'list',
                })
              "
            >
              No footer
            </button>
            <button hlmBtn variant="outline" (click)="openDirty()">Unsaved changes</button>
          </div>
          <p class="type-caption">
            The form modals also have buttons to try a confirm over the modal and a second modal
            (which must fail).
          </p>
        </div>
      </section>
    </main>

    <ng-template #demo let-ctx>
      <app-modal
        #m
        [title]="ctx.title"
        [description]="ctx.description"
        [header]="ctx.header ?? 'none'"
        [footer]="ctx.footer ?? 'none'"
        [edge]="ctx.edge ?? false"
        [color]="ctx.color"
        [colorScope]="ctx.colorScope ?? 'accents'"
        [size]="ctx.size ?? 'md'"
        [closeButton]="ctx.closeButton ?? true"
        [dismissible]="ctx.dismissible ?? true"
      >
        @switch (ctx.content) {
          @case ('form') {
            <div class="flex flex-col gap-3">
              <div class="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
                <label class="flex flex-col gap-1.5">
                  <span class="font-medium text-dlg-label">Name</span>
                  <input hlmInput [class]="fieldClass" value="Groceries" />
                </label>
                <label class="flex flex-col gap-1.5">
                  <span class="font-medium text-dlg-label">Monthly budget</span>
                  <input hlmInput [class]="fieldClass + ' font-mono'" value="250,00 €" />
                </label>
              </div>
              <div class="flex flex-wrap gap-2">
                <button hlmBtn type="button" class="modal-btn" (click)="confirmOverModal()">
                  Confirm over this modal
                </button>
                <button hlmBtn type="button" class="modal-btn" (click)="secondModal()">
                  Open a second modal
                </button>
              </div>
            </div>
          }
          @case ('list') {
            @for (row of movements; track $index) {
              <div class="flex justify-between gap-3 border-b border-divider py-2">
                <span
                  >{{ row[0] }}
                  <span class="block font-mono text-xs text-dlg-muted">{{ row[1] }}</span></span
                >
                <span class="type-amount text-negative">{{ row[2] }}</span>
              </div>
            }
          }
          @case ('chart') {
            <div class="grid h-full min-h-[240px] grid-cols-12 items-end gap-2.5">
              @for (bar of bars; track $index) {
                <div class="flex h-full items-end gap-[3px]">
                  <div class="flex-1 rounded-t-sm bg-positive" [style.height.%]="bar[0]"></div>
                  <div class="flex-1 rounded-t-sm bg-negative" [style.height.%]="bar[1]"></div>
                </div>
              }
            </div>
          }
        }
        @if (ctx.footerKind === 'none') {
          <div appModalFooter></div>
        } @else if (ctx.footerKind === 'actions') {
          <div appModalFooter>
            <button
              hlmBtn
              type="button"
              class="modal-btn-danger mr-auto"
              (click)="m.close('deleted')"
            >
              Delete
            </button>
            <button hlmBtn type="button" class="modal-btn" (click)="m.dismiss()">Cancel</button>
            <button hlmBtn type="button" class="modal-btn-primary" (click)="m.close('saved')">
              Save
            </button>
          </div>
        }
      </app-modal>
    </ng-template>

    <ng-template #dirty>
      <app-modal
        #m
        title="Rename envelope"
        description="Change the name, then try ×, Esc, the backdrop or Cancel"
        header="line"
        footer="line"
        [dirty]="draft() !== 'Groceries'"
      >
        <label class="flex flex-col gap-1.5">
          <span class="font-medium text-dlg-label">Name</span>
          <input
            hlmInput
            [class]="fieldClass"
            [value]="draft()"
            (input)="draft.set(valueOf($event))"
          />
        </label>
        <div appModalFooter>
          <button hlmBtn type="button" class="modal-btn" (click)="m.dismiss()">Cancel</button>
          <button hlmBtn type="button" class="modal-btn-primary" (click)="m.close(draft())">
            Save
          </button>
        </div>
      </app-modal>
    </ng-template>
  `,
})
export class OverlaysTestComponent {
  protected readonly notifications = inject(NotificationService);
  protected readonly lastResult = signal('—');
  protected readonly fontPx = signal(DEFAULT_NOTIFICATION_FONT_PX);
  protected readonly themes = THEMES;
  /** Applied to <html> while this page is open (overlays render outside the page). */
  protected readonly theme = signal<Theme>(readDevTheme());

  private readonly dialog = inject(BrnDialogService);
  private readonly demo = viewChild.required<TemplateRef<unknown>>('demo');
  private readonly dirtyTemplate = viewChild.required<TemplateRef<unknown>>('dirty');
  protected readonly draft = signal('Groceries');
  protected readonly looks = LOOKS;
  protected readonly colours: {
    label: string;
    color: string;
    header?: ModalHeader;
    edge?: boolean;
    scope?: ModalColorScope;
  }[] = [
    { label: 'Brand header · light colour', color: '#e5a321', header: 'brand' },
    { label: 'Brand header · dark colour', color: '#6b4fd8', header: 'brand' },
    { label: 'Brand header · envelope blue', color: '#3977d5', header: 'brand' },
    { label: 'Edge · type colour', color: 'var(--color-negative)', edge: true },
    { label: 'All · envelope blue', color: '#3977d5', header: 'brand', scope: 'all' },
    { label: 'All · light colour', color: '#e5a321', header: 'brand', scope: 'all' },
    { label: 'All · dark colour', color: '#6b4fd8', edge: true, scope: 'all' },
    { label: 'All · error red', color: 'var(--color-negative)', edge: true, scope: 'all' },
  ];
  protected readonly sizes: {
    size: ModalSize;
    label: string;
    title: string;
    content: DemoModal['content'];
  }[] = [
    { size: 'md', label: 'Medium · 560', title: 'Groceries · April 2026', content: 'list' },
    { size: 'lg', label: 'Large · 720', title: 'Groceries · April 2026', content: 'list' },
    { size: 'xl', label: 'Extra-large · 960', title: 'Cash flow', content: 'chart' },
    { size: 'full', label: 'Full', title: 'Cash flow', content: 'chart' },
  ];
  protected readonly movements = Array.from({ length: 16 }, (_, i) => [
    ['Supermarket', 'Market', 'Bakery', 'Butcher'][i % 4],
    `${28 - i} Apr`,
    `−${(12 + ((i * 37) % 60)).toFixed(2).replace('.', ',')} €`,
  ]);
  protected readonly bars = [78, 80, 82, 79, 80, 81, 80, 82, 79, 80, 86, 90].map((inc, i) => [
    inc,
    [60, 66, 74, 70, 58, 62, 64, 88, 55, 57, 66, 52][i],
  ]);
  protected readonly fieldClass =
    'h-9 rounded-md border-dlg-input bg-dlg-field text-dlg-field-foreground focus-visible:ring-0 focus-visible:border-dlg-focus';

  constructor() {
    const root = document.documentElement;
    const appTheme = root.dataset['theme'];
    effect(() => {
      const theme = this.theme();
      root.dataset['theme'] = theme;
      try {
        localStorage.setItem(DEV_THEME_KEY, theme);
      } catch {
        // Storage unavailable: the choice lasts for this visit only.
      }
    });
    // Leaving the page restores the app's theme.
    inject(DestroyRef).onDestroy(() => {
      if (appTheme) root.dataset['theme'] = appTheme;
    });
  }

  protected openDemo(options: DemoModal): void {
    this.show(this.dialog.open(this.demo(), undefined, options).closed$);
  }

  protected openDirty(): void {
    this.draft.set('Groceries');
    this.show(this.dialog.open(this.dirtyTemplate()).closed$);
  }

  protected confirmOverModal(): void {
    this.notifications
      .confirm({ title: 'Over a modal', text: 'A blocking preset can open over a modal.' })
      .subscribe();
  }

  protected secondModal(): void {
    try {
      this.dialog.open(this.demo(), undefined, { title: 'Second', content: 'form' });
    } catch (e) {
      this.notifications.popupError('Second modal refused', (e as Error).message);
    }
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected setMaxVisible(event: Event): void {
    const n = (event.target as HTMLInputElement).valueAsNumber;
    if (Number.isInteger(n) && n >= 1) this.notifications.maxVisible.set(n);
  }

  /** Sets the CSS variable the toast component reads its size from. */
  protected setFontPx(event: Event): void {
    const px = (event.target as HTMLInputElement).valueAsNumber;
    if (!(px >= 8)) return;
    this.fontPx.set(px);
    document.documentElement.style.setProperty('--notification-font-size', `${px}px`);
  }

  protected readonly types: NotificationType[] = ['success', 'error', 'warning', 'info'];
  protected readonly corners: NotificationCorner[] = [
    'top-left',
    'top-right',
    'bottom-left',
    'bottom-right',
  ];
  protected readonly toastTitles: Record<NotificationType, string> = {
    success: 'Movement added',
    error: 'Couldn’t save the movement',
    warning: 'Groceries is over budget',
    info: 'Movement duplicated',
  };
  protected readonly popupTitles: Record<NotificationType, string> = {
    success: 'Backup saved',
    error: 'Couldn’t reach the database',
    warning: 'Groceries is over budget',
    info: '3 periodic movements created',
  };
  protected readonly bigPopups: Record<NotificationType, [string, string]> = {
    success: ['Import finished', '120 movements imported, 4 skipped as duplicates.'],
    error: [
      'Backup failed',
      'The last successful backup was 3 days ago. Check the backup folder in settings.',
    ],
    warning: ['2 envelopes over budget', 'Groceries and Leisure went over their April budget.'],
    info: [
      '3 periodic movements created',
      'Rent, Gym and Phone were added for May while the app was closed.',
    ],
  };

  protected alert(): void {
    this.show(
      this.notifications.alert({
        title: 'Import finished',
        text: '120 movements imported. 4 were skipped because they already existed.',
      }),
    );
  }

  protected confirm(destructive: boolean): void {
    this.show(
      destructive
        ? this.notifications.confirm({
            title: 'Delete envelope?',
            text: '“Groceries” and its budget history will be deleted. Its movements stay, without an envelope.',
            confirmText: 'Delete envelope',
            destructive: true,
          })
        : this.notifications.confirm({
            title: 'Skip this month?',
            text: '“Rent” won’t be created for April. You can still add it by hand.',
            confirmText: 'Skip month',
          }),
    );
  }

  protected confirmNotDismissible(): void {
    this.show(
      this.notifications.confirm({
        title: 'Keep going?',
        text: 'Backdrop clicks and Esc do nothing here; use the buttons.',
        confirmText: 'Keep going',
        dismissible: false,
      }),
    );
  }

  protected prompt(): void {
    this.show(
      this.notifications.prompt({
        title: 'Rename envelope',
        label: 'Name',
        initialValue: 'Groceries',
        confirmText: 'Rename',
      }),
    );
  }

  protected newEnvelope(): void {
    const p = this.notifications
      .createPrompt({ title: 'New envelope', confirmText: 'Create' })
      .addText('Each envelope gets its own monthly budget.')
      .addTextInput('name', {
        label: 'Name',
        required: true,
        validators: [maxLength(40, 'At most 40 characters.')],
      })
      .addNumberInput('budget', {
        label: 'Monthly budget',
        initial: 0,
        validators: [min(0, 'Can’t be negative.')],
      })
      .addCheckbox('rollover', { label: 'Roll over what is left' });
    this.show(this.notifications.openPrompt(p));
  }

  protected deleteAccount(): void {
    const p = this.notifications
      .createPrompt({ title: 'Delete account?', confirmText: 'Delete account', destructive: true })
      .addText('Type the account name to confirm. This can’t be undone.')
      .addTextInput('name', {
        label: 'Account name',
        placeholder: 'Main account',
        validators: [equals('Main account', 'Doesn’t match “Main account”.')],
      })
      .addTextInput('reason', { label: 'Reason (optional)' })
      .addCheckbox('understood', { label: 'I understand this can’t be undone', required: true });
    this.show(this.notifications.openPrompt(p));
  }

  protected twoAtOnce(): void {
    this.confirm(false);
    try {
      this.alert();
    } catch (e) {
      this.lastResult.set(`threw: ${(e as Error).message}`);
    }
  }

  private show(result$: Observable<unknown>): void {
    this.lastResult.set('open…');
    result$.subscribe((r) => this.lastResult.set(r === undefined ? 'closed' : JSON.stringify(r)));
  }
}

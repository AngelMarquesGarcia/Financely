import { Component, input } from '@angular/core';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { AmountComponent } from '../amount/amount.component';
import type { FiguresRow } from './figures';

/** In, out and total, a row each. Not a card on its own. */
@Component({
  selector: 'app-figures-table',
  imports: [AmountComponent, HlmTableImports],
  template: `
    <table hlmTable>
      <thead hlmTHead>
        <tr hlmTr>
          <th hlmTh class="w-full">{{ corner() }}</th>
          @for (column of columns; track column) {
            <th hlmTh class="min-w-24 text-end">{{ column }}</th>
          }
        </tr>
      </thead>
      <tbody hlmTBody>
        @for (row of rows(); track $index) {
          <tr hlmTr class="hover:bg-transparent">
            <td hlmTd>{{ row.label }}</td>
            @for (cell of row.cells; track $index) {
              <td hlmTd class="text-end">
                <app-amount [amount]="cell" [decimals]="decimals()" />
              </td>
            }
          </tr>
        }
      </tbody>
    </table>
  `,
  host: { class: 'block min-w-0' },
})
export class FiguresTableComponent {
  readonly rows = input.required<FiguresRow[]>();
  /** Over the names of the rows. */
  readonly corner = input('');
  readonly decimals = input(true);

  protected readonly columns = ['In', 'Out', 'Total'];
}

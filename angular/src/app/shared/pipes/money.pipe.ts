import { Pipe, PipeTransform } from '@angular/core';
import { fmtMoney } from '../utils';

/** `{{ cents | money }}`, `{{ cents | money: true }}` (with "+"), `{{ cents | money: false : false }}` (no decimals). */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(cents: number | null | undefined, sign = false, decimals = true): string {
    if (cents == null) return '—';
    return fmtMoney(cents, { sign, decimals });
  }
}

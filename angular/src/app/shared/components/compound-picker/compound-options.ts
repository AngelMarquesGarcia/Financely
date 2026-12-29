import { foldText } from '@shared/text';
import type { CompoundMovementT, MovementT, OwnerMonth } from '@shared/types';
import { sameYearMonth, yearMonthOf } from '@shared/year-month';
import { fmtMonthYear, signedCents } from '../../utils';

/** A group and all its movements. */
export interface CompoundOption {
  compound: CompoundMovementT;
  movements: MovementT[];
}

/** Of the same account, and if it's cancelable, in the envelope its movements share. */
export function canTake({ compound, movements }: CompoundOption, movement: MovementT): boolean {
  if (compound.accountId !== movement.accountId) return false;
  if (!compound.isCancelable) return true;
  const envelopes = new Set(movements.flatMap((m) => [...m.envelopeIdMap.keys()]));
  return [...movement.envelopeIdMap.keys()].every((id) => envelopes.has(id));
}

const lastDate = ({ movements }: CompoundOption): number =>
  Math.max(...movements.map((m) => m.date.getTime()));

/** The ones whose name has the text, without case or accents; the one with the latest movement first. */
export function searchCompounds(options: CompoundOption[], text: string): CompoundOption[] {
  const query = foldText(text.trim());
  return options
    .filter((o) => foldText(o.compound.name).includes(query))
    .sort((a, b) => lastDate(b) - lastDate(a));
}

export const totalOf = ({ movements }: CompoundOption): number =>
  movements.reduce((sum, m) => sum + signedCents(m), 0);

/** Where a group counts: "November 2026", "Yearly" or "Each month". */
export function ownerText(owner: OwnerMonth): string {
  if (owner === 'yearly') return 'Yearly';
  return owner ? fmtMonthYear(owner.year, owner.month) : 'Each month';
}

/** What changes for the movement in that group, besides being in it. */
export function effectsOn(movement: MovementT, { compound }: CompoundOption): string[] {
  const effects: string[] = [];
  const { ownerMonth } = compound;
  if (ownerMonth === 'yearly')
    effects.push(
      'It will count in the year as a whole, and in no month, like the rest of the group.',
    );
  else if (ownerMonth && !sameYearMonth(ownerMonth, yearMonthOf(movement.date)))
    effects.push(`It will count in ${ownerText(ownerMonth)}, like the rest of the group.`);
  if (compound.isAnomalous && !movement.isAnomalous)
    effects.push('It will be marked as anomalous, like the rest of the group.');
  return effects;
}

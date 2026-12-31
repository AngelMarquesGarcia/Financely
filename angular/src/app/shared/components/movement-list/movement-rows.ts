import type { CategoryT, CompoundMovementT, EnvelopeT, MovementT, TagT } from '@shared/types';
import { categoryColor, envelopeColor } from '../../chart-data';
import { fmtMoney, fmtMonthYear, fmtShortDate, signedCents } from '../../utils';

export interface EnvelopeShare {
  id: number;
  name: string;
  color: string;
  signedCents: number;
}

/** A movement as the movement lists show it. */
export interface MovementRow {
  id: number;
  name: string;
  /** Why it's marked, one line per reason. */
  notes: string[];
  /** A dot by its name. */
  anomalous: boolean;
  /** Greyed out: its group counts in another month or in the year, so it doesn't count in its own. */
  muted: boolean;
  /** The row's background: tinted when tentative. */
  rowClass: string;
  date: string;
  category: { label: string; color: string } | null;
  /** The envelopes it's in; with `onlyEnvelopes`, those of them. */
  envelopes: EnvelopeShare[];
  /** With `onlyEnvelopes`, the rest of its split: with any, the row shows only a part. */
  others: EnvelopeShare[];
  tags: TagT[];
  concept: string;
  /** What `envelopes` add up to. */
  signedCents: number;
}

/** The group the movement belongs to and where it counts, if that isn't this movement's month. */
function groupCountedElsewhere(
  m: MovementT,
  compounds: CompoundMovementT[],
): { name: string; where: string } | null {
  const group = compounds.find((c) => c.id === m.parentId);
  const owner = group?.ownerMonth;
  if (!owner) return null;
  if (owner === 'yearly') return { name: group.name, where: 'the year as a whole' };
  if (owner.year === m.date.getFullYear() && owner.month === m.date.getMonth()) return null;
  return { name: group.name, where: fmtMonthYear(owner.year, owner.month) };
}

function markOf(
  m: MovementT,
  compounds: CompoundMovementT[],
): Pick<MovementRow, 'notes' | 'anomalous' | 'muted' | 'rowClass'> {
  const group = groupCountedElsewhere(m, compounds);
  const notes: string[] = [];
  if (m.isTentative) notes.push('Tentative: waiting to be confirmed.');
  if (m.isAnomalous) notes.push('Anomalous: left out of the statistics without anomalies.');
  if (group) notes.push(`Part of "${group.name}", which counts in ${group.where} instead.`);

  let rowClass = 'hover:bg-hover';
  if (m.isTentative) rowClass = 'bg-tentative-row hover:bg-tentative-row';
  else if (group) rowClass = 'bg-background hover:bg-background text-muted-foreground';
  return {
    notes,
    anomalous: m.isAnomalous,
    muted: group !== null,
    rowClass,
  };
}

/** Within a day, the last added goes first. */
export function mostRecentFirst(movements: MovementT[]): MovementT[] {
  return [...movements].sort((a, b) => b.date.getTime() - a.date.getTime() || b.id - a.id);
}

/**
 * The movements ready to show, most recent first. With `onlyEnvelopes`, a split one shows only its part
 * in those envelopes. One in none of them shouldn't be in the list, and shows whole.
 */
export function buildMovementRows(
  movements: MovementT[],
  envelopes: EnvelopeT[],
  categories: CategoryT[] = [],
  tagsByMovement: Record<number, TagT[]> = {},
  compounds: CompoundMovementT[] = [],
  onlyEnvelopes: readonly number[] | null = null,
): MovementRow[] {
  return mostRecentFirst(movements).map((m) => {
    const cat = categories.find((c) => c.id === m.categoryId);
    const mark = markOf(m, compounds);
    const shares = [...m.envelopeIdMap].map(([id, cents]) => ({
      id,
      name: envelopes.find((e) => e.id === id)?.name ?? `#${id}`,
      color: envelopeColor(envelopes, id),
      signedCents: m.isPositive ? cents : -cents,
    }));
    const listed = shares.filter((s) => !onlyEnvelopes || onlyEnvelopes.includes(s.id));
    const shown = listed.length ? listed : shares;
    const others = shares.filter((s) => !shown.includes(s));
    const wholeCents = signedCents(m);
    const shownCents = others.length
      ? shown.reduce((sum, s) => sum + s.signedCents, 0)
      : wholeCents;
    if (others.length)
      mark.notes.push(
        `Split: ${fmtMoney(shownCents, { sign: true })} of ${fmtMoney(wholeCents, { sign: true })}. The rest is in other envelopes.`,
      );
    return {
      id: m.id,
      name: m.name,
      ...mark,
      date: fmtShortDate(m.date),
      category: cat
        ? { label: `${cat.emoji ?? ''} ${cat.name}`.trim(), color: categoryColor(cat) }
        : null,
      envelopes: shown,
      others,
      tags: tagsByMovement[m.id] ?? [],
      concept: m.concept ?? '',
      signedCents: shownCents,
    };
  });
}

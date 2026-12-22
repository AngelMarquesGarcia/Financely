import type { CategoryT, CompoundMovementT, EnvelopeT, MovementT, TagT } from '@shared/types';
import { categoryColor, envelopeColor } from '../../chart-data';
import { fmtMonthYear, fmtShortDate, signedCents } from '../../utils';

export interface EnvelopeShare {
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
  /** Greyed out: its group counts in another month, so it doesn't count in its own. */
  muted: boolean;
  /** The row's background: tinted when tentative. */
  rowClass: string;
  date: string;
  category: { label: string; color: string } | null;
  envelopes: EnvelopeShare[];
  tags: TagT[];
  concept: string;
  signedCents: number;
}

/** The group the movement belongs to, if that group counts in another month. */
function groupCountedElsewhere(
  m: MovementT,
  compounds: CompoundMovementT[],
): { name: string; month: string } | null {
  const group = compounds.find((c) => c.id === m.parentId);
  const owner = group?.ownerMonth;
  if (!owner) return null;
  if (owner.year === m.date.getFullYear() && owner.month === m.date.getMonth()) return null;
  return { name: group.name, month: fmtMonthYear(owner.year, owner.month) };
}

function markOf(
  m: MovementT,
  compounds: CompoundMovementT[],
): Pick<MovementRow, 'notes' | 'anomalous' | 'muted' | 'rowClass'> {
  const group = groupCountedElsewhere(m, compounds);
  const notes: string[] = [];
  if (m.isTentative) notes.push('Tentative: waiting to be confirmed.');
  if (m.isAnomalous) notes.push('Anomalous: left out of the statistics without anomalies.');
  if (group) notes.push(`Part of "${group.name}", which counts in ${group.month} instead.`);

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

/** The movements ready to show, most recent first. */
export function buildMovementRows(
  movements: MovementT[],
  envelopes: EnvelopeT[],
  categories: CategoryT[] = [],
  tagsByMovement: Record<number, TagT[]> = {},
  compounds: CompoundMovementT[] = [],
): MovementRow[] {
  return [...movements]
    .sort((a, b) => b.date.getTime() - a.date.getTime() || b.id - a.id)
    .map((m) => {
      const cat = categories.find((c) => c.id === m.categoryId);
      return {
        id: m.id,
        name: m.name,
        ...markOf(m, compounds),
        date: fmtShortDate(m.date),
        category: cat
          ? { label: `${cat.emoji ?? ''} ${cat.name}`.trim(), color: categoryColor(cat) }
          : null,
        envelopes: [...m.envelopeIdMap].map(([id, cents]) => ({
          name: envelopes.find((e) => e.id === id)?.name ?? `#${id}`,
          color: envelopeColor(envelopes, id),
          signedCents: m.isPositive ? cents : -cents,
        })),
        tags: tagsByMovement[m.id] ?? [],
        concept: m.concept ?? '',
        signedCents: signedCents(m),
      };
    });
}

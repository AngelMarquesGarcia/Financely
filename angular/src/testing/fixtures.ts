import type { CategoryT, EnvelopeT, MovementT } from '@shared/types';

export const ENVELOPES: EnvelopeT[] = [
  {
    id: 1,
    name: 'Main',
    accountId: 1,
    isDefault: true,
    startingBalance: 10000,
    budgetCents: null,
    maxSavingsCents: null,
    overflowsTo: null,
    creationDate: new Date(2026, 0, 1),
  },
  {
    id: 2,
    name: 'Food',
    accountId: 1,
    isDefault: false,
    startingBalance: 0,
    budgetCents: 30000,
    maxSavingsCents: null,
    overflowsTo: null,
    creationDate: new Date(2026, 0, 1),
  },
];

export const CATEGORIES: CategoryT[] = [
  { id: 1, name: 'Groceries', color: '#d23b2b', emoji: '🛒', envelopeId: 2, isDefault: false },
  { id: 2, name: 'Salary', color: '#1c8a4d', emoji: '💼', envelopeId: 1, isDefault: true },
];

let nextId = 1;

export function movement(over: Partial<MovementT> & { split?: [number, number][] }): MovementT {
  const quantityCents = over.quantityCents ?? 1000;
  return {
    id: nextId++,
    accountId: 1,
    name: 'Movement',
    concept: null,
    quantityCents,
    isPositive: false,
    date: new Date(2026, 3, 10),
    categoryId: 1,
    envelopeIdMap: new Map(over.split ?? [[2, quantityCents]]),
    additionalNotes: null,
    templateId: null,
    isTentative: false,
    isAnomalous: false,
    parentId: null,
    ...over,
  };
}

import type { MovementT, PeriodicMovementT } from '@shared/types';

/**
 * The movement a periodic movement will create on `date`, to show it before it exists. Not saved:
 * its id is 0. Receiving it is `periodic:instantiateCurrent`, which can only change the date, the
 * amount and the envelopes; the rest is the template's.
 */
export function upcomingMovement(template: PeriodicMovementT, date: Date): MovementT {
  return {
    id: 0,
    accountId: template.accountId,
    name: template.name,
    concept: template.concept,
    quantityCents: template.quantityCents,
    isPositive: template.isPositive,
    date,
    categoryId: template.categoryId,
    envelopeIdMap: new Map(template.envelopeIdMap),
    additionalNotes: template.additionalNotes,
    templateId: template.id,
    isTentative: false,
    isAnomalous: false,
    parentId: null,
  };
}

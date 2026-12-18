import type { PeriodicMovementT } from '@shared/types';
import { upcomingMovement } from './upcoming-movement';

describe('upcomingMovement', () => {
  it('takes everything from the template, on the given date, without an id', () => {
    const template: PeriodicMovementT = {
      id: 4,
      accountId: 1,
      name: 'Gas',
      concept: 'ABC',
      quantityCents: 7382,
      isPositive: false,
      dayOfMonth: 13,
      categoryId: 3,
      envelopeIdMap: new Map([[3, 7382]]),
      additionalNotes: 'Estimated',
      active: true,
      startMonth: { year: 2026, month: 0 },
      lastCreatedMonth: null,
    };
    const date = new Date(2026, 11, 13);
    const m = upcomingMovement(template, date);
    expect(m).toMatchObject({ id: 0, templateId: 4, name: 'Gas', date, isTentative: false });
    expect(m.envelopeIdMap).toEqual(template.envelopeIdMap);
    expect(m.envelopeIdMap).not.toBe(template.envelopeIdMap);
  });
});

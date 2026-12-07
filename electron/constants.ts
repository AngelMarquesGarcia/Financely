/** The name of the default envelope the app creates on its own: the bootstrap account's, and an
 *  account's when it's created without a list of envelopes. */
export const DEFAULT_ENVELOPE_NAME = 'Unassigned';

export const tables = {
  accounts: 'accounts',
  envelopes: 'envelopes',
  categories: 'categories',
  defaults: 'defaults',
  movements: 'movements',
  movementEnvelopes: 'movement_envelopes',
  compoundMovements: 'compound_movements',
  transfers: 'transfers',
  tags: 'tags',
  movementTags: 'movement_tags',
  periodicMovements: 'periodic_movements',
  periodicMovementEnvelopes: 'periodic_movement_envelopes',
  periodicMovementTags: 'periodic_movement_tags',
  periodSummaries: 'period_summaries',
  writeFlags: 'write_flags',
  metadata: 'meta',
} as const;

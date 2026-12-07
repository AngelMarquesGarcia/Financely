import { Channels } from './channels';
import { handle, validId, validIds } from './ipc-utils';
import { existing } from '../services/checks';
import { movementService } from '../services/movement.service';
import { filterSummaryService } from '../services/filter-summary.service';
import { MovementT, MovementFilter } from '@shared/types';
import { Movement } from '@shared/domain';

export function registerMovementHandlers(): void {
  handle(Channels.MOVEMENT_CREATE, (_event, arg: Omit<MovementT, 'id'>) =>
    movementService.create(
      arg.accountId,
      arg.name,
      arg.concept,
      arg.quantityCents,
      arg.isPositive,
      arg.date,
      arg.categoryId,
      arg.envelopeIdMap,
      arg.additionalNotes,
      arg.isAnomalous,
    ),
  );

  handle(Channels.MOVEMENT_GET_ALL, (_event, filter?: MovementFilter) =>
    movementService.getAll(filter),
  );

  handle(Channels.MOVEMENT_GET_BY_ID, (_event, id: number) =>
    existing(movementService.getById(validId(id, 'Movement')), 'Movement', id),
  );

  handle(Channels.MOVEMENT_UPDATE, (_event, movement: MovementT) => {
    validId(movement?.id, 'Movement');
    movementService.update(Movement.from(movement));
  });

  handle(Channels.MOVEMENT_DELETE, (_event, id: number) =>
    movementService.delete(validId(id, 'Movement')),
  );

  handle(Channels.MOVEMENT_DELETE_MANY, (_event, ids: number[]) =>
    movementService.deleteMany(validIds(ids, 'Movement')),
  );

  handle(Channels.MOVEMENT_CONFIRM, (_event, id: number) =>
    movementService.confirm(validId(id, 'Movement')),
  );

  handle(Channels.MOVEMENT_SUGGEST_NAMES, (_event, arg: { prefix: string; limit?: number }) =>
    movementService.suggestNames(arg.prefix, arg.limit),
  );

  handle(Channels.MOVEMENT_GET_FILTER_SUMMARY, (_event, filter: MovementFilter) =>
    filterSummaryService.generateFilterSummary(filter),
  );
}

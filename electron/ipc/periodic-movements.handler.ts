import { Channels } from './channels';
import { found, handle, validId, validIds } from './ipc-utils';
import { AppErrorCode } from '@shared/error-codes';
import { periodicMovementService } from '../services/periodic-movement.service';
import { PeriodicMovementT } from '@shared/types';

type NewTemplate = Omit<
  PeriodicMovementT,
  'id' | 'active' | 'lastCreatedYear' | 'lastCreatedMonth' | 'startYear' | 'startMonth'
>;

export function registerPeriodicMovementHandlers(): void {
  handle(Channels.PERIODIC_CREATE, (_event, arg: { template: NewTemplate; tagIds: number[] }) =>
    periodicMovementService.create(arg.template, validIds(arg?.tagIds ?? [], 'Tag')),
  );

  handle(Channels.PERIODIC_GET_ALL, (_event) => periodicMovementService.getAll());

  handle(Channels.PERIODIC_GET_BY_ID, (_event, id: number) =>
    found(
      periodicMovementService.getById(validId(id, 'PeriodicMovement')),
      AppErrorCode.PERIODIC_NOT_FOUND,
      id,
    ),
  );

  handle(Channels.PERIODIC_GET_TAGS, (_event, id: number) =>
    periodicMovementService.getTagsForPeriodicMovement(validId(id, 'PeriodicMovement')),
  );

  handle(
    Channels.PERIODIC_UPDATE,
    (_event, arg: { template: PeriodicMovementT; tagIds: number[] }) => {
      validId(arg?.template?.id, 'PeriodicMovement');
      return periodicMovementService.update(arg.template, validIds(arg.tagIds ?? [], 'Tag'));
    },
  );

  handle(Channels.PERIODIC_DELETE, (_event, id: number) =>
    periodicMovementService.delete(validId(id, 'PeriodicMovement')),
  );

  handle(Channels.PERIODIC_SET_ACTIVE, (_event, arg: { id: number; active: boolean }) =>
    periodicMovementService.setActive(validId(arg?.id, 'PeriodicMovement'), arg.active),
  );

  handle(Channels.PERIODIC_RUN_DUE, (_event) => periodicMovementService.generateDueForAll());

  handle(
    Channels.PERIODIC_INSTANTIATE_CURRENT,
    (
      _event,
      arg: { id: number; date?: Date; amountCents?: number; envelopeIdMap?: Map<number, number> },
    ) =>
      periodicMovementService.instantiateCurrentMonthEarly(
        validId(arg?.id, 'PeriodicMovement'),
        arg.date,
        arg.amountCents,
        arg.envelopeIdMap,
      ),
  );

  handle(Channels.PERIODIC_SKIP_CURRENT, (_event, id: number) =>
    periodicMovementService.skipCurrentMonth(validId(id, 'PeriodicMovement')),
  );

  handle(
    Channels.PERIODIC_CREATE_ADDITIONAL,
    (
      _event,
      arg: { id: number; date: Date; amountCents?: number; envelopeIdMap?: Map<number, number> },
    ) =>
      periodicMovementService.createAdditionalInstance(
        validId(arg?.id, 'PeriodicMovement'),
        arg.date,
        arg.amountCents,
        arg.envelopeIdMap,
      ),
  );
}

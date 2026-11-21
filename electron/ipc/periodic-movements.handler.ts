import { Channels } from './channels';
import { found, handle } from './ipc-utils';
import { AppErrorCode } from '@shared/error-codes';
import { periodicMovementService } from '../services/periodic-movement.service';
import { PeriodicMovementT } from '@shared/types';

type NewTemplate = Omit<
  PeriodicMovementT,
  'id' | 'active' | 'lastCreatedYear' | 'lastCreatedMonth' | 'startYear' | 'startMonth'
>;

export function registerPeriodicMovementHandlers(): void {
  handle(Channels.PERIODIC_CREATE, (_event, arg: { template: NewTemplate; tagIds: number[] }) =>
    periodicMovementService.create(arg.template, arg.tagIds),
  );

  handle(Channels.PERIODIC_GET_ALL, (_event) => periodicMovementService.getAll());

  handle(Channels.PERIODIC_GET_BY_ID, (_event, id: number) =>
    found(periodicMovementService.getById(id), AppErrorCode.PERIODIC_NOT_FOUND, id),
  );

  handle(Channels.PERIODIC_GET_TAGS, (_event, id: number) =>
    periodicMovementService.getTagsForPeriodicMovement(id),
  );

  handle(
    Channels.PERIODIC_UPDATE,
    (_event, arg: { template: PeriodicMovementT; tagIds: number[] }) =>
      periodicMovementService.update(arg.template, arg.tagIds),
  );

  handle(Channels.PERIODIC_DELETE, (_event, id: number) => periodicMovementService.delete(id));

  handle(Channels.PERIODIC_SET_ACTIVE, (_event, arg: { id: number; active: boolean }) =>
    periodicMovementService.setActive(arg.id, arg.active),
  );

  handle(Channels.PERIODIC_RUN_DUE, (_event) => periodicMovementService.generateDueForAll());

  handle(
    Channels.PERIODIC_INSTANTIATE_CURRENT,
    (
      _event,
      arg: { id: number; date?: Date; amountCents?: number; envelopeIdMap?: Map<number, number> },
    ) =>
      periodicMovementService.instantiateCurrentMonthEarly(
        arg.id,
        arg.date,
        arg.amountCents,
        arg.envelopeIdMap,
      ),
  );

  handle(Channels.PERIODIC_SKIP_CURRENT, (_event, id: number) =>
    periodicMovementService.skipCurrentMonth(id),
  );

  handle(
    Channels.PERIODIC_CREATE_ADDITIONAL,
    (
      _event,
      arg: { id: number; date: Date; amountCents?: number; envelopeIdMap?: Map<number, number> },
    ) =>
      periodicMovementService.createAdditionalInstance(
        arg.id,
        arg.date,
        arg.amountCents,
        arg.envelopeIdMap,
      ),
  );
}

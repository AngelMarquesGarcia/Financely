import { Channels } from './channels';
import { found, handle } from './ipc-utils';
import { AppErrorCode } from '@shared/error-codes';
import { compoundMovementService } from '../services/compound-movement.service';
import { CompoundMovementT, NewCompoundChild, NewCompoundFields } from '@shared/types';

export function registerCompoundMovementHandlers(): void {
  handle(
    Channels.COMPOUND_CREATE,
    (
      _event,
      arg: {
        fields: NewCompoundFields;
        existingChildIds: number[];
        newChildren: NewCompoundChild[];
      },
    ) => compoundMovementService.create(arg.fields, arg.existingChildIds, arg.newChildren),
  );

  handle(Channels.COMPOUND_GET_ALL, (_event) => compoundMovementService.getAll());

  handle(Channels.COMPOUND_GET_BY_ID, (_event, id: number) =>
    found(compoundMovementService.getById(id), AppErrorCode.COMPOUND_NOT_FOUND, id),
  );

  handle(Channels.COMPOUND_GET_CHILDREN, (_event, id: number) =>
    compoundMovementService.getChildren(id),
  );

  handle(Channels.COMPOUND_ADD_MEMBER, (_event, arg: { compoundId: number; movementId: number }) =>
    compoundMovementService.addMember(arg.compoundId, arg.movementId),
  );

  handle(
    Channels.COMPOUND_CREATE_MEMBER,
    (_event, arg: { compoundId: number; child: NewCompoundChild }) =>
      compoundMovementService.createMember(arg.compoundId, arg.child),
  );

  handle(
    Channels.COMPOUND_REMOVE_MEMBER,
    (_event, arg: { compoundId: number; movementId: number }) =>
      compoundMovementService.removeMember(arg.compoundId, arg.movementId),
  );

  handle(Channels.COMPOUND_UPDATE, (_event, compound: CompoundMovementT) =>
    compoundMovementService.update(compound),
  );

  handle(Channels.COMPOUND_DELETE, (_event, arg: { id: number; deleteChildren: boolean }) =>
    compoundMovementService.delete(arg.id, arg.deleteChildren),
  );
}

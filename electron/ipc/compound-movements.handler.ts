import { Channels } from './channels';
import { handle, validId } from './ipc-utils';
import { existing } from '../services/checks';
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
    existing(
      compoundMovementService.getById(validId(id, 'CompoundMovement')),
      'CompoundMovement',
      id,
    ),
  );

  handle(Channels.COMPOUND_GET_CHILDREN, (_event, id: number) =>
    compoundMovementService.getChildren(validId(id, 'CompoundMovement')),
  );

  handle(Channels.COMPOUND_ADD_MEMBER, (_event, arg: { compoundId: number; movementId: number }) =>
    compoundMovementService.addMember(
      validId(arg?.compoundId, 'CompoundMovement'),
      validId(arg?.movementId, 'Movement'),
    ),
  );

  handle(
    Channels.COMPOUND_CREATE_MEMBER,
    (_event, arg: { compoundId: number; child: NewCompoundChild }) =>
      compoundMovementService.createMember(validId(arg?.compoundId, 'CompoundMovement'), arg.child),
  );

  handle(
    Channels.COMPOUND_REMOVE_MEMBER,
    (_event, arg: { compoundId: number; movementId: number }) =>
      compoundMovementService.removeMember(
        validId(arg?.compoundId, 'CompoundMovement'),
        validId(arg?.movementId, 'Movement'),
      ),
  );

  handle(Channels.COMPOUND_UPDATE, (_event, compound: CompoundMovementT) => {
    validId(compound?.id, 'CompoundMovement');
    return compoundMovementService.update(compound);
  });

  handle(Channels.COMPOUND_DELETE, (_event, arg: { id: number; deleteChildren: boolean }) =>
    compoundMovementService.delete(validId(arg?.id, 'CompoundMovement'), arg.deleteChildren),
  );
}

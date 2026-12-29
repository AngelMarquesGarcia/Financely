import { Channels } from './channels';
import { handle, validId, validIds } from './ipc-utils';
import { existing } from '../services/checks';
import { compoundMovementService } from '../services/compound-movement.service';
import {
  CompoundMembersEdit,
  CompoundMovementT,
  NewCompoundChild,
  NewCompoundFields,
} from '@shared/types';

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

  handle(
    Channels.COMPOUND_ADD_MEMBERS,
    (_event, arg: { compoundId: number; movementIds: number[] }) =>
      compoundMovementService.addMembers(
        validId(arg?.compoundId, 'CompoundMovement'),
        validIds(arg?.movementIds, 'Movement'),
      ),
  );

  handle(
    Channels.COMPOUND_CREATE_MEMBERS,
    (_event, arg: { compoundId: number; children: NewCompoundChild[] }) =>
      compoundMovementService.createMembers(
        validId(arg?.compoundId, 'CompoundMovement'),
        arg.children,
      ),
  );

  handle(
    Channels.COMPOUND_REMOVE_MEMBERS,
    (_event, arg: { compoundId: number; movementIds: number[] }) =>
      compoundMovementService.removeMembers(
        validId(arg?.compoundId, 'CompoundMovement'),
        validIds(arg?.movementIds, 'Movement'),
      ),
  );

  handle(
    Channels.COMPOUND_SAVE_EDIT,
    (_event, arg: { compound: CompoundMovementT; members: CompoundMembersEdit }) => {
      validId(arg?.compound?.id, 'CompoundMovement');
      return compoundMovementService.saveEdit(arg.compound, {
        addIds: validIds(arg.members?.addIds, 'Movement'),
        newChildren: arg.members.newChildren,
        removeIds: validIds(arg.members.removeIds, 'Movement'),
      });
    },
  );

  handle(Channels.COMPOUND_UPDATE, (_event, compound: CompoundMovementT) => {
    validId(compound?.id, 'CompoundMovement');
    return compoundMovementService.update(compound);
  });

  handle(Channels.COMPOUND_DELETE, (_event, arg: { id: number; deleteChildren: boolean }) =>
    compoundMovementService.delete(validId(arg?.id, 'CompoundMovement'), arg.deleteChildren),
  );
}

import { Channels } from './channels';
import { found, handle } from './ipc-utils';
import { AppErrorCode } from '@shared/error-codes';
import { tagService } from '../services/tag.service';
import { TagT } from '@shared/types';
import { Tag } from '@shared/domain';

export function registerTagHandlers(): void {
  handle(Channels.TAG_CREATE, (_event, arg: { type: string; name: string; color: string }) =>
    tagService.create(arg.type, arg.name, arg.color),
  );

  handle(Channels.TAG_GET_ALL, () => tagService.getAll());

  handle(Channels.TAG_GET_BY_ID, (_event, id: number) =>
    found(tagService.getById(id), AppErrorCode.TAG_NOT_FOUND, id),
  );

  handle(Channels.TAG_UPDATE, (_event, tag: TagT) => tagService.update(Tag.from(tag)));

  handle(Channels.TAG_DELETE, (_event, id: number) => tagService.delete(id));

  handle(Channels.TAG_ADD_TO_MOVEMENT, (_event, arg: { tagId: number; movementId: number }) =>
    tagService.addToMovement(arg.tagId, arg.movementId),
  );

  handle(Channels.TAG_REMOVE_FROM_MOVEMENT, (_event, arg: { tagId: number; movementId: number }) =>
    tagService.removeFromMovement(arg.tagId, arg.movementId),
  );

  handle(Channels.TAG_GET_FOR_MOVEMENT, (_event, movementId: number) =>
    tagService.getForMovement(movementId),
  );

  handle(Channels.TAG_GET_FOR_MOVEMENTS, (_event, movementIds: number[]) =>
    tagService.getForMovements(movementIds),
  );
}

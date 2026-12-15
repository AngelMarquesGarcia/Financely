import { tagRepository } from '../repository/tag-repository.service';
import { TagT } from '@shared/types';
import { Tag } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { movementRepository } from '../repository/movement-repository.service';
import { checkText, existing } from './checks';

/** The rules of a tag's own fields (docs/functional/backend/rules.md, Tag). */
function checkFields(type: unknown, name: unknown, color: unknown, id: number | null): void {
  checkText(type, 'Tag', 'type');
  checkText(name, 'Tag', 'name');
  checkText(color, 'Tag', 'color');
  const same = tagRepository.getIdByTypeAndName(type as string, name as string);
  if (same !== undefined && same !== id) {
    throw new AppError(AppErrorCode.DUPLICATE, {
      details: [
        { entity: 'Tag', field: 'type', value: type as string },
        { entity: 'Tag', field: 'name', value: name as string },
      ],
    });
  }
}

/** A tag and a movement a request links or unlinks: both must exist. */
function checkLink(tagId: number, movementId: number): void {
  existing(tagRepository.getTagById(tagId), 'Tag', tagId);
  existing(movementRepository.getMovementById(movementId), 'Movement', movementId);
}

export class TagService {
  create(type: string, name: string, color: string): number | bigint {
    checkFields(type, name, color, null);
    return tagRepository.insertTag({ type, name, color });
  }

  getAll(): TagT[] {
    return tagRepository.getAllTags();
  }

  getById(id: number): TagT | undefined {
    return tagRepository.getTagById(id);
  }

  update(tag: Tag): boolean {
    existing(tagRepository.getTagById(tag.id), 'Tag', tag.id);
    checkFields(tag.type, tag.name, tag.color, tag.id);
    return tagRepository.updateTag(tag);
  }

  delete(id: number): boolean {
    existing(tagRepository.getTagById(id), 'Tag', id);
    return tagRepository.deleteTag(id);
  }

  addToMovement(tagId: number, movementId: number): void {
    checkLink(tagId, movementId);
    tagRepository.addTagToMovement(tagId, movementId);
  }

  removeFromMovement(tagId: number, movementId: number): void {
    checkLink(tagId, movementId);
    tagRepository.removeTagFromMovement(tagId, movementId);
  }

  getForMovement(movementId: number): TagT[] {
    return tagRepository.getTagsForMovement(movementId);
  }

  getForMovements(movementIds: number[]): Record<number, TagT[]> {
    return tagRepository.getTagsForMovements(movementIds);
  }
}

export const tagService = new TagService();

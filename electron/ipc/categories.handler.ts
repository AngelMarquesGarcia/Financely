import { Channels } from './channels';
import { found, handle, validId } from './ipc-utils';
import { AppErrorCode } from '@shared/error-codes';
import { categoryService } from '../services/category.service';
import { CategoryT } from '@shared/types';
import { Category } from '@shared/domain';

export function registerCategoryHandlers(): void {
  handle(
    Channels.CATEGORY_CREATE,
    (_event, arg: { name: string; color?: string; emoji?: string; envelopeId?: number | null }) =>
      categoryService.create(arg.name, arg.color, arg.emoji, arg.envelopeId),
  );

  handle(Channels.CATEGORY_GET_ALL, () => categoryService.getAll());

  handle(Channels.CATEGORY_GET_BY_ID, (_event, id: number) =>
    found(categoryService.getById(validId(id, 'Category')), AppErrorCode.CATEGORY_NOT_FOUND, id),
  );

  handle(Channels.CATEGORY_UPDATE, (_event, category: CategoryT) => {
    validId(category?.id, 'Category');
    return categoryService.update(Category.from(category));
  });

  handle(Channels.CATEGORY_DELETE, (_event, id: number) =>
    categoryService.delete(validId(id, 'Category')),
  );

  handle(Channels.CATEGORY_SET_DEFAULT, (_event, id: number) =>
    categoryService.setDefault(validId(id, 'Category')),
  );
}

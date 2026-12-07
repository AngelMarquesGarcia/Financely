import { DatabaseService } from '../repository/database.service';
import { categoryRepository } from '../repository/category-repository.service';
import { CategoryT } from '@shared/types';
import { Category } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import { envelopeRepository } from '../repository/envelope-repository.service';
import { checkText, duplicate, existing, referenceInvalid } from './checks';

/** The rules of a category's own fields (docs/functional/rules.md, Category). */
function checkFields(name: unknown, envelopeId: number | null, id: number | null): void {
  checkText(name, 'Category', 'name');
  const sameName = categoryRepository.getIdByName(name as string);
  if (sameName !== undefined && sameName !== id)
    throw duplicate('Category', 'name', name as string);
  // Deprecated (to be removed: rules.md), but while it's stored it must point at an envelope.
  if (envelopeId != null && envelopeRepository.getAccountId(envelopeId) === undefined) {
    throw referenceInvalid('Category', 'envelopeId', envelopeId, 'Envelope');
  }
}

export class CategoryService {
  private readonly db = DatabaseService.getInstance().db;

  create(
    name: string,
    color?: string,
    emoji?: string,
    envelopeId: number | null = null,
  ): number | bigint {
    checkFields(name, envelopeId, null);
    return categoryRepository.insertCategory({ name, color, emoji, envelopeId });
  }

  getAll(): CategoryT[] {
    return categoryRepository.getAllCategories();
  }

  getById(id: number): CategoryT | undefined {
    return categoryRepository.getCategoryById(id);
  }

  update(category: Category): boolean {
    existing(categoryRepository.getCategoryById(category.id), 'Category', category.id);
    checkFields(category.name, category.envelopeId, category.id);
    return categoryRepository.updateCategory(category);
  }

  delete(id: number): boolean {
    existing(categoryRepository.getCategoryById(id), 'Category', id);
    if (categoryRepository.isDefault(id)) {
      throw new AppError(AppErrorCode.DEFAULT_DELETE, {
        details: [{ entity: 'Category', field: 'id', value: id }],
      });
    }
    const defaultId = categoryRepository.getDefault();
    if (defaultId == null) {
      throw new AppError(AppErrorCode.DEFAULT_MISSING, { details: [{ entity: 'Category' }] });
    }

    const tx = this.db.transaction((fromId: number, toId: number) => {
      categoryRepository.reassignMovements(fromId, toId);
      return categoryRepository.deleteCategory(fromId);
    });
    return tx(id, defaultId);
  }

  setDefault(id: number): void {
    existing(categoryRepository.getCategoryById(id), 'Category', id);
    categoryRepository.setDefault(id);
  }
}

export const categoryService = new CategoryService();

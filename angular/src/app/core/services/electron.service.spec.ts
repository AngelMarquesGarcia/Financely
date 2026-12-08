import { afterEach, describe, it, expect, vi } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { Movement, Tag } from '@shared/domain';
import { AppError, AppErrorCode } from '@shared/error-codes';
import type { MovementT } from '@shared/types';
import { ElectronService, unwrap } from './electron.service';

describe('unwrap (IPC envelope)', () => {
  it('returns the data of a success', () => {
    expect(unwrap({ ok: true, data: [1, 2] })).toEqual([1, 2]);
  });

  it('throws an AppError with the code and severity the backend sent', () => {
    try {
      unwrap({ ok: false, code: AppErrorCode.BACKUP_FAILED, severity: 'warning' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect(e).toMatchObject({ code: AppErrorCode.BACKUP_FAILED, severity: 'warning' });
    }
  });

  it('keeps the details and reason the backend sent', () => {
    const details = [{ entity: 'Movement', field: 'accountId', value: 2 }];
    try {
      unwrap({
        ok: false,
        code: AppErrorCode.FIELD_FINAL,
        severity: 'error',
        details,
        reason: 'r',
      });
      expect.unreachable();
    } catch (e) {
      expect(e).toMatchObject({ code: AppErrorCode.FIELD_FINAL, details, reason: 'r' });
    }
  });
});

describe('ElectronService (domain classes)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const wire: MovementT = {
    id: 1,
    accountId: 1,
    name: 'Rent',
    concept: null,
    quantityCents: 50000,
    isPositive: false,
    date: new Date(2026, 11, 1),
    categoryId: 1,
    envelopeIdMap: new Map([[1, 50000]]),
    additionalNotes: null,
    templateId: null,
    isTentative: false,
    isAnomalous: false,
    parentId: null,
  };

  it('rebuilds the entities it returns as domain classes', async () => {
    vi.stubGlobal('movements', { getAll: () => Promise.resolve({ ok: true, data: [wire] }) });
    const [movement] = await firstValueFrom(new ElectronService().getMovements());
    expect(movement).toBeInstanceOf(Movement);
    expect(movement).toEqual(wire);
    expect(movement.isSplitMovement()).toBe(false);
  });

  it('rebuilds the values of a record keyed by id', async () => {
    const tag = { id: 3, type: 'place', name: 'home', color: '#000000' };
    vi.stubGlobal('tags', {
      getForMovements: () => Promise.resolve({ ok: true, data: { 1: [tag] } }),
    });
    const byMovement = await firstValueFrom(new ElectronService().getTagsForMovements([1]));
    expect(byMovement[1][0]).toBeInstanceOf(Tag);
    expect(byMovement[1][0]).toEqual(tag);
  });
});

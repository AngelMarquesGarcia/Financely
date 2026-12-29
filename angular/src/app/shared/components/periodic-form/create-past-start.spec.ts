import { AppError, AppErrorCode } from '@shared/error-codes';
import { of, throwError } from 'rxjs';
import type { NotificationService } from '../../../core/notifications/notification.service';
import { createAskingTentative } from './create-past-start';

const forbidden = new AppError(AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST);

function run(answer: boolean, failure: AppError | null) {
  const confirm = vi.fn(() => of(answer));
  const create = vi.fn((asTentative: boolean) =>
    failure && !asTentative ? throwError(() => failure) : of(7),
  );
  const seen: unknown[] = [];
  createAskingTentative({ confirm } as unknown as NotificationService, create).subscribe({
    next: (id) => seen.push(id),
    error: (e: unknown) => seen.push(e),
    complete: () => seen.push('done'),
  });
  return { asked: confirm.mock.calls.length, calls: create.mock.calls.flat(), seen };
}

describe('createAskingTentative', () => {
  it('creates them confirmed without asking, if it can', () => {
    expect(run(true, null)).toEqual({ asked: 0, calls: [false], seen: [7, 'done'] });
  });

  it('asks when a tentative movement forbids it, and creates them tentative', () => {
    expect(run(true, forbidden)).toEqual({ asked: 1, calls: [false, true], seen: [7, 'done'] });
  });

  it('creates nothing if the user says no', () => {
    expect(run(false, forbidden)).toEqual({ asked: 1, calls: [false], seen: ['done'] });
  });

  it('lets any other error through', () => {
    const other = new AppError(AppErrorCode.DUPLICATE);
    expect(run(true, other)).toEqual({ asked: 0, calls: [false], seen: [other] });
  });
});

import { AppError, AppErrorCode } from '@shared/error-codes';
import { type Observable, catchError, filter, switchMap, throwError } from 'rxjs';
import type { NotificationService } from '../../../core/notifications/notification.service';

/**
 * Creates a periodic movement, with its past movements confirmed. If an earlier tentative movement of
 * the account forbids it, asks whether to create the ones from its month on as tentative. Saying no
 * creates nothing, and it ends without a value.
 */
export function createAskingTentative<T>(
  notifications: NotificationService,
  create: (asTentative: boolean) => Observable<T>,
): Observable<T> {
  return create(false).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof AppError) || error.code !== AppErrorCode.MOVEMENT_TENTATIVE_NOT_LAST)
        return throwError(() => error);
      return notifications
        .confirm({
          title: 'Create some of its movements as tentative?',
          text: [
            'The account has an earlier movement that is still tentative, so later ones can’t be created already confirmed.',
            'The ones from that month on can be created as tentative, for you to confirm. If you cancel, nothing is created.',
          ].join('\n'),
          confirmText: 'Create as tentative',
        })
        .pipe(
          filter(Boolean),
          switchMap(() => create(true)),
        );
    }),
  );
}

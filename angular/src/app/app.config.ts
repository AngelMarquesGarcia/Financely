import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideBrowserGlobalErrorListeners,
  provideAppInitializer,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { catchError, of } from 'rxjs';

import { routes } from './app.routes';
import { AppErrorHandler } from './core/errors/app-error-handler';
import { ElectronService } from './core/services/electron.service';
import { provideModals } from './shared/components/modal/modal.config';

/** The backend doesn't generate due periodic instances on its own — the renderer triggers it once. */
function runDuePeriodicMovements() {
  const api = inject(ElectronService);
  if (!api.available) return;
  return api.runDuePeriodicMovements().pipe(
    catchError((e: unknown) => {
      console.error('runDue failed at startup', e);
      return of(0);
    }),
  );
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Errors no caller handled: logged, and shown when relevant (docs/functional/error-handling.md).
    { provide: ErrorHandler, useClass: AppErrorHandler },
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideSpartanHlm(),
    provideModals(),
    provideAppInitializer(runDuePeriodicMovements),
  ],
};

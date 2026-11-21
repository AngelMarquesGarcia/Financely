import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  ...(isDevMode()
    ? [
        // Dev-only pages that exercise services by hand, one per area.
        {
          path: 'test/overlays',
          loadComponent: () =>
            import('./features/test/overlays/overlays-test.component').then(
              (m) => m.OverlaysTestComponent,
            ),
        },
        {
          path: 'test/logging-and-errors',
          loadComponent: () =>
            import('./features/test/logging-and-errors/logging-and-errors-test.component').then(
              (m) => m.LoggingAndErrorsTestComponent,
            ),
        },
      ]
    : []),
];

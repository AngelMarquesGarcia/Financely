import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';
import { closeOverlaysGuard } from './core/guards/close-overlays.guard';

/** Every page, under a root route whose guard closes the open dialogs when another page opens. */
const pages: Routes = [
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
          path: 'test/dashboard-cards',
          loadComponent: () =>
            import('./features/test/dashboard-cards/dashboard-cards-test.component').then(
              (m) => m.DashboardCardsTestComponent,
            ),
        },
        {
          path: 'test/summaries',
          loadComponent: () =>
            import('./features/test/summaries/summaries-test.component').then(
              (m) => m.SummariesTestComponent,
            ),
        },
        {
          path: 'test/movement',
          loadComponent: () =>
            import('./features/test/movement/movement-test.component').then(
              (m) => m.MovementTestComponent,
            ),
        },
        {
          path: 'test/movement-form',
          loadComponent: () =>
            import('./features/test/movement-form/movement-form-test.component').then(
              (m) => m.MovementFormTestComponent,
            ),
        },
        {
          path: 'test/periodic-movement',
          loadComponent: () =>
            import('./features/test/periodic-movement/periodic-movement-test.component').then(
              (m) => m.PeriodicMovementTestComponent,
            ),
        },
        {
          path: 'test/group',
          loadComponent: () =>
            import('./features/test/group/group-test.component').then((m) => m.GroupTestComponent),
        },
        {
          path: 'test/charts',
          loadComponent: () =>
            import('./features/test/charts/charts-test.component').then(
              (m) => m.ChartsTestComponent,
            ),
        },
        {
          path: 'test/selectors',
          loadComponent: () =>
            import('./features/test/selectors/selectors-test.component').then(
              (m) => m.SelectorsTestComponent,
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

export const routes: Routes = [
  { path: '', canActivateChild: [closeOverlaysGuard], children: pages },
];

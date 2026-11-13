import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificationHostComponent } from './core/notifications/notification-host.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NotificationHostComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<router-outlet /><app-notification-host />',
})
export class AppComponent {
  title = 'Financely';
}

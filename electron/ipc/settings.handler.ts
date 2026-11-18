import { Channels } from './channels';
import { handle } from './ipc-utils';
import { settingsService } from '../services/settings.service';
import { AppSettings } from '@shared/types';

export function registerSettingsHandlers(): void {
  handle(Channels.SETTINGS_GET, () => settingsService.getAll());

  handle(Channels.SETTINGS_SET, (_event, partial: Partial<AppSettings>) =>
    settingsService.save(partial),
  );
}

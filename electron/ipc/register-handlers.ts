import { registerAccountHandlers } from './accounts.handler';
import { registerCategoryHandlers } from './categories.handler';
import { registerCompoundMovementHandlers } from './compound-movements.handler';
import { registerDatabaseHandlers } from './database.handler';
import { registerDevHandlers } from './dev.handler';
import { registerEnvelopeHandlers } from './envelopes.handler';
import { registerImportExportHandlers } from './import-export.handler';
import { registerMovementHandlers } from './movements.handler';
import { registerPeriodSummaryHandlers } from './period-summaries.handler';
import { registerPeriodicMovementHandlers } from './periodic-movements.handler';
import { registerSettingsHandlers } from './settings.handler';
import { registerTagHandlers } from './tags.handler';
import { registerTransferHandlers } from './transfers.handler';

/** Every IPC handler: for the app (main.ts) and the stand-in backend (stand-in/server.ts). */
export function registerHandlers({ dev }: { dev: boolean }): void {
  registerMovementHandlers();
  registerPeriodicMovementHandlers();
  registerTransferHandlers();
  registerCompoundMovementHandlers();
  registerCategoryHandlers();
  registerAccountHandlers();
  registerEnvelopeHandlers();
  registerTagHandlers();
  registerSettingsHandlers();
  registerPeriodSummaryHandlers();
  registerImportExportHandlers();
  registerDatabaseHandlers();
  if (dev) registerDevHandlers();
}

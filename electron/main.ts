// First: the repositories open the database when they're imported, so the sandbox's data folder
// must be set before any of them is.
import './config/sandbox';
import { DatabaseService } from './repository/database.service';
import { registerMovementHandlers } from './ipc/movements.handler';
import { registerPeriodicMovementHandlers } from './ipc/periodic-movements.handler';
import { registerTransferHandlers } from './ipc/transfers.handler';
import { registerCompoundMovementHandlers } from './ipc/compound-movements.handler';
import { registerCategoryHandlers } from './ipc/categories.handler';
import { registerAccountHandlers } from './ipc/accounts.handler';
import { registerEnvelopeHandlers } from './ipc/envelopes.handler';
import { registerTagHandlers } from './ipc/tags.handler';
import { registerSettingsHandlers } from './ipc/settings.handler';
import { registerPeriodSummaryHandlers } from './ipc/period-summaries.handler';
import { registerImportExportHandlers } from './ipc/import-export.handler';
import { registerDatabaseHandlers } from './ipc/database.handler';
import { registerDevHandlers } from './ipc/dev.handler';
import { periodSummaryService } from './services/period-summary.service';
import { PATHS } from './config/paths';
import { getStartURL } from './config/environment';
import { initLogging, Logger, logsAt, PROJECT_ROOT, readLogConfig } from './logging';

import { app, BrowserWindow, dialog } from 'electron';

initLogging(
  readLogConfig(process.argv, app.isPackaged, {
    userData: app.getPath('userData'),
    projectRoot: PROJECT_ROOT,
  }),
);
const log = new Logger('app');
// Every SQL statement at debug (its text: values are bound with ?, so they aren't in it). Only when
// some output writes debug, so a packaged app doesn't build entries nobody sees.
if (logsAt('debug')) {
  const sqlLog = new Logger('sql');
  // One line per statement: the schema's CREATE TABLEs span many.
  DatabaseService.onStatement = (sql) => sqlLog.debug(sql.replace(/\s+/g, ' ').trim());
}

app.commandLine.appendSwitch('remote-debugging-port', '9223');

const createWindow = () => {
  DatabaseService.getInstance().migrate();
  // The seed inserts movements with raw SQL, bypassing the periodTouched hook, so build their period
  // summaries here (top layer — keeps the repository/database layer free of a service dependency).
  periodSummaryService.backfillPeriodSummaries();

  const win = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: PATHS.preload,
    },
  });

  win.loadURL(getStartURL());
};

/**
 * A startup failure (e.g. the database migration) happens before any window can show a toast, so it's
 * logged and shown in a native error box, and the app quits.
 */
function failStartup(error: unknown): void {
  log.error('Startup failed', error);
  const detail = error instanceof Error ? error.message : String(error);
  dialog.showErrorBox('Financely could not start', detail);
  app.quit();
}

function start(): void {
  log.info(`Financely ${app.getVersion()} starting`);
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
  if (!app.isPackaged) registerDevHandlers();
  createWindow();
}

app.whenReady().then(start).catch(failStartup);

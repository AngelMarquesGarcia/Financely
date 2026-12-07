import { dialog, BrowserWindow } from 'electron';
import { Channels } from './channels';
import { handle } from './ipc-utils';
import { DatabaseService } from '../repository/database.service';
import { periodSummaryService } from '../services/period-summary.service';
import { AppError, AppErrorCode } from '@shared/error-codes';

const DB_FILTERS = [{ name: 'SQLite Database', extensions: ['db'] }];

/**
 * Full-database backup / restore, plus the dev-only "wipe" and "seed demo" actions. Restore replaces
 * ALL data (validated first, all-or-nothing). `dropAllTables` / `seedExampleData` are TESTING/DEV ONLY
 * and must never be surfaced as normal user actions.
 */
export function registerDatabaseHandlers(): void {
  // Async (the backup API), so it can't run in a transaction; it only reads.
  handle(
    Channels.DB_BACKUP,
    async (event) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.SaveDialogSyncOptions = {
        title: 'Back up database',
        defaultPath: 'financely-backup.db',
        filters: DB_FILTERS,
      };
      const savePath = win
        ? dialog.showSaveDialogSync(win, options)
        : dialog.showSaveDialogSync(options);
      if (!savePath) return null;
      try {
        await DatabaseService.getInstance().backup(savePath);
      } catch (e) {
        // Logged by the ipc wrapper, with `e` as its cause.
        throw new AppError(AppErrorCode.BACKUP_FAILED, { cause: e });
      }
      return savePath;
    },
    { transaction: false },
  );

  // ATTACH can't run inside a transaction; restore opens its own around the copy.
  handle(
    Channels.DB_RESTORE,
    (event) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.OpenDialogSyncOptions = {
        title: 'Restore database from backup',
        filters: DB_FILTERS,
        properties: ['openFile'],
      };
      const result = win
        ? dialog.showOpenDialogSync(win, options)
        : dialog.showOpenDialogSync(options);
      const filePath = result?.[0];
      if (!filePath) return false;
      // Throws RESTORE_INVALID_FILE (an AppError) when the file isn't one of our databases.
      DatabaseService.getInstance().restore(filePath);
      return true;
    },
    { transaction: false },
  );

  handle(Channels.DB_DROP_ALL, () => {
    // Wipe, then recreate an empty schema with the minimal defaults so the app stays functional.
    const db = DatabaseService.getInstance();
    db.dropAllTables();
    db.migrate();
  });

  handle(Channels.DB_SEED_EXAMPLE, () => {
    DatabaseService.getInstance().createExampleData();
    // Demo movements are inserted via raw SQL (no period hooks), so build their summaries here.
    periodSummaryService.backfillPeriodSummaries();
  });
}

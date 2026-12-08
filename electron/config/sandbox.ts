import { app } from 'electron';
import * as path from 'path';

/**
 * `--sandbox-db` (npm run start:sandbox): a separate data folder, `sandbox/` in the project
 * (gitignored), so trying things never touches the real database. Delete it (npm run sandbox:reset)
 * for a fresh one. Never in the packaged app.
 *
 * Imported first by main.ts: the repositories open the database as soon as they're imported, so
 * userData must point here before that.
 */
if (!app.isPackaged && process.argv.includes('--sandbox-db')) {
  // The project root: this file is bundled into dist/main/.
  app.setPath('userData', path.resolve(__dirname, '..', '..', 'sandbox'));
}

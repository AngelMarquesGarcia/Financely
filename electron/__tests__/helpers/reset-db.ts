import { DatabaseService } from '../../repository/database.service';

/**
 * Resets an integration-test database to a clean, demo-seeded state. Replaces the old habit of calling
 * `migrate()` (which used to drop + recreate + seed) now that `migrate()` is non-destructive: this
 * composes the two explicit lifecycle methods to reproduce the same fixture between tests.
 */
export function resetTestDb(): void {
  const db = DatabaseService.getInstance();
  db.dropAllTables();
  db.createExampleData();
  // The seed starts in April 2026; the tests date their data from 2000 on (DATE_BEFORE_START).
  // Moving creation dates earlier is always allowed, accounts first.
  db.db.prepare(`UPDATE accounts SET creation_date = '2000-01-01'`).run();
  db.db.prepare(`UPDATE envelopes SET creation_date = '2000-01-01'`).run();
}

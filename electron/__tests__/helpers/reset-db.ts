import { DatabaseService } from '../../repository/database.service';
import { insertFixture } from './fixture';

/**
 * Resets an integration-test database to a clean state holding only the tests' rows (fixture.ts).
 */
export function resetTestDb(): void {
  const db = DatabaseService.getInstance();
  // No waiting for the disk on each write: it only matters if the computer loses power.
  db.db.pragma('synchronous = OFF');
  db.dropAllTables();
  db.migrate();
  insertFixture();
  // The fixture starts in April 2026; the tests date their data from 2000 on (DATE_BEFORE_START).
  // Moving creation dates earlier is always allowed, accounts first.
  db.db.prepare(`UPDATE accounts SET creation_date = '2000-01-01'`).run();
  db.db.prepare(`UPDATE envelopes SET creation_date = '2000-01-01'`).run();
}

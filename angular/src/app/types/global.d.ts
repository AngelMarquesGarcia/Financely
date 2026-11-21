import type {
  Movements,
  PeriodicMovements,
  Transfers,
  CompoundMovements,
  Categories,
  Accounts,
  Envelopes,
  Tags,
  Settings,
  PeriodSummaries,
  ImportExport,
  Database,
  Dev,
} from '@shared/interfaces';
import type { LogLevel } from '@shared/logging';

declare global {
  interface Window {
    movements: Movements;
    periodicMovements: PeriodicMovements;
    transfers: Transfers;
    compoundMovements: CompoundMovements;
    categories: Categories;
    accounts: Accounts;
    envelopes: Envelopes;
    tags: Tags;
    settings: Settings;
    periodSummaries: PeriodSummaries;
    importExport: ImportExport;
    database: Database;
    /** Dev only: absent from a packaged app's backend (see Dev in @shared/interfaces). */
    dev: Dev;
    /** electron-log's bridge, exposed by the preload; absent outside Electron. See core/logging/logger.ts. */
    __electronLog?: {
      sendToMain(message: {
        data: unknown[];
        level: LogLevel;
        scope?: string;
        variables?: { processType: string; detailed?: boolean };
      }): void;
    };
  }
}

export {};

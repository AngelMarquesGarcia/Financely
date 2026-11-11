import {
  MovementT,
  CategoryT,
  MovementFilter,
  AppSettings,
  AccountT,
  AccountStats,
  EnvelopeT,
  TagT,
  TransferT,
  PeriodSummaryT,
  PeriodicMovementT,
  FilterSummaryT,
  CompoundMovementT,
  NewCompoundFields,
  NewCompoundChild,
  MovementDraftT,
  ImportResultT,
} from './types';

export interface Movements {
  create(
    name: string,
    concept: string | null,
    quantityCents: number,
    isPositive: boolean,
    date: Date,
    categoryId: number,
    envelopeIdMap: Map<number, number>,
    additionalNotes: string | null,
    isAnomalous: boolean,
  ): Promise<number | bigint>;
  getAll(filter?: MovementFilter): Promise<MovementT[]>;
  getById(id: number): Promise<MovementT | undefined>;
  update(movement: MovementT): Promise<boolean>;
  delete(id: number): Promise<boolean>;
  /** Bulk delete. Returns the number of rows removed. Atomic (single transaction). */
  deleteMany(ids: number[]): Promise<number>;
  /** Clears the tentative flag on a generated instance (review approved). */
  confirm(id: number): Promise<boolean>;
  /** Returns distinct movement names matching the prefix, alphabetical, capped at `limit`. */
  suggestNames(prefix: string, limit?: number): Promise<string[]>;
  /** On-the-fly BasicSummary of movements matching `filter`, over the month-granular interval derived
   *  from `filter.date` (defaults to the current month). Never stored. */
  getFilterSummary(filter: MovementFilter): Promise<FilterSummaryT>;
}

export interface PeriodicMovements {
  create(
    template: Omit<
      PeriodicMovementT,
      'id' | 'active' | 'lastCreatedYear' | 'lastCreatedMonth' | 'startYear' | 'startMonth'
    >,
    tagIds: number[],
  ): Promise<number | bigint>;
  getAll(): Promise<PeriodicMovementT[]>;
  getById(id: number): Promise<PeriodicMovementT | undefined>;
  getTagsForPeriodicMovement(id: number): Promise<TagT[]>;
  update(template: PeriodicMovementT, tagIds: number[]): Promise<boolean>;
  /** Hard-deletes a template; rejects if it has generated instances (deactivate instead). */
  delete(id: number): Promise<boolean>;
  setActive(id: number, active: boolean): Promise<boolean>;
  /** Generates all due instances across active templates (frontend-triggered). Returns count created. */
  runDue(): Promise<number>;
  /** Creates this month's instance early, born confirmed. Rejects future dates. `envelopeIdMap`
   *  overrides the template split (required when a custom amount changes a multi-envelope split). */
  instantiateCurrentMonthEarly(
    id: number,
    date?: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ): Promise<number | bigint>;
  /** Marks this month's instance as not happening: advances the cursor, creates nothing. */
  skipCurrentMonth(id: number): Promise<void>;
  /** Creates an extra confirmed instance (does not advance the cursor). Rejects future dates. */
  createAdditionalInstance(
    id: number,
    date: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ): Promise<number | bigint>;
}

export interface CompoundMovements {
  /** Creates a compound from ≥2 children (existing ids and/or new movements). Returns the new id. */
  create(
    fields: NewCompoundFields,
    existingChildIds: number[],
    newChildren: NewCompoundChild[],
  ): Promise<number | bigint>;
  getAll(): Promise<CompoundMovementT[]>;
  getById(id: number): Promise<CompoundMovementT | undefined>;
  getChildren(id: number): Promise<MovementT[]>;
  addMember(compoundId: number, movementId: number): Promise<void>;
  createMember(compoundId: number, child: NewCompoundChild): Promise<number | bigint>;
  removeMember(compoundId: number, movementId: number): Promise<void>;
  update(compound: CompoundMovementT): Promise<boolean>;
  /** Deletes the compound; `deleteChildren` also removes its member movements. */
  delete(id: number, deleteChildren: boolean): Promise<boolean>;
}

export interface Categories {
  create(
    name: string,
    color?: string,
    emoji?: string,
    envelopeId?: number | null,
  ): Promise<number | bigint>;
  getAll(): Promise<CategoryT[]>;
  getById(id: number): Promise<CategoryT | undefined>;
  update(category: CategoryT): Promise<boolean>;
  delete(id: number): Promise<boolean>;
  setDefault(id: number): Promise<void>;
}

export interface Accounts {
  create(name: string, description?: string, startingBalance?: number): Promise<number | bigint>;
  getAll(): Promise<AccountT[]>;
  getById(id: number): Promise<AccountT | undefined>;
  update(account: AccountT): Promise<boolean>;
  delete(id: number): Promise<boolean>;
  setDefault(id: number): Promise<void>;
  /** Aggregate stats across all accounts. Computed via SQL aggregates (no N+1). */
  getStats(): Promise<AccountStats>;
}

export interface Envelopes {
  create(
    name: string,
    accountId: number,
    startingBalance?: number,
    budgetCents?: number | null,
    maxSavingsCents?: number | null,
    overflowsTo?: number | null,
  ): Promise<number | bigint>;
  getAll(): Promise<EnvelopeT[]>;
  getById(id: number): Promise<EnvelopeT | undefined>;
  update(envelope: EnvelopeT): Promise<boolean>;
  delete(id: number): Promise<boolean>;
  setDefault(id: number): Promise<void>;
}

export interface Transfers {
  create(
    fromEnvelopeId: number,
    toEnvelopeId: number,
    quantityCents: number,
    date: Date,
    notes?: string | null,
  ): Promise<number | bigint>;
  getAll(): Promise<TransferT[]>;
  getForEnvelope(envelopeId: number): Promise<TransferT[]>;
  delete(id: number): Promise<boolean>;
}

export interface Tags {
  create(type: string, name: string, color: string): Promise<number | bigint>;
  getAll(): Promise<TagT[]>;
  getById(id: number): Promise<TagT | undefined>;
  update(tag: TagT): Promise<boolean>;
  delete(id: number): Promise<boolean>;
  addToMovement(tagId: number, movementId: number): Promise<void>;
  removeFromMovement(tagId: number, movementId: number): Promise<void>;
  getForMovement(movementId: number): Promise<TagT[]>;
  /** Bulk read. Returns a map of movement id → tags; ids with no tags are absent from the map. */
  getForMovements(movementIds: number[]): Promise<Record<number, TagT[]>>;
}

export interface Settings {
  getAll(): Promise<AppSettings>;
  save(partial: Partial<AppSettings>): Promise<void>;
}

export interface ImportExport {
  /** Opens a file picker, reads the chosen CSV, and returns a preview. Saves NOTHING. `null` = the
   *  user cancelled the picker. */
  previewImport(targetAccountId: number): Promise<ImportResultT | null>;
  /** Persists preview drafts as movements in one transaction. Returns the number created. */
  commitImport(drafts: MovementDraftT[], targetAccountId: number): Promise<number>;
  /** Serializes movements matching `filter` (omit = all) to CSV and prompts for a save location.
   *  Returns the written path, or `null` if the user cancelled. Rejects if the selection is tentative. */
  exportMovements(filter?: MovementFilter): Promise<string | null>;
}

export interface Database {
  /** Prompts for a destination and writes a full DB backup. Returns the path, or `null` if cancelled. */
  backup(): Promise<string | null>;
  /** Prompts for a backup file and restores it, replacing ALL current data. `true` = restored,
   *  `false` = cancelled; rejects (`RESTORE_INVALID_FILE`) on an invalid file. */
  restore(): Promise<boolean>;
  /** TESTING/DEV ONLY. Wipes all data, leaving an empty schema with the minimal defaults. */
  dropAllTables(): Promise<void>;
  /** TESTING/DEV ONLY. Seeds the sample/demo dataset. */
  seedExampleData(): Promise<void>;
}

export interface PeriodSummaries {
  create(summary: PeriodSummaryT): Promise<number | bigint>;
  upsert(summary: PeriodSummaryT): Promise<number | bigint>;
  getAll(): Promise<PeriodSummaryT[]>;
  /** The envelope's most recent summary (cleaned), or undefined when it has none yet. */
  getLatest(envelopeId: number): Promise<PeriodSummaryT | undefined>;
  getByPeriod(
    accountId: number,
    envelopeId: number | null,
    year: number,
    month: number,
  ): Promise<PeriodSummaryT | undefined>;
  update(summary: PeriodSummaryT): Promise<boolean>;
  delete(
    accountId: number,
    envelopeId: number | null,
    year: number,
    month: number,
  ): Promise<boolean>;
}

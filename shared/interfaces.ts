import type { IpcResult } from './ipc-result';
import {
  MovementT,
  CategoryT,
  MovementFilter,
  AppSettings,
  AccountT,
  AccountStats,
  EnvelopeT,
  NewEnvelopeT,
  TagT,
  TransferT,
  PeriodSummaryT,
  PeriodicMovementT,
  PeriodicStartT,
  FilterSummaryT,
  CompoundMovementT,
  NewCompoundFields,
  NewCompoundChild,
  CompoundMembersEdit,
  MovementDraftT,
  ImportResultT,
} from './types';

/*
 * The window.* API the preload exposes (typed in angular/src/app/types/global.d.ts). Every method
 * resolves to an IpcResult envelope, never to the bare value and never by rejecting: the backend's
 * handle() wraps each handler (electron/ipc/ipc-utils.ts), and ElectronService unwraps it.
 */

export interface Movements {
  create(
    accountId: number,
    name: string,
    concept: string | null,
    quantityCents: number,
    isPositive: boolean,
    date: Date,
    categoryId: number,
    envelopeIdMap: Map<number, number>,
    additionalNotes: string | null,
    isAnomalous: boolean,
    tagIds?: number[],
  ): Promise<IpcResult<number | bigint>>;
  getAll(filter?: MovementFilter): Promise<IpcResult<MovementT[]>>;
  getById(id: number): Promise<IpcResult<MovementT>>;
  /** Saves an edit; with `isTentative: false` on a tentative one, it confirms it too. `tagIds` replaces
   *  its tags; left out, they stay. */
  update(movement: MovementT, tagIds?: number[]): Promise<IpcResult<boolean>>;
  delete(id: number): Promise<IpcResult<boolean>>;
  /** Bulk delete. Returns the number of rows removed. Atomic (single transaction). */
  deleteMany(ids: number[]): Promise<IpcResult<number>>;
  /** Clears the tentative flag on a generated instance (review approved). */
  confirm(id: number): Promise<IpcResult<boolean>>;
  /** The names of the account's movements that contain the text (no case or accents), the most used
   *  first, capped at `limit`. */
  suggestNames(text: string, accountId: number, limit?: number): Promise<IpcResult<string[]>>;
  /** On-the-fly BasicSummary of movements matching `filter`, over the month-granular interval derived
   *  from `filter.date` (defaults to the current month). Never stored. */
  getFilterSummary(filter: MovementFilter): Promise<IpcResult<FilterSummaryT>>;
}

export interface PeriodicMovements {
  /** Without `start`, it starts this month. */
  create(
    template: Omit<PeriodicMovementT, 'id' | 'active' | 'lastCreatedMonth' | 'startMonth'>,
    tagIds: number[],
    start?: PeriodicStartT,
  ): Promise<IpcResult<number | bigint>>;
  getAll(): Promise<IpcResult<PeriodicMovementT[]>>;
  getById(id: number): Promise<IpcResult<PeriodicMovementT>>;
  getTagsForPeriodicMovement(id: number): Promise<IpcResult<TagT[]>>;
  update(template: PeriodicMovementT, tagIds: number[]): Promise<IpcResult<boolean>>;
  /** Hard-deletes a template; rejects if it has generated instances (deactivate instead). */
  delete(id: number): Promise<IpcResult<boolean>>;
  setActive(id: number, active: boolean): Promise<IpcResult<boolean>>;
  /** Generates all due instances across active templates (frontend-triggered). Returns count created. */
  runDue(): Promise<IpcResult<number>>;
  /** Creates this month's instance early, born confirmed. Rejects future dates. `envelopeIdMap`
   *  overrides the template split (required when a custom amount changes a multi-envelope split). */
  instantiateCurrentMonthEarly(
    id: number,
    date?: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ): Promise<IpcResult<number | bigint>>;
  /** Marks this month's instance as not happening: advances the cursor, creates nothing. */
  skipCurrentMonth(id: number): Promise<IpcResult<void>>;
  /** Creates an extra confirmed instance (does not advance the cursor). Rejects future dates. */
  createAdditionalInstance(
    id: number,
    date: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ): Promise<IpcResult<number | bigint>>;
}

export interface CompoundMovements {
  /** Creates a compound from ≥2 children (existing ids and/or new movements). Returns the new id. */
  create(
    fields: NewCompoundFields,
    existingChildIds: number[],
    newChildren: NewCompoundChild[],
  ): Promise<IpcResult<number | bigint>>;
  getAll(): Promise<IpcResult<CompoundMovementT[]>>;
  getById(id: number): Promise<IpcResult<CompoundMovementT>>;
  getChildren(id: number): Promise<IpcResult<MovementT[]>>;
  addMember(compoundId: number, movementId: number): Promise<IpcResult<void>>;
  createMember(compoundId: number, child: NewCompoundChild): Promise<IpcResult<number | bigint>>;
  removeMember(compoundId: number, movementId: number): Promise<IpcResult<void>>;
  /** The same for several at once: all of them or none. */
  addMembers(compoundId: number, movementIds: number[]): Promise<IpcResult<void>>;
  createMembers(
    compoundId: number,
    children: NewCompoundChild[],
  ): Promise<IpcResult<(number | bigint)[]>>;
  removeMembers(compoundId: number, movementIds: number[]): Promise<IpcResult<void>>;
  /** Only the compound's own attributes. */
  update(compound: CompoundMovementT): Promise<IpcResult<boolean>>;
  /** `update` and the changes to its members, all or nothing. It never dissolves the compound. */
  saveEdit(compound: CompoundMovementT, members: CompoundMembersEdit): Promise<IpcResult<void>>;
  /** Deletes the compound; `deleteChildren` also removes its member movements. */
  delete(id: number, deleteChildren: boolean): Promise<IpcResult<boolean>>;
}

export interface Categories {
  create(name: string, color?: string, emoji?: string): Promise<IpcResult<number | bigint>>;
  getAll(): Promise<IpcResult<CategoryT[]>>;
  getById(id: number): Promise<IpcResult<CategoryT>>;
  update(category: CategoryT): Promise<IpcResult<boolean>>;
  delete(id: number): Promise<IpcResult<boolean>>;
  setDefault(id: number): Promise<IpcResult<void>>;
}

export interface Accounts {
  /**
   * Creates it with its envelopes (created the same day; the first is the default), whose starting
   * balances add up to `startingBalance`. No envelopes (omitted or empty): one default envelope,
   * `Unassigned`, holding the whole starting balance.
   */
  create(
    name: string,
    creationDate: Date,
    startingBalance: number,
    envelopes?: NewEnvelopeT[],
    description?: string,
  ): Promise<IpcResult<number>>;
  getAll(): Promise<IpcResult<AccountT[]>>;
  getById(id: number): Promise<IpcResult<AccountT>>;
  update(account: AccountT): Promise<IpcResult<boolean>>;
  delete(id: number): Promise<IpcResult<boolean>>;
  setDefault(id: number): Promise<IpcResult<void>>;
  /** Aggregate stats across all accounts. Computed via SQL aggregates (no N+1). */
  getStats(): Promise<IpcResult<AccountStats>>;
}

export interface Envelopes {
  create(
    name: string,
    accountId: number,
    creationDate: Date,
    startingBalance?: number,
    budgetCents?: number | null,
    maxSavingsCents?: number | null,
    overflowsTo?: number | null,
  ): Promise<IpcResult<number | bigint>>;
  getAll(): Promise<IpcResult<EnvelopeT[]>>;
  getById(id: number): Promise<IpcResult<EnvelopeT>>;
  update(envelope: EnvelopeT): Promise<IpcResult<boolean>>;
  /** Only one nothing links to (`ENVELOPE_IN_USE`): one in use is merged instead. */
  delete(id: number): Promise<IpcResult<boolean>>;
  setDefault(id: number): Promise<IpcResult<void>>;
  /**
   * Merges `fromId` (A) into `intoId` (B) of the same account and deletes A: B takes A's starting
   * balance, budget, cap, allocations, transfers and overflow targets (API_CONTRACT.md, `merge`).
   */
  merge(fromId: number, intoId: number): Promise<IpcResult<boolean>>;
}

export interface Transfers {
  create(
    fromEnvelopeId: number,
    toEnvelopeId: number,
    quantityCents: number,
    date: Date,
    notes?: string | null,
  ): Promise<IpcResult<number | bigint>>;
  getAll(): Promise<IpcResult<TransferT[]>>;
  getForEnvelope(envelopeId: number): Promise<IpcResult<TransferT[]>>;
  delete(id: number): Promise<IpcResult<boolean>>;
}

export interface Tags {
  create(type: string, name: string, color: string): Promise<IpcResult<number | bigint>>;
  getAll(): Promise<IpcResult<TagT[]>>;
  getById(id: number): Promise<IpcResult<TagT>>;
  update(tag: TagT): Promise<IpcResult<boolean>>;
  delete(id: number): Promise<IpcResult<boolean>>;
  addToMovement(tagId: number, movementId: number): Promise<IpcResult<void>>;
  removeFromMovement(tagId: number, movementId: number): Promise<IpcResult<void>>;
  getForMovement(movementId: number): Promise<IpcResult<TagT[]>>;
  /** Bulk read. Returns a map of movement id → tags; ids with no tags are absent from the map. */
  getForMovements(movementIds: number[]): Promise<IpcResult<Record<number, TagT[]>>>;
}

export interface Settings {
  getAll(): Promise<IpcResult<AppSettings>>;
  save(partial: Partial<AppSettings>): Promise<IpcResult<void>>;
}

export interface ImportExport {
  /** Opens a file picker, reads the chosen CSV, and returns a preview. Saves NOTHING. `null` = the
   *  user cancelled the picker. */
  previewImport(targetAccountId: number): Promise<IpcResult<ImportResultT | null>>;
  /** Persists preview drafts as movements in one transaction. Returns the number created. */
  commitImport(drafts: MovementDraftT[], targetAccountId: number): Promise<IpcResult<number>>;
  /** Serializes movements matching `filter` (omit = all) to CSV and prompts for a save location.
   *  Returns the written path, or `null` if the user cancelled. Rejects if the selection is tentative. */
  exportMovements(filter?: MovementFilter): Promise<IpcResult<string | null>>;
}

export interface Database {
  /** Prompts for a destination and writes a full DB backup. Returns the path, or `null` if cancelled. */
  backup(): Promise<IpcResult<string | null>>;
  /** Prompts for a backup file and restores it, replacing ALL current data. `true` = restored,
   *  `false` = cancelled; rejects (`RESTORE_INVALID_FILE`) on an invalid file. */
  restore(): Promise<IpcResult<boolean>>;
  /** TESTING/DEV ONLY. Wipes all data, leaving an empty schema with the minimal defaults. */
  dropAllTables(): Promise<IpcResult<void>>;
  /** TESTING/DEV ONLY. Seeds the sample/demo dataset. */
  seedExampleData(): Promise<IpcResult<void>>;
}

export interface PeriodSummaries {
  create(summary: PeriodSummaryT): Promise<IpcResult<number | bigint>>;
  upsert(summary: PeriodSummaryT): Promise<IpcResult<number | bigint>>;
  getAll(): Promise<IpcResult<PeriodSummaryT[]>>;
  /** The envelope's most recent summary (cleaned), or undefined when it has none yet. */
  getLatest(envelopeId: number): Promise<IpcResult<PeriodSummaryT | undefined>>;
  getByPeriod(
    accountId: number,
    envelopeId: number | null,
    year: number,
    month: number,
  ): Promise<IpcResult<PeriodSummaryT | null>>;
  update(summary: PeriodSummaryT): Promise<IpcResult<boolean>>;
  delete(
    accountId: number,
    envelopeId: number | null,
    year: number,
    month: number,
  ): Promise<IpcResult<boolean>>;
}

/** How `Dev.fail` fails. See electron/ipc/dev.handler.ts. */
export type DevFailure =
  | 'app-error'
  | 'app-error-as-error'
  | 'app-error-shape'
  | 'app-error-with-message'
  | 'app-error-with-cause'
  | 'constraint'
  | 'db-rule'
  | 'unexpected'
  | 'unexpected-async'
  | 'outside-request'
  | 'outside-request-rejection';

export interface Dev {
  /** DEV ONLY: registered only when the app isn't packaged. Fails on purpose, the way `kind` says, to
   *  try out error handling and logging by hand (the /test/errors page). */
  fail(kind: DevFailure): Promise<IpcResult<void>>;
}

import { contextBridge, ipcRenderer } from 'electron';
// Bridges renderer logs to the main process (electron-log; set up in logging.ts).
import 'electron-log/preload';
import { Channels } from './ipc/channels';
import {
  MovementT,
  CategoryT,
  MovementFilter,
  AppSettings,
  AccountT,
  EnvelopeT,
  NewEnvelopeT,
  TagT,
  PeriodSummaryT,
  PeriodicMovementT,
  PeriodicStartT,
  CompoundMovementT,
  NewCompoundFields,
  NewCompoundChild,
  CompoundMembersEdit,
  MovementDraftT,
} from '../shared/types';
import type { DevFailure } from '../shared/interfaces';

type NewPeriodicTemplate = Omit<
  PeriodicMovementT,
  'id' | 'active' | 'lastCreatedMonth' | 'startMonth'
>;

contextBridge.exposeInMainWorld('movements', {
  create: (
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
  ) =>
    ipcRenderer.invoke(Channels.MOVEMENT_CREATE, {
      accountId,
      name,
      concept,
      quantityCents,
      isPositive,
      date,
      categoryId,
      envelopeIdMap,
      additionalNotes,
      isAnomalous,
      tagIds,
    }),
  getAll: (filter?: MovementFilter) => ipcRenderer.invoke(Channels.MOVEMENT_GET_ALL, filter),
  getById: (id: number) => ipcRenderer.invoke(Channels.MOVEMENT_GET_BY_ID, id),
  update: (movement: MovementT, tagIds?: number[]) =>
    ipcRenderer.invoke(Channels.MOVEMENT_UPDATE, { movement, tagIds }),
  delete: (id: number) => ipcRenderer.invoke(Channels.MOVEMENT_DELETE, id),
  deleteMany: (ids: number[]) => ipcRenderer.invoke(Channels.MOVEMENT_DELETE_MANY, ids),
  confirm: (id: number) => ipcRenderer.invoke(Channels.MOVEMENT_CONFIRM, id),
  suggestNames: (text: string, accountId: number, limit?: number) =>
    ipcRenderer.invoke(Channels.MOVEMENT_SUGGEST_NAMES, { text, accountId, limit }),
  getFilterSummary: (filter: MovementFilter) =>
    ipcRenderer.invoke(Channels.MOVEMENT_GET_FILTER_SUMMARY, filter),
});

contextBridge.exposeInMainWorld('periodicMovements', {
  create: (template: NewPeriodicTemplate, tagIds: number[], start?: PeriodicStartT) =>
    ipcRenderer.invoke(Channels.PERIODIC_CREATE, { template, tagIds, start }),
  getAll: () => ipcRenderer.invoke(Channels.PERIODIC_GET_ALL),
  getById: (id: number) => ipcRenderer.invoke(Channels.PERIODIC_GET_BY_ID, id),
  getTagsForPeriodicMovement: (id: number) => ipcRenderer.invoke(Channels.PERIODIC_GET_TAGS, id),
  update: (template: PeriodicMovementT, tagIds: number[]) =>
    ipcRenderer.invoke(Channels.PERIODIC_UPDATE, { template, tagIds }),
  delete: (id: number) => ipcRenderer.invoke(Channels.PERIODIC_DELETE, id),
  setActive: (id: number, active: boolean) =>
    ipcRenderer.invoke(Channels.PERIODIC_SET_ACTIVE, { id, active }),
  runDue: () => ipcRenderer.invoke(Channels.PERIODIC_RUN_DUE),
  instantiateCurrentMonthEarly: (
    id: number,
    date?: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ) =>
    ipcRenderer.invoke(Channels.PERIODIC_INSTANTIATE_CURRENT, {
      id,
      date,
      amountCents,
      envelopeIdMap,
    }),
  createAdditionalInstance: (
    id: number,
    date: Date,
    amountCents?: number,
    envelopeIdMap?: Map<number, number>,
  ) =>
    ipcRenderer.invoke(Channels.PERIODIC_CREATE_ADDITIONAL, {
      id,
      date,
      amountCents,
      envelopeIdMap,
    }),
  skipCurrentMonth: (id: number) => ipcRenderer.invoke(Channels.PERIODIC_SKIP_CURRENT, id),
});

contextBridge.exposeInMainWorld('transfers', {
  create: (
    fromEnvelopeId: number,
    toEnvelopeId: number,
    quantityCents: number,
    date: Date,
    notes: string | null = null,
  ) =>
    ipcRenderer.invoke(Channels.TRANSFER_CREATE, {
      fromEnvelopeId,
      toEnvelopeId,
      quantityCents,
      date,
      notes,
    }),
  getAll: () => ipcRenderer.invoke(Channels.TRANSFER_GET_ALL),
  getForEnvelope: (envelopeId: number) =>
    ipcRenderer.invoke(Channels.TRANSFER_GET_FOR_ENVELOPE, envelopeId),
  delete: (id: number) => ipcRenderer.invoke(Channels.TRANSFER_DELETE, id),
});

contextBridge.exposeInMainWorld('compoundMovements', {
  create: (
    fields: NewCompoundFields,
    existingChildIds: number[],
    newChildren: NewCompoundChild[],
  ) => ipcRenderer.invoke(Channels.COMPOUND_CREATE, { fields, existingChildIds, newChildren }),
  getAll: () => ipcRenderer.invoke(Channels.COMPOUND_GET_ALL),
  getById: (id: number) => ipcRenderer.invoke(Channels.COMPOUND_GET_BY_ID, id),
  getChildren: (id: number) => ipcRenderer.invoke(Channels.COMPOUND_GET_CHILDREN, id),
  addMember: (compoundId: number, movementId: number) =>
    ipcRenderer.invoke(Channels.COMPOUND_ADD_MEMBER, { compoundId, movementId }),
  createMember: (compoundId: number, child: NewCompoundChild) =>
    ipcRenderer.invoke(Channels.COMPOUND_CREATE_MEMBER, { compoundId, child }),
  removeMember: (compoundId: number, movementId: number) =>
    ipcRenderer.invoke(Channels.COMPOUND_REMOVE_MEMBER, { compoundId, movementId }),
  addMembers: (compoundId: number, movementIds: number[]) =>
    ipcRenderer.invoke(Channels.COMPOUND_ADD_MEMBERS, { compoundId, movementIds }),
  createMembers: (compoundId: number, children: NewCompoundChild[]) =>
    ipcRenderer.invoke(Channels.COMPOUND_CREATE_MEMBERS, { compoundId, children }),
  removeMembers: (compoundId: number, movementIds: number[]) =>
    ipcRenderer.invoke(Channels.COMPOUND_REMOVE_MEMBERS, { compoundId, movementIds }),
  update: (compound: CompoundMovementT) => ipcRenderer.invoke(Channels.COMPOUND_UPDATE, compound),
  saveEdit: (compound: CompoundMovementT, members: CompoundMembersEdit) =>
    ipcRenderer.invoke(Channels.COMPOUND_SAVE_EDIT, { compound, members }),
  delete: (id: number, deleteChildren: boolean) =>
    ipcRenderer.invoke(Channels.COMPOUND_DELETE, { id, deleteChildren }),
});

contextBridge.exposeInMainWorld('categories', {
  create: (name: string, color?: string, emoji?: string) =>
    ipcRenderer.invoke(Channels.CATEGORY_CREATE, { name, color, emoji }),
  getAll: () => ipcRenderer.invoke(Channels.CATEGORY_GET_ALL),
  getById: (id: number) => ipcRenderer.invoke(Channels.CATEGORY_GET_BY_ID, id),
  update: (category: CategoryT) => ipcRenderer.invoke(Channels.CATEGORY_UPDATE, category),
  delete: (id: number) => ipcRenderer.invoke(Channels.CATEGORY_DELETE, id),
  setDefault: (id: number) => ipcRenderer.invoke(Channels.CATEGORY_SET_DEFAULT, id),
});

contextBridge.exposeInMainWorld('accounts', {
  create: (
    name: string,
    creationDate: Date,
    startingBalance: number,
    envelopes?: NewEnvelopeT[],
    description?: string,
  ) =>
    ipcRenderer.invoke(Channels.ACCOUNT_CREATE, {
      name,
      creationDate,
      startingBalance,
      envelopes,
      description,
    }),
  getAll: () => ipcRenderer.invoke(Channels.ACCOUNT_GET_ALL),
  getById: (id: number) => ipcRenderer.invoke(Channels.ACCOUNT_GET_BY_ID, id),
  update: (account: AccountT) => ipcRenderer.invoke(Channels.ACCOUNT_UPDATE, account),
  delete: (id: number) => ipcRenderer.invoke(Channels.ACCOUNT_DELETE, id),
  setDefault: (id: number) => ipcRenderer.invoke(Channels.ACCOUNT_SET_DEFAULT, id),
  getStats: () => ipcRenderer.invoke(Channels.ACCOUNT_GET_STATS),
});

contextBridge.exposeInMainWorld('envelopes', {
  create: (
    name: string,
    accountId: number,
    creationDate: Date,
    startingBalance?: number,
    budgetCents?: number | null,
    maxSavingsCents?: number | null,
    overflowsTo?: number | null,
  ) =>
    ipcRenderer.invoke(Channels.ENVELOPE_CREATE, {
      name,
      accountId,
      creationDate,
      startingBalance,
      budgetCents,
      maxSavingsCents,
      overflowsTo,
    }),
  getAll: () => ipcRenderer.invoke(Channels.ENVELOPE_GET_ALL),
  getById: (id: number) => ipcRenderer.invoke(Channels.ENVELOPE_GET_BY_ID, id),
  update: (envelope: EnvelopeT) => ipcRenderer.invoke(Channels.ENVELOPE_UPDATE, envelope),
  delete: (id: number) => ipcRenderer.invoke(Channels.ENVELOPE_DELETE, id),
  setDefault: (id: number) => ipcRenderer.invoke(Channels.ENVELOPE_SET_DEFAULT, id),
  merge: (fromId: number, intoId: number) =>
    ipcRenderer.invoke(Channels.ENVELOPE_MERGE, fromId, intoId),
});

contextBridge.exposeInMainWorld('tags', {
  create: (type: string, name: string, color: string) =>
    ipcRenderer.invoke(Channels.TAG_CREATE, { type, name, color }),
  getAll: () => ipcRenderer.invoke(Channels.TAG_GET_ALL),
  getById: (id: number) => ipcRenderer.invoke(Channels.TAG_GET_BY_ID, id),
  update: (tag: TagT) => ipcRenderer.invoke(Channels.TAG_UPDATE, tag),
  delete: (id: number) => ipcRenderer.invoke(Channels.TAG_DELETE, id),
  addToMovement: (tagId: number, movementId: number) =>
    ipcRenderer.invoke(Channels.TAG_ADD_TO_MOVEMENT, { tagId, movementId }),
  removeFromMovement: (tagId: number, movementId: number) =>
    ipcRenderer.invoke(Channels.TAG_REMOVE_FROM_MOVEMENT, { tagId, movementId }),
  getForMovement: (movementId: number) =>
    ipcRenderer.invoke(Channels.TAG_GET_FOR_MOVEMENT, movementId),
  getForMovements: (movementIds: number[]) =>
    ipcRenderer.invoke(Channels.TAG_GET_FOR_MOVEMENTS, movementIds),
});

contextBridge.exposeInMainWorld('periodSummaries', {
  create: (summary: PeriodSummaryT) => ipcRenderer.invoke(Channels.PERIOD_SUMMARY_CREATE, summary),
  upsert: (summary: PeriodSummaryT) => ipcRenderer.invoke(Channels.PERIOD_SUMMARY_UPSERT, summary),
  getAll: () => ipcRenderer.invoke(Channels.PERIOD_SUMMARY_GET_ALL),
  getLatest: (envelopeId: number) =>
    ipcRenderer.invoke(Channels.PERIOD_SUMMARY_GET_LATEST, envelopeId),
  getByPeriod: (accountId: number, envelopeId: number | null, year: number, month: number) =>
    ipcRenderer.invoke(Channels.PERIOD_SUMMARY_GET_BY_PERIOD, {
      accountId,
      envelopeId,
      year,
      month,
    }),
  update: (summary: PeriodSummaryT) => ipcRenderer.invoke(Channels.PERIOD_SUMMARY_UPDATE, summary),
  delete: (accountId: number, envelopeId: number | null, year: number, month: number) =>
    ipcRenderer.invoke(Channels.PERIOD_SUMMARY_DELETE, { accountId, envelopeId, year, month }),
});

contextBridge.exposeInMainWorld('settings', {
  getAll: (): Promise<AppSettings> => ipcRenderer.invoke(Channels.SETTINGS_GET),
  save: (partial: Partial<AppSettings>): Promise<void> =>
    ipcRenderer.invoke(Channels.SETTINGS_SET, partial),
});

contextBridge.exposeInMainWorld('importExport', {
  previewImport: (targetAccountId: number) =>
    ipcRenderer.invoke(Channels.IMPORT_EXPORT_PREVIEW, { targetAccountId }),
  commitImport: (drafts: MovementDraftT[], targetAccountId: number) =>
    ipcRenderer.invoke(Channels.IMPORT_EXPORT_COMMIT, { drafts, targetAccountId }),
  exportMovements: (filter?: MovementFilter) =>
    ipcRenderer.invoke(Channels.IMPORT_EXPORT_EXPORT, filter),
});

contextBridge.exposeInMainWorld('database', {
  backup: () => ipcRenderer.invoke(Channels.DB_BACKUP),
  restore: () => ipcRenderer.invoke(Channels.DB_RESTORE),
  dropAllTables: () => ipcRenderer.invoke(Channels.DB_DROP_ALL),
  seedExampleData: () => ipcRenderer.invoke(Channels.DB_SEED_EXAMPLE),
});

// DEV ONLY: the handler is registered only when the app isn't packaged (see dev.handler.ts).
contextBridge.exposeInMainWorld('dev', {
  fail: (kind: DevFailure) => ipcRenderer.invoke(Channels.DEV_FAIL, kind),
});

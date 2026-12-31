export type MovementT = {
  id: number;
  accountId: number;
  name: string;
  concept: string | null;
  /** Amount in integer cents (e.g. 2250 = €22.50). */
  quantityCents: number;
  isPositive: boolean;
  date: Date;
  categoryId: number;
  /** Per-envelope allocation `{ envelopeId → amountCents }`. Sums to `quantityCents`. A normal
   *  movement has a single entry; a split has several (`size > 1`). */
  envelopeIdMap: Map<number, number>;
  additionalNotes: string | null;
  /** Template this instance was generated from, or null for a manual movement. System-owned. */
  templateId: number | null;
  /** Auto-generated and awaiting user review. System-owned (set at creation / cleared by confirm). */
  isTentative: boolean;
  /** User-owned. Marks a one-off (a car, a trip) so it is excluded from the "without anomalies"
   *  statistics view. Always counted in balances/cash flow — the flag never moves real money, it only
   *  partitions the displayed statistics. */
  isAnomalous: boolean;
  /** The `CompoundMovementT` this movement belongs to (shared with its siblings), or null. A movement
   *  belongs to at most one compound. System-owned: changed only via the compound service. */
  parentId: number | null;
};

/** A calendar month: `month` is 0-indexed (0 = January), as `Date.getMonth()`. One field where a
 *  year and a month go together (an owner month, a start month, a cursor), so neither can be set
 *  without the other. Helpers: `shared/year-month.ts`. */
export type YearMonth = { year: number; month: number };

/**
 * Where a compound's statistics count. A `YearMonth`: all of it in that month. `'yearly'`: in the year as
 * a whole, and in no month. `null`: nothing is moved, each movement counts in its own month.
 */
export type OwnerMonth = YearMonth | 'yearly' | null;

/**
 * A lightweight grouping of real, separately-existing movements that share a `parentId`. Two shapes:
 * a plain **grouping** (a trip — the children stay canonical) and an **`isCancelable`** set (a dinner
 * repaid by several Bizums — the compound's net is canonical). Never moves money; the `ownerMonth`
 * only re-attributes the set's *statistics*, into one month or out of all of them (see PeriodSummary compound diffs). All
 * children share `accountId`; a cancelable compound additionally forces one envelope.
 */
export type CompoundMovementT = {
  id: number;
  /** Account every child shares (enforced on membership). */
  accountId: number;
  name: string;
  /** true → children cancel out; the net is treated as a single movement in the owner month. */
  isCancelable: boolean;
  ownerMonth: OwnerMonth;
  /** true ⇒ every child is forced anomalous (a child may not opt out while this is true). */
  isAnomalous: boolean;
  notes: string | null;
};

/** Caller-supplied fields for a new compound; `id`/`accountId` are derived from its children. */
export type NewCompoundFields = {
  name: string;
  isCancelable: boolean;
  isAnomalous: boolean;
  notes: string | null;
  /** `undefined` ⇒ the earliest child month. */
  ownerMonth?: OwnerMonth;
};

/** A movement to create on the spot as a compound child (single-envelope, non-tentative, no split). */
export type NewCompoundChild = {
  name: string;
  concept: string | null;
  quantityCents: number;
  isPositive: boolean;
  date: Date;
  categoryId: number;
  envelopeIdMap: Map<number, number>;
  additionalNotes: string | null;
  isAnomalous?: boolean;
  /** Its tags; none if left out. */
  tagIds?: number[];
};

/** What an edit changes of a compound's children: those that join, those created in it, those that leave. */
export type CompoundMembersEdit = {
  addIds: number[];
  newChildren: NewCompoundChild[];
  removeIds: number[];
};

/** A recurring-movement blueprint. Not a real movement — it has a day-of-month, no date, and no
 *  balance impact of its own. Generates real `MovementT` instances as time passes. */
export type PeriodicMovementT = {
  id: number;
  /** Target account for generated instances (may differ per template). */
  accountId: number;
  name: string;
  concept: string | null;
  /** Default amount in integer cents for generated instances. */
  quantityCents: number;
  isPositive: boolean;
  /** Expected day of month (1-31); clamped to the month's length at instantiation. */
  dayOfMonth: number;
  categoryId: number;
  /** Default per-envelope allocation `{ envelopeId → amountCents }`, summing to `quantityCents`.
   *  Copied verbatim onto generated instances. A single entry for a non-split template. */
  envelopeIdMap: Map<number, number>;
  additionalNotes: string | null;
  /** false → generation is paused but history is preserved. */
  active: boolean;
  /** The first month an instance is generated for (its first instance: this month, on `dayOfMonth`). */
  startMonth: YearMonth;
  /** Generation cursor: the last month an instance was created for. null = nothing generated yet. */
  lastCreatedMonth: YearMonth | null;
};

/** When a new periodic movement starts. In a past month, its movements up to today are created with it. */
export type PeriodicStartT = {
  /** This month or an earlier one. */
  month: YearMonth;
  /** Create as tentative the ones from the account's first tentative month on, which can't be confirmed. */
  asTentative?: boolean;
};

export type CategoryT = {
  id: number;
  name: string;
  color?: string;
  emoji?: string;
  isDefault: boolean;
  movementCount?: number;
};

export type AccountT = {
  id: number;
  name: string;
  description?: string;
  isDefault: boolean;
  startingBalance: number;
  /** The day it starts: nothing of it is dated before (DATE_BEFORE_START). Moving it earlier is
   *  always allowed. */
  creationDate: Date;
};

/**
 * One of the envelopes an account is created with (account create): a name and its starting
 * balance. The first one is the account's default. Their starting balances add up to the account's.
 */
export type NewEnvelopeT = {
  name: string;
  startingBalance: number;
};

/** Aggregate stats across all accounts. All amounts in integer cents. */
export type AccountStats = {
  totalIncomeCents: number;
  totalExpenseCents: number;
  /** Income/expense with anomalous movements excluded (for the "without anomalies" toggle). */
  totalIncomeWithoutAnomaliesCents: number;
  totalExpenseWithoutAnomaliesCents: number;
  /** Always all-inclusive — balance reflects real money, so anomalies are never excluded here. */
  balanceCents: number;
  envelopeCount: number;
};

export type EnvelopeT = {
  id: number;
  name: string;
  accountId: number;
  isDefault: boolean;
  startingBalance: number;
  budgetCents: number | null;
  maxSavingsCents: number | null;
  /** Envelope that over-cap savings are redirected to. null → resolve to the account default. */
  overflowsTo: number | null;
  /** The day it starts: never before its account's, and nothing of it is dated before it
   *  (DATE_BEFORE_START). */
  creationDate: Date;
};

/** An internal transfer between two envelopes of the same account. Moves no real-world cash, so
 *  it never affects income/expense/cashflow aggregates — only each envelope's running balance. */
export type TransferT = {
  id: number;
  fromEnvelopeId: number;
  toEnvelopeId: number;
  accountId: number; // both envelopes share this account
  /** Amount in integer cents; always > 0. */
  quantityCents: number;
  date: Date;
  /** true = created automatically by the over-cap savings redirect. */
  isAuto: boolean;
  notes: string | null;
};

export type TagT = {
  id: number;
  type: string;
  name: string;
  color: string;
};

export type AppSettings = {
  useDefaultDate: boolean;
  defaultDate: string;
  colorOrder: string[];
  categoryIcons: string[];
};

export type TextMatchCondition = 'contains' | 'startsWith' | 'endsWith' | 'exact';
export type TextMatchField = 'name' | 'concept' | 'notes' | 'all';

/** What each field leaves out doesn't filter. A list of ids matches movements with any of them; an
 *  empty one, none. */
export type MovementFilter = {
  accountId?: number;
  date?: {
    from?: string;
    to?: string;
  };
  amount?: {
    from?: number;
    to?: number;
  };
  /** Compared without case or accents. */
  text?: {
    query: string;
    condition: TextMatchCondition;
    field: TextMatchField;
  };
  tags?: {
    ids: number[];
    matchAll: boolean;
  };
  categoryIds?: number[];
  envelopeIds?: number[];
  /** Instances of these periodic movements. */
  templateIds?: number[];
  /** Members of these groups (compound movements). */
  parentIds?: number[];
  isPositive?: boolean;
  /** System-owned, backend-set-only. Labels which anomaly variant a computed summary reflects (true =
   *  all-inclusive, false = anomalies excluded) so the two variants are distinct cache keys. Callers of
   *  the movement/summary APIs must not set it — no query filters on it; it is stamped on results. */
  includeAnomalies?: boolean;
};

export type BasicSummary = {
  cashFlowCents: number; // income - expenses; positive = surplus
  totalIncomeCents: number;
  totalExpenseCents: number;
  avgExpenseCents: number;
  avgIncomeCents: number;
  avgMovementAmountCents: number; // average ignoring sign
  movementCount: number;
  incomeCount: number; // of them, the positive ones; the rest are expenses
  filters?: MovementFilter; // cache/deduplication key
};

/** One period's slice of an on-the-fly filter summary: the all-inclusive figures, their
 *  anomaly-stripped mirror (`null` when the slice holds no anomalous movement, as the two coincide),
 *  and a display flag for tentative movements. Each `BasicSummary.filters` echoes the exact slice
 *  (month-snapped date + the `includeAnomalies` label) so it stands alone as a cache key. */
export type FilterSummaryEntry = {
  summary: BasicSummary;
  summaryWithoutAnomalies: BasicSummary | null;
  tentative: boolean;
};

/** Result of summarizing movements matching an arbitrary `MovementFilter` over a month-granular
 *  interval — computed on the fly, never stored. `aggregate` is the whole interval; `children` is one
 *  entry per month, chronological. Unlike `PeriodSummaryT` it carries no balance/transfer/budget
 *  fields (a filter slice is not a money pool). */
export type FilterSummaryT = {
  filters: MovementFilter; // the request as received (whole-interval cache key)
  aggregate: FilterSummaryEntry;
  children: FilterSummaryEntry[];
};

export type DirtyState = 'CLEAN' | 'MODIFIED' | 'DIRTY';

export type PeriodSummaryT = {
  accountId: number;
  envelopeId: number | null; // null = account-level summary
  accountName: string;
  envelopeName: string | null;
  year: number;
  month: number; // 0-11
  // BasicSummary fields inlined
  cashFlowCents: number;
  totalIncomeCents: number;
  totalExpenseCents: number;
  avgExpenseCents: number;
  avgIncomeCents: number;
  avgMovementAmountCents: number;
  movementCount: number;
  incomeCount: number; // of them, the positive ones; the rest are expenses
  // Period-specific
  endingBalanceCents: number;
  /** Net of internal transfers in this period (incoming − outgoing); folded into endingBalance. */
  netTransfersCents: number;
  /** The period's internal transfers, with the figures a `BasicSummary` has for movements. All 0 at
   *  account level. */
  transfersInCents: number;
  transfersOutCents: number; // positive, like totalExpenseCents
  avgTransferInCents: number;
  avgTransferOutCents: number;
  avgTransferAmountCents: number; // average ignoring direction
  transferCount: number;
  transferInCount: number; // of them, the incoming ones
  budgetCents?: number;
  maxSavingsCents?: number;
  notes?: string;
  dirtyState: DirtyState;
  /** True when the period holds at least one tentative (unreviewed) movement. Display-only. */
  tentative: boolean;
  /** The same aggregates recomputed with anomalous movements excluded, or `null` when the period holds
   *  none (the without-view then equals the top-level fields). Top-level fields stay all-inclusive so the
   *  ending-balance chain is unaffected; this mirror only feeds the "without anomalies" display. */
  summaryWithoutAnomalies: BasicSummary | null;
  /** The aggregates with compound-movement re-attribution applied (a compound's stats collapse into
   *  its owner month per D4/D6): children in non-owner months drop out, the owner month gains the
   *  compound's figure (a cancelable set's net, a grouping's individuals). `null` when no compound
   *  affects this period. Stats-only — the ending-balance chain uses the all-inclusive fields (D1). */
  summaryCompoundAdjusted: BasicSummary | null;
  /** `summaryCompoundAdjusted` with anomalous movements additionally excluded — the compound-adjusted
   *  "without anomalies" view. `null` together with `summaryCompoundAdjusted`. */
  summaryCompoundAdjustedWithoutAnomalies: BasicSummary | null;
};

export type PeriodT = {
  accountId: number;
  envelopeId: number | null; // null = account-level summary
  year: number;
  month: number;
};

/** A single parsed-but-unpersisted CSV row, produced by the import preview and fully committable:
 *  references are already resolved to ids (unmatched category/envelope fell back to the default
 *  buckets), except tags with `id === null`, which are created at commit time. `templateName`/
 *  `groupName` are informational labels, matched by name at commit only if they still exist. */
export type MovementDraftT = {
  name: string;
  concept: string | null;
  quantityCents: number;
  isPositive: boolean;
  date: Date;
  categoryName: string;
  categoryId: number;
  /** Per-envelope allocation (single entry for a non-split row); amounts sum to `quantityCents`. */
  envelopes: { name: string; id: number; amountCents: number }[];
  tags: { type: string; name: string; id: number | null }[];
  additionalNotes: string | null;
  isAnomalous: boolean;
  templateName: string | null;
  groupName: string | null;
};

/** Non-blocking codes annotate a committable draft (fallback applied / tag will be created / label
 *  unresolved); blocking codes mark a row that was excluded from `drafts` and cannot be imported. */
export type ImportIssueCode =
  // informational — the row is still in `drafts`
  | 'CATEGORY_NOT_FOUND'
  | 'ENVELOPE_NOT_FOUND'
  | 'TAG_WILL_CREATE'
  | 'TEMPLATE_NOT_FOUND'
  | 'GROUP_NOT_FOUND'
  // blocking — the row was dropped from `drafts`
  | 'NAME_MISSING'
  | 'AMOUNT_INVALID'
  | 'DATE_INVALID'
  | 'SPLIT_SUM_MISMATCH';

/** One problem found while parsing a CSV, keyed by the 0-based data-row index (header excluded). */
export type ImportIssueT = {
  row: number;
  code: ImportIssueCode;
  detail?: string;
};

/** Result of previewing a CSV import: the committable `drafts` plus every `issue` found (informational
 *  and blocking). Blocking-issue rows are absent from `drafts`. Nothing is persisted by the preview. */
export type ImportResultT = {
  drafts: MovementDraftT[];
  issues: ImportIssueT[];
};

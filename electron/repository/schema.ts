/** `id` → its default envelope's `default_for`, checked at COMMIT: an account can't exist without a
 *  default envelope, so it's created together with one, in one transaction
 *  (docs/functional/backend/rules-enforcement.md, _Defaults_). Whether it's the default account is in
 *  `defaults`. */
export const AccountSchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT
     REFERENCES envelopes(default_for) DEFERRABLE INITIALLY DEFERRED,
  name TEXT NOT NULL UNIQUE
    CONSTRAINT "FIELD_REQUIRED:Account.name" CHECK (trim(name) <> ''),
  description TEXT,
  starting_balance INTEGER NOT NULL DEFAULT 0
    CONSTRAINT "FIELD_INVALID:Account.startingBalance" CHECK (typeof(starting_balance) = 'integer'),
  creation_date TEXT NOT NULL
    CONSTRAINT "FIELD_INVALID:Account.creationDate" CHECK (date(creation_date) IS creation_date)
`;

export const TagSchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CONSTRAINT "FIELD_REQUIRED:Tag.type" CHECK (trim(type) <> ''),
  name TEXT NOT NULL CONSTRAINT "FIELD_REQUIRED:Tag.name" CHECK (trim(name) <> ''),
  color TEXT NOT NULL CONSTRAINT "FIELD_REQUIRED:Tag.color" CHECK (trim(color) <> ''),
  UNIQUE(type, name)
`;

/** `default_for` is computed: its account's id while it's the default, else null. Unique, and the
 *  account's id points at it, so every account has exactly one default envelope. */
export const EnvelopeSchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CONSTRAINT "FIELD_REQUIRED:Envelope.name" CHECK (trim(name) <> ''),
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  is_default INTEGER NOT NULL DEFAULT 0
    CONSTRAINT "FIELD_INVALID:Envelope.isDefault" CHECK (is_default IN (0, 1)),
  default_for INTEGER GENERATED ALWAYS AS (CASE WHEN is_default = 1 THEN account_id END) STORED,
  starting_balance INTEGER NOT NULL DEFAULT 0
    CONSTRAINT "FIELD_INVALID:Envelope.startingBalance" CHECK (typeof(starting_balance) = 'integer'),
  budget_cents INTEGER CONSTRAINT "FIELD_INVALID:Envelope.budgetCents"
    CHECK (budget_cents IS NULL OR (typeof(budget_cents) = 'integer' AND budget_cents >= 0)),
  max_savings_cents INTEGER CONSTRAINT "FIELD_INVALID:Envelope.maxSavingsCents"
    CHECK (max_savings_cents IS NULL OR (typeof(max_savings_cents) = 'integer' AND max_savings_cents >= 0)),
  overflows_to INTEGER REFERENCES envelopes(id) ON DELETE SET NULL,
  creation_date TEXT NOT NULL
    CONSTRAINT "FIELD_INVALID:Envelope.creationDate" CHECK (date(creation_date) IS creation_date),
  CONSTRAINT "ENVELOPE_DEFAULT_CAN_OVERFLOW:Envelope"
    CHECK (is_default = 0 OR (max_savings_cents IS NULL AND overflows_to IS NULL)),
  UNIQUE (account_id, name)
`;

export const CategorySchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL
    CONSTRAINT "FIELD_REQUIRED:Category.name" CHECK (trim(name) <> ''),
  color TEXT,
  emoji TEXT
`;

/** The app-wide defaults, one row (`id` = 1): the default account and category. The foreign keys
 *  refuse an unknown id, and deleting what they point at. */
export const DefaultsSchema = `
  id INTEGER PRIMARY KEY CHECK (id = 1),
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  category_id INTEGER NOT NULL REFERENCES categories(id)
`;

export const MovementSchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL CONSTRAINT "FIELD_REQUIRED:Movement.name" CHECK (trim(name) <> ''),
  concept TEXT,
  quantity_cents INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:Movement.quantityCents" CHECK (typeof(quantity_cents) = 'integer' AND quantity_cents > 0),
  isPositive INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:Movement.isPositive" CHECK (isPositive IN (0, 1)),
  date TEXT NOT NULL CONSTRAINT "FIELD_INVALID:Movement.date" CHECK (date(date) IS date),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  additional_notes TEXT,
  template_id INTEGER REFERENCES periodic_movements(id),
  is_tentative INTEGER NOT NULL DEFAULT 0 CONSTRAINT "FIELD_INVALID:Movement.isTentative" CHECK (is_tentative IN (0, 1)),
  is_anomalous INTEGER NOT NULL DEFAULT 0 CONSTRAINT "FIELD_INVALID:Movement.isAnomalous" CHECK (is_anomalous IN (0, 1)),
  parent_id INTEGER REFERENCES compound_movements(id) ON DELETE SET NULL,
  CONSTRAINT "COMPOUND_CHILD_PERIODIC:Movement.parentId" CHECK (parent_id IS NULL OR template_id IS NULL),
  CONSTRAINT "COMPOUND_CHILD_TENTATIVE:Movement.parentId" CHECK (parent_id IS NULL OR is_tentative = 0)
`;

/** A lightweight compound grouping its member movements (which reference it via `parent_id`). All
 *  members share `account_id` (FINAL); a cancelable compound additionally shares one envelope
 *  (triggers, docs/functional/backend/rules-enforcement.md). `owner_year`, `owner_month` and
 *  `is_yearly` hold one field, `ownerMonth`: a month, 'yearly', or null (no month and not yearly). */
export const CompoundMovementSchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL CONSTRAINT "FIELD_REQUIRED:CompoundMovement.name" CHECK (trim(name) <> ''),
  is_cancelable INTEGER NOT NULL DEFAULT 0 CONSTRAINT "FIELD_INVALID:CompoundMovement.isCancelable" CHECK (is_cancelable IN (0, 1)),
  owner_year INTEGER CONSTRAINT "FIELD_INVALID:CompoundMovement.ownerMonth"
    CHECK (owner_year IS NULL OR (typeof(owner_year) = 'integer' AND owner_year >= 1970)),
  owner_month INTEGER CONSTRAINT "FIELD_INVALID:CompoundMovement.ownerMonth"
    CHECK (owner_month IS NULL OR (typeof(owner_month) = 'integer' AND owner_month BETWEEN 0 AND 11)),
  is_yearly INTEGER NOT NULL DEFAULT 0 CONSTRAINT "FIELD_INVALID:CompoundMovement.ownerMonth" CHECK (is_yearly IN (0, 1)),
  is_anomalous INTEGER NOT NULL DEFAULT 0 CONSTRAINT "FIELD_INVALID:CompoundMovement.isAnomalous" CHECK (is_anomalous IN (0, 1)),
  notes TEXT,
  CONSTRAINT "FIELD_INVALID:CompoundMovement.ownerMonth" CHECK ((owner_year IS NULL) = (owner_month IS NULL)),
  CONSTRAINT "FIELD_INVALID:CompoundMovement.ownerMonth" CHECK (is_yearly = 0 OR owner_year IS NULL)
`;

/** Per-envelope allocation for a movement. Every movement has ≥1 row; a split has several. The
 *  amounts sum to the movement's quantity_cents (a set rule: the service checks the input and the
 *  repository re-checks the rows it wrote; docs/functional/backend/rules-enforcement.md). */
export const MovementEnvelopeSchema = `
  movement_id INTEGER NOT NULL REFERENCES movements(id) ON DELETE CASCADE,
  envelope_id INTEGER NOT NULL REFERENCES envelopes(id),
  amount_cents INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:Movement.envelopeIdMap" CHECK (typeof(amount_cents) = 'integer' AND amount_cents > 0),
  PRIMARY KEY (movement_id, envelope_id)
`;

export const PeriodicMovementSchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL UNIQUE CONSTRAINT "FIELD_REQUIRED:PeriodicMovement.name" CHECK (trim(name) <> ''),
  concept TEXT,
  quantity_cents INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:PeriodicMovement.quantityCents" CHECK (typeof(quantity_cents) = 'integer' AND quantity_cents > 0),
  isPositive INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:PeriodicMovement.isPositive" CHECK (isPositive IN (0, 1)),
  day_of_month INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:PeriodicMovement.dayOfMonth" CHECK (typeof(day_of_month) = 'integer' AND day_of_month BETWEEN 1 AND 31),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  additional_notes TEXT,
  active INTEGER NOT NULL DEFAULT 1 CONSTRAINT "FIELD_INVALID:PeriodicMovement.active" CHECK (active IN (0, 1)),
  start_year INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:PeriodicMovement.startMonth" CHECK (typeof(start_year) = 'integer' AND start_year >= 1970),
  start_month INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:PeriodicMovement.startMonth" CHECK (typeof(start_month) = 'integer' AND start_month BETWEEN 0 AND 11),
  last_created_year INTEGER CONSTRAINT "FIELD_INVALID:PeriodicMovement.lastCreatedMonth"
    CHECK (last_created_year IS NULL OR (typeof(last_created_year) = 'integer' AND last_created_year >= 1970)),
  last_created_month INTEGER CONSTRAINT "FIELD_INVALID:PeriodicMovement.lastCreatedMonth"
    CHECK (last_created_month IS NULL OR (typeof(last_created_month) = 'integer' AND last_created_month BETWEEN 0 AND 11)),
  CONSTRAINT "FIELD_INVALID:PeriodicMovement.lastCreatedMonth"
    CHECK ((last_created_year IS NULL) = (last_created_month IS NULL))
`;

export const PeriodicMovementTagSchema = `
  periodic_movement_id INTEGER NOT NULL REFERENCES periodic_movements(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (periodic_movement_id, tag_id)
`;

/** Per-envelope allocation for a periodic template — the default split copied onto each instance. */
export const PeriodicMovementEnvelopeSchema = `
  periodic_movement_id INTEGER NOT NULL REFERENCES periodic_movements(id) ON DELETE CASCADE,
  envelope_id INTEGER NOT NULL REFERENCES envelopes(id),
  amount_cents INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:PeriodicMovement.envelopeIdMap" CHECK (typeof(amount_cents) = 'integer' AND amount_cents > 0),
  PRIMARY KEY (periodic_movement_id, envelope_id)
`;

export const TransferSchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_envelope_id INTEGER NOT NULL REFERENCES envelopes(id),
  to_envelope_id INTEGER NOT NULL REFERENCES envelopes(id),
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  quantity_cents INTEGER NOT NULL CONSTRAINT "FIELD_INVALID:Transfer.quantityCents" CHECK (typeof(quantity_cents) = 'integer' AND quantity_cents > 0),
  date TEXT NOT NULL CONSTRAINT "FIELD_INVALID:Transfer.date" CHECK (date(date) IS date),
  is_auto INTEGER NOT NULL DEFAULT 0 CONSTRAINT "FIELD_INVALID:Transfer.isAuto" CHECK (is_auto IN (0, 1)),
  notes TEXT,
  CONSTRAINT "TRANSFER_SAME_ENVELOPE:Transfer.fromEnvelopeId" CHECK (from_envelope_id <> to_envelope_id)
`;

/** Flags a write the triggers let through: `'merge'` while an envelope merge runs (it changes a FINAL
 *  starting balance and repoints transfers). Set and cleared inside the merge's transaction, so it's
 *  always empty outside one (docs/functional/backend/rules-enforcement.md, _FINAL fields_). */
export const WriteFlagsSchema = `
  name TEXT PRIMARY KEY
`;

export const PeriodSummarySchema = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  account_name TEXT NOT NULL,
  envelope_id INTEGER REFERENCES envelopes(id) ON DELETE CASCADE,
  envelope_name TEXT,
  year INTEGER NOT NULL CHECK(year >= 1970),
  month INTEGER NOT NULL CHECK(month >= 0 AND month <= 11),
  cash_flow_cents INTEGER NOT NULL,
  total_income_cents INTEGER NOT NULL CHECK(total_income_cents >= 0),
  total_expense_cents INTEGER NOT NULL CHECK(total_expense_cents >= 0),
  avg_expense_cents INTEGER NOT NULL CHECK(avg_expense_cents >= 0),
  avg_income_cents INTEGER NOT NULL CHECK(avg_income_cents >= 0),
  avg_movement_amount_cents INTEGER NOT NULL CHECK(avg_movement_amount_cents >= 0),
  movement_count INTEGER NOT NULL DEFAULT 0 CHECK(movement_count >= 0),
  income_count INTEGER NOT NULL CHECK(income_count BETWEEN 0 AND movement_count),
  ending_balance_cents INTEGER NOT NULL,
  net_transfers_cents INTEGER NOT NULL DEFAULT 0,
  transfers_in_cents INTEGER NOT NULL CHECK(transfers_in_cents >= 0),
  transfers_out_cents INTEGER NOT NULL CHECK(transfers_out_cents >= 0),
  avg_transfer_in_cents INTEGER NOT NULL CHECK(avg_transfer_in_cents >= 0),
  avg_transfer_out_cents INTEGER NOT NULL CHECK(avg_transfer_out_cents >= 0),
  avg_transfer_amount_cents INTEGER NOT NULL CHECK(avg_transfer_amount_cents >= 0),
  transfer_count INTEGER NOT NULL CHECK(transfer_count >= 0),
  transfer_in_count INTEGER NOT NULL CHECK(transfer_in_count BETWEEN 0 AND transfer_count),
  budget_cents INTEGER,
  max_savings_cents INTEGER,
  notes TEXT,
  dirty_state TEXT NOT NULL DEFAULT 'CLEAN' CHECK(dirty_state IN ('CLEAN', 'MODIFIED', 'DIRTY')),
  tentative INTEGER NOT NULL DEFAULT 0,
  without_anom_cash_flow_cents INTEGER,
  without_anom_total_income_cents INTEGER,
  without_anom_total_expense_cents INTEGER,
  without_anom_avg_expense_cents INTEGER,
  without_anom_avg_income_cents INTEGER,
  without_anom_avg_movement_amount_cents INTEGER,
  without_anom_movement_count INTEGER,
  without_anom_income_count INTEGER,
  compound_adj_cash_flow_cents INTEGER,
  compound_adj_total_income_cents INTEGER,
  compound_adj_total_expense_cents INTEGER,
  compound_adj_avg_expense_cents INTEGER,
  compound_adj_avg_income_cents INTEGER,
  compound_adj_avg_movement_amount_cents INTEGER,
  compound_adj_movement_count INTEGER,
  compound_adj_income_count INTEGER,
  compound_adj_wo_anom_cash_flow_cents INTEGER,
  compound_adj_wo_anom_total_income_cents INTEGER,
  compound_adj_wo_anom_total_expense_cents INTEGER,
  compound_adj_wo_anom_avg_expense_cents INTEGER,
  compound_adj_wo_anom_avg_income_cents INTEGER,
  compound_adj_wo_anom_avg_movement_amount_cents INTEGER,
  compound_adj_wo_anom_movement_count INTEGER,
  compound_adj_wo_anom_income_count INTEGER
`;

export const MovementTagSchema = `
  movement_id INTEGER NOT NULL REFERENCES movements(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (movement_id, tag_id)
`;

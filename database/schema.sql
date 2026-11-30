-- DukaanAI Persistent SQLite Schema
-- Monetary quantities are stored in integer paise (1 INR = 100 paise)
-- to guarantee exact arithmetic without floating-point rounding errors.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  preferred_language TEXT NOT NULL DEFAULT 'tanglish',
  currency TEXT NOT NULL DEFAULT 'INR',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  business_type TEXT NOT NULL DEFAULT 'Kirana & General Store',
  city TEXT NOT NULL DEFAULT 'Chennai',
  phone TEXT NOT NULL DEFAULT '',
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  high_amount_threshold_paise INTEGER NOT NULL DEFAULT 500000,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',
  preferred_language TEXT NOT NULL DEFAULT 'tanglish',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  outstanding_balance_paise INTEGER NOT NULL DEFAULT 0,
  total_billed_paise INTEGER NOT NULL DEFAULT 0,
  total_paid_paise INTEGER NOT NULL DEFAULT 0,
  last_transaction_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_customers_shop_norm ON customers(shop_id, normalized_name);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'unit',
  purchase_price_paise INTEGER NOT NULL,
  selling_price_paise INTEGER NOT NULL,
  stock_qty REAL NOT NULL DEFAULT 0,
  min_stock_qty REAL NOT NULL DEFAULT 5,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_shop_norm ON products(shop_id, normalized_name);

CREATE TABLE IF NOT EXISTS product_aliases (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  alias TEXT NOT NULL,
  normalized_alias TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'multi',
  is_custom INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(shop_id, normalized_alias)
);

CREATE INDEX IF NOT EXISTS idx_aliases_lookup ON product_aliases(shop_id, normalized_alias);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Wholesale',
  pending_balance_paise INTEGER NOT NULL DEFAULT 0,
  total_purchased_paise INTEGER NOT NULL DEFAULT 0,
  total_paid_paise INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers(id),
  customer_name_snapshot TEXT,
  total_amount_paise INTEGER NOT NULL,
  paid_amount_paise INTEGER NOT NULL,
  pending_amount_paise INTEGER NOT NULL,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'partial', 'credit')),
  source TEXT NOT NULL DEFAULT 'voice',
  transcript TEXT,
  language TEXT,
  notes TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT UNIQUE,
  is_voided INTEGER NOT NULL DEFAULT 0,
  voided_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sales_shop_created ON sales(shop_id, created_at);

CREATE TABLE IF NOT EXISTS sale_items (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  product_name_snapshot TEXT NOT NULL,
  unit_snapshot TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit_price_paise INTEGER NOT NULL,
  purchase_price_paise INTEGER NOT NULL,
  line_total_paise INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  supplier_id TEXT REFERENCES suppliers(id),
  supplier_name_snapshot TEXT,
  total_amount_paise INTEGER NOT NULL,
  paid_amount_paise INTEGER NOT NULL,
  pending_amount_paise INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'voice',
  transcript TEXT,
  notes TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT UNIQUE,
  is_voided INTEGER NOT NULL DEFAULT 0,
  voided_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  product_name_snapshot TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit_cost_paise INTEGER NOT NULL,
  line_total_paise INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
  customer_id TEXT REFERENCES customers(id),
  supplier_id TEXT REFERENCES suppliers(id),
  party_name_snapshot TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  previous_balance_paise INTEGER NOT NULL,
  new_balance_paise INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT 'cash',
  source TEXT NOT NULL DEFAULT 'voice',
  transcript TEXT,
  notes TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT UNIQUE,
  is_voided INTEGER NOT NULL DEFAULT 0,
  voided_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'voice',
  transcript TEXT,
  idempotency_key TEXT UNIQUE,
  is_voided INTEGER NOT NULL DEFAULT 0,
  voided_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transaction_history (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  amount_paise INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  is_reversible INTEGER NOT NULL DEFAULT 1,
  is_reversed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_txn_history_shop_created ON transaction_history(shop_id, created_at DESC);

CREATE TABLE IF NOT EXISTS conversation_contexts (
  session_id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  last_intent TEXT,
  last_language TEXT,
  last_metric TEXT,
  last_period TEXT,
  last_customer_id TEXT,
  last_product_id TEXT,
  last_reply TEXT,
  context_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

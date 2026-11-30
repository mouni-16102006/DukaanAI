# DukaanAI — System Architecture & Data Models (Phase C)

## 1. Architectural Overview

DukaanAI is built around a **Voice-First Modular Pipeline** backed by an **Authoritative Financial Core** and **Persistent SQLite Storage**.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React + Vite + TS)                    │
│                                                                         │
│  ┌─────────────────────┐   ┌──────────────────┐   ┌──────────────────┐  │
│  │ SpeechRecognition   │   │  Text Fallback   │   │  TTS Synthesis   │  │
│  │ Adapter (WebSpeech) │   │  + Quick Chips   │   │  Adapter         │  │
│  └─────────┬───────────┘   └────────┬─────────┘   └────────▲─────────┘  │
│            └──────────────┬─────────┘                      │            │
│                           ▼                                │            │
│                  POST /api/voice/interpret                 │            │
│                           │                                │            │
│                           ▼                                │            │
│  ┌──────────────────────────────────────────────────────┐  │            │
│  │ Confirmation Preview Card (Step 6)                   │  │            │
│  │ • Parsed Entities & Server-Calculated Totals         │  │            │
│  │ • Trust Engine Warnings (Unknown Customer / High ₹)  │──┘            │
│  │ • Spoken Yes/No + Touch Confirm / Edit / Cancel      │               │
│  └────────────────────────┬─────────────────────────────┘               │
│                           │ POST /api/voice/execute                     │
└───────────────────────────┼─────────────────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     BACKEND (Node.js + Express + TS/JS)                 │
│                                                                         │
│  1. Language Detection Service   (Tamil / Tanglish / Hindi / Hinglish   │
│                                   / English + mixed-script scoring)     │
│  2. Intent Extraction Service    (Optional Gemini @google/genai +       │
│                                   Deterministic Multilingual NLU)       │
│  3. Validation & Trust Service   (Entity check, arithmetic verification,│
│                                   duplicate guard, anomaly thresholds)  │
│  4. Business Logic Service       (Sales, Inventory, Udhar, Payments,    │
│                                   Expenses, Suppliers, Reports, Reorder)│
│  5. Conversational Context Mgr   (Multi-turn memory scoped by shop)     │
│  6. Speech Response Generator    (Reply templates in Tamil / Tanglish / │
│                                   Hindi / Hinglish / English)           │
│  7. Database Service             (node:sqlite DatabaseSync, ACID txns)  │
└───────────────────────────────────────┬─────────────────────────────────┘
                                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      PERSISTENT SQLITE DATABASE                         │
│  shops • users • customers • products • product_aliases • suppliers     │
│  sales • sale_items • purchases • purchase_items • payments • expenses  │
│  transaction_history • conversation_contexts                            │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Independent Core Modules

| Module | Location | Responsibility |
|---|---|---|
| **Voice Recognition Service** | `frontend/src/services/speech/` | `SpeechProvider` interface + `WebSpeechProvider` + pluggable `ExternalSpeechProvider` stubs (`Bhashini`, `Sarvam`, `GoogleSTT`, `Whisper`) |
| **Speech Response Service** | `frontend/src/services/tts/` & `backend/src/services/responseService.js` | `TtsProvider` interface (`WebSpeechTtsProvider`) + multilingual spoken response formatter |
| **Language Detection Service** | `backend/src/services/languageService.js` | Script detection (Tamil Unicode `\u0B80-\u0BFF`, Devanagari `\u0900-\u097F`) + lexical Tanglish/Hinglish classifier |
| **Intent Extraction Service** | `backend/src/services/nlu/` | Hybrid architecture: optional `@google/genai` (`gemini-3.8-flash`) structured JSON extractor + deterministic multilingual parser (regional numbers, aliases, intent rules) |
| **Validation & Trust Service** | `backend/src/services/validationService.js` | Authoritative math checks, unknown customer detection, product matching, confidence gating, high-amount threshold alerts, duplicate command detection |
| **Business Logic Service** | `backend/src/services/businessService.js` | Atomic transaction execution, inventory deduction/restock, Udhar balance tracking, expense & purchase handling, analytical reporting, smart reorder estimates, full Undo reversal |
| **Database Service** | `backend/src/db/` | SQLite connection via `node:sqlite`, schema initialization, realistic demonstration seeder, and PostgreSQL migration DDL |

---

## 3. Financial Integrity Rules

1. **Application-Computed Arithmetic**: All monetary values are validated and computed in backend JavaScript using integer paise (`amount_paise` or strictly rounded 2-decimal rupees via `roundMoney()`). AI/NLU extractions never directly write totals or balances without server recomputation.
2. **Double-Check on Spoken Totals**: When a user speaks both items and a total (e.g., `"2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar"`), the validator verifies item prices against catalog prices (`2 × ₹60 + 1 × ₹180 = ₹300`). If the spoken total differs from catalog sum, the discrepancy is flagged on the confirmation card before saving!
3. **ACID Transactions & Idempotency**: Every financial write runs inside `BEGIN IMMEDIATE ... COMMIT` with a unique `transaction_id` (`UUID`) and `idempotency_key` to prevent double-submission on retries or duplicate voice triggers.
4. **Auditable Undo**: Reversals never erase historical records silently; they mark the original entry `is_voided = 1`, restore inventory/balances atomically, and append a `REVERSAL` entry to `transaction_history`.

---

## 4. Database Schema Overview

Core tables defined in `database/schema.sql`:
- `shops`: Store profile, owner name, preferred language, currency, onboarding state.
- `users`: Shopkeeper/operator identity linked to `shop_id`.
- `customers`: Customer directory with `outstanding_balance` (paise/rupees) and phone/notes.
- `products`: Catalog with `category`, `unit`, `purchase_price`, `selling_price`, `stock_qty`, `min_stock_qty`.
- `product_aliases`: Regional & custom shopkeeper aliases mapped to `product_id`.
- `suppliers`: Vendor directory with `pending_payable`.
- `sales` & `sale_items`: Header and line items (`total_amount`, `paid_amount`, `pending_amount`, `payment_status`, `is_voided`, `idempotency_key`).
- `purchases` & `purchase_items`: Supplier stock restock bills (`total_amount`, `paid_amount`, `pending_amount`).
- `payments`: Customer receipts (`direction = 'IN'`) and supplier payouts (`direction = 'OUT'`), with duplicate window protection.
- `expenses`: Categorized shop expenses (`Rent`, `Electricity`, `Transport`, `Purchases`, `Other`).
- `transaction_history`: Unified immutable audit log supporting Undo & cross-module timeline.
- `conversation_contexts`: Last active intent, metrics snapshot, customer/product focus for multi-turn queries.

---

## 5. REST API Contract Summary

- `GET  /api/health` — Health, DB status, active AI/Speech capabilities.
- `GET  /api/shop` / `PUT /api/shop` — Shop profile & onboarding persistence.
- `GET  /api/dashboard` — Live DB metrics (`todaySales`, `moneyCollected`, `outstandingCredit`, `todayExpenses`, `estimatedProfit`, `lowStockProducts`, `recentTransactions`).
- `POST /api/voice/interpret` — Runs Steps 3–5 (language detect, intent extract, validation, trust flags, confirmation preview OR direct query answer).
- `POST /api/voice/execute` — Runs Steps 6–8 after confirmation (atomic execution + multilingual spoken response).
- `POST /api/voice/undo` — Reverses a specific/latest reversible transaction after explicit confirmation.
- `GET/POST /api/sales` — Sales ledger & manual sale creation.
- `GET/POST/PATCH /api/inventory` + `POST /api/inventory/aliases` — Products, stock adjustments, and custom alias teaching.
- `GET/POST /api/customers` — Customer profiles, credit balances, per-customer ledger.
- `GET/POST /api/payments` — Customer Udhar payments & supplier payouts.
- `GET/POST /api/expenses` — Expense tracking.
- `GET/POST /api/suppliers` — Supplier profiles & stock purchases.
- `GET /api/reports` — Daily, weekly, monthly analytics, best-sellers, and smart reorder estimates.

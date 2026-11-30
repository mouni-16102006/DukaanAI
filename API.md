# DukaanAI REST API Reference

Base URL: `http://127.0.0.1:4000/api` (proxied automatically via Vite `/api` in dev mode)

---

## Health & Capabilities
### `GET /api/health`
Returns server health, database type, active AI extractor (`gemini` vs `deterministic_multilingual_fallback`), and speech adapter configuration flags.

---

## Shop Profile & Onboarding
### `GET /api/shop`
Returns the shop profile (`name`, `ownerName`, `preferredLanguage`, `currency`, `currencySymbol`, `businessType`, `city`, `onboardingCompleted`, `highAmountThresholdRupees`).

### `PUT /api/shop`
Updates shop settings or completes onboarding.
- **Body**: `{ name?, ownerName?, preferredLanguage?, businessType?, city?, onboardingCompleted?, highAmountThresholdRupees? }`

---

## Dashboard
### `GET /api/dashboard`
Returns live SQLite aggregates:
- `metrics`: `todaySalesRupees`, `yesterdaySalesRupees`, `moneyCollectedRupees`, `outstandingCreditRupees`, `debtorCount`, `todayExpensesRupees`, `estimatedProfitRupees`, `todaySaleCount`, `lowStockCount`
- `lowStockProducts`: products where `stockQty <= minStockQty`
- `bestSellingToday`: highest revenue product today
- `recentTransactions`: latest 15 audit trail rows
- `latestReversible`: most recent un-reversed user transaction

---

## Voice Intelligence Pipeline
### `POST /api/voice/interpret`
Executes Steps 3–5 (Language detection -> Intent extraction -> Trust Engine validation).
- **Body**: `{ transcript: string, preferredLanguage?: "ta" | "tanglish" | "hi" | "hinglish" | "en" | "auto", sessionId?: string }`
- **Response stages**:
  - `stage: "confirm"`: returns `preview`, `warnings`, `signature`, `spokenReply` (`"Save this?"`).
  - `stage: "answered"`: read-only queries (`stock_query`, `credit_query`, `report_query`) return `queryData` and `spokenReply`.
  - `stage: "clarify"`: low confidence or missing detail; blocks mutation and returns 1 short follow-up prompt.
  - `stage: "confirm_signal"`: spoken `confirm_yes` or `confirm_no` response.

### `POST /api/voice/execute`
Executes Step 7–8 atomically after user confirmation.
- **Body**: `{ type: "sale" | "payment_received" | "expense" | "purchase" | "undo", preview, language, idempotencyKey, signature? }`
- **Response**: `{ executed, result, spokenReply, dashboard }`

### `POST /api/voice/undo`
Reverses a specific or latest reversible transaction (`sale`, `payment`, `expense`, `purchase`), restoring inventory and customer/supplier balances.
- **Body**: `{ transactionId?: string, language?: string }`

---

## Business Modules
- `GET /api/sales` & `POST /api/sales` — Sales ledger & manual bill creation
- `GET /api/inventory`, `POST /api/inventory`, `PATCH /api/inventory/:id`, `POST /api/inventory/aliases` — Products, stock updates, custom alias teaching
- `GET /api/customers`, `POST /api/customers`, `GET /api/customers/:id/ledger` — Customer directory & credit history
- `GET /api/payments`, `POST /api/payments` — Customer Udhar payments
- `GET /api/expenses`, `POST /api/expenses` — Operational expenses
- `GET /api/suppliers`, `POST /api/suppliers/purchases`, `POST /api/suppliers/:id/pay` — Suppliers, restock purchases, payouts
- `GET /api/reports?period=daily|weekly|monthly` — Period summaries, best-sellers, smart reorder estimates
- `POST /api/demo/reset` — Restores clean demonstration dataset

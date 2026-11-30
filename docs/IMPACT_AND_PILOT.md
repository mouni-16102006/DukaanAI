# Social Impact & 3-Month Pilot Measurement Plan

## 1. Implementation Status Transparency

| Category | Scope |
|---|---|
| **Implemented Functionality** | 4-screen onboarding, Warm Ivory mobile-first UI, Web Speech API + TTS adapters, Language Detector (`ta`, `tanglish`, `hi`, `hinglish`, `en`), Hybrid NLU (deterministic + optional Gemini 3.8 Flash), Trust Engine validation + Confirmation + Undo reversal, SQLite persistence (`sales`, `sale_items`, `customers`, `products`, `product_aliases`, `suppliers`, `purchases`, `payments`, `expenses`, `transaction_history`, `conversation_contexts`), all 9 business views, Reports & movement-based Smart Reordering estimates. |
| **Tested Functionality** | End-to-end Workflows 1–3, Tamil/Hindi/Tanglish/Hinglish/English commands, regional number parsing, unknown-customer guard, duplicate guard, high-amount alert, Undo restoration, custom alias teaching, live build & UI verification. |
| **Proposed / Future Roadmap** | Live Bhashini/Sarvam/Whisper ASR integration when API keys are provisioned, PostgreSQL multi-tenant cloud sync, WhatsApp Udhar payment links, barcode/receipt scanner, offline PWA background sync. |

---

## 2. Three-Month 100-Shop Pilot — Target Metrics & Evaluation Plan

> **Important**: The figures below are **target evaluation benchmarks** for the proposed 3-month pilot across 100 small shops, **not** claimed achieved field results.

| Target Metric | Measurement Method | Instrumentation & Cadence |
|---|---|---|
| **≥ 80% successful completion of supported voice tasks** | `(Confirmed & executed voice tasks) / (Total initiated voice intents excluding user-aborted test taps)` | Tracked via anonymous stage counts (`interpret -> confirm -> execute / cancel`) logged per session without storing raw voice audio. |
| **≥ 30% reduction in transaction recording time** | Median seconds from customer counter request to saved bill/udhar entry vs baseline paper/manual typing during Week 1 observation. | Time-motion stopwatch check on 10 sample transactions per shop in Weeks 1, 4, and 12. |
| **≥ 90% accuracy of transaction details after confirmation** | Percentage of confirmed voice entries requiring zero subsequent `REVERSAL` / manual edit within 24 hours. | Measured directly from `transaction_history` (`is_reversed` / edit ratio). |
| **≥ 60% weekly active shops after 30 days** | Count of pilot shops recording ≥ 5 transactions/week in Week 4–5 divided by enrolled 100 shops. | Weekly active shop heartbeat from aggregate transaction counts. |
| **≥ 70% shopkeepers reporting better awareness of pending credit & low stock** | Structured 5-point post-pilot survey in Tamil/Hindi/English at Day 30 & Day 90 comparing baseline vs post-pilot credit recovery and stockouts. | Short voice/assisted Likert survey + recall quiz against actual shop totals. |

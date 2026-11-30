# Critical Hackathon Jury Evaluation (Self-Audit)

Acting as a strict, skeptical jury panel evaluating **DukaanAI (Team Operation Mole)**:

---

### 1. Does this solve a real problem?
**Verdict:** Yes. Small kirana owners serve customers standing at the counter while juggling bags, cash, and credit requests. Typing in English-only billing apps breaks their workflow. Speaking *"Ramesh ku 2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar"* matches how shopkeepers actually think and speak.

### 2. Is it genuinely voice-first?
**Verdict:** Yes. The Home Dashboard centers on the Voice Stage, supports spoken confirmation (`"Yes"` / `"No"`), reads responses aloud in the command language, keeps a quick voice trigger across every module, and uses multi-turn conversational queries (`"Innikki sales evlo?"` -> `"Yesterday vida adhigama?"`).

### 3. Can a shopkeeper use it without technical knowledge?
**Verdict:** Mostly yes, with one real hardware caveat. Onboarding takes 4 uncluttered taps. Cards have ≥46px touch targets, clear ₹ numbers, and Undo reversal. **Weakness identified**: In loud street environments, browser Web Speech API can mishear brand names. **Mitigation built**: Text fallback, custom local alias teaching (`"samba"` -> Rice), and mandatory Confirmation Card before saving.

### 4. Are financial calculations trustworthy?
**Verdict:** Yes. All totals, line items, stock deductions, Udhar balances, and estimated profit are computed deterministically in integer paise in SQLite ACID transactions (`BEGIN IMMEDIATE ... COMMIT`), never left to an LLM. Discrepancies between spoken totals and catalog totals are flagged on the confirmation card.

### 5. What differentiates DukaanAI from ordinary POS software?
1. Code-mixed Tamil/Tanglish/Hindi/Hinglish/English intent extraction + regional number words (`irunooru`, `do sau`).
2. Conversational shop intelligence grounded in SQLite (`"Yesterday vida adhigama?"`, `"Highest selling item enna?"`).
3. Trust Engine blocking silent customer creation, high-amount mistakes, duplicate triggers, and offering full atomic Undo.

### 6. Anticipated Hard Judge Questions & Honest Answers
- **Q: What happens without internet or AI API keys?**
  - **A:** Backend intent extraction, SQLite persistence, and all business modules work 100% locally via the deterministic multilingual NLU engine. Only browser Web Speech API requires Chrome/Edge network ASR; text fallback works completely offline on localhost.
- **Q: How do you handle noisy kirana shops?**
  - **A:** Step 6 requires confirmation before every financial write, spoken totals are cross-checked against catalog math, and external ASR slots (Sarvam/Bhashini) are modularly separated for noisy Indic acoustics when API keys are added.
- **Q: Can an accidental voice command corrupt the Udhar ledger?**
  - **A:** No — every mutation requires explicit Confirm, duplicates are guarded via idempotency keys + 90-second duplicate checks, and saying *"Delete last entry"* atomically reverses stock, customer balance, and ledger totals while preserving an immutable audit trail.

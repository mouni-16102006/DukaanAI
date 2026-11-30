# Known Limitations & Honest Engineering Disclosure (`LIMITATIONS.md`)

DukaanAI prioritizes reliability and truthfulness over exaggerated claims. Below are the current prototype boundaries:

1. **Speech Recognition Depends on Browser Support When External ASR Keys Are Unset**:
   - Live microphone transcription currently uses the browser **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`), which works best in Chrome and Edge over `localhost` or HTTPS.
   - Replaceable adapter slots exist for **Bhashini**, **Sarvam AI**, **Google Speech-to-Text**, and **Whisper**, and are explicitly marked **Not Configured** in Settings unless backend API credentials are provided.
   - A persistent text-based fallback input and quick demo command chips ensure full usability in unsupported browsers or noisy environments.

2. **Deterministic NLU Fallback vs LLM Extraction**:
   - When `GEMINI_API_KEY` is not set, intent extraction uses DukaanAI's deterministic multilingual parser (covering Tamil, Tanglish, Hindi, Hinglish, English, regional numbers, and shop aliases).
   - Unfamiliar slang, heavily nested multi-customer sentences, or unlisted products outside trained aliases trigger a clarification request rather than guessing financial numbers.

3. **No Universal Dialect Accuracy Claim**:
   - Regional accents and noisy kirana counter environments can degrade raw ASR output. That is why every financial action enforces Step 5 Validation + Step 6 Explicit Confirmation before saving to SQLite.

4. **Single-Store Local SQLite Persistence**:
   - The prototype persists all records locally in SQLite (`database/dukaanai.sqlite`).
   - A PostgreSQL schema migration (`database/postgres_migration.sql`) is provided for multi-tenant cloud scaling, authentication, and multi-device sync.

5. **Smart Reordering Uses Movement Estimates**:
   - Reorder suggestions are arithmetic estimates from current stock, minimum stock levels, and recent 7-day sales velocity — never guaranteed demand predictions.

# Testing & Verification Report (`TESTING.md`)

## 1. Automated Backend, Multilingual NLU & Workflow Suite

Command:
```bash
npm test
```

Implemented in [tests/run-tests.mjs](tests/run-tests.mjs), executing isolated SQLite databases per test through the Express application pipeline (`createApp`):

1. **Regional Number Parser**:
   - Verifies Tamil/Tanglish (`irunooru`, `rendu nooru`, `rendu`), Hindi/Hinglish (`do sau`, `ek`), and English (`two hundred`).
2. **Mandatory Workflows 1–3 & Conversational Intelligence**:
   - Stock query (`"Oil packet stock evlo irukku?"` -> `3` packets).
   - Workflow 1 (`"Ramesh ku 2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar."`): validates Total ₹300, Paid ₹100, Pending ₹200, deducts Rice `42 -> 40` and Oil `3 -> 2`, blocks duplicate `idempotencyKey`.
   - Workflow 2 (`"Ramesh innaiku 100 rupees kuduthaar."`): reduces Ramesh pending balance `200 -> 100`.
   - Workflow 3 (`"Yaaru innum kadan kudukkala?"`): returns debtors sorted descending (`Suresh` ₹850 highest first).
   - Conversational follow-ups: `"Innikki sales evlo?"` → `"Yesterday vida adhigama?"` → `"Highest selling item enna?"`.
3. **Multilingual Payment Commands**:
   - Tamil script: `"ரமேஷ் கிட்ட இருந்து 100 ரூபாய் வாங்கினேன்."`
   - Hindi script: `"रमेश से 100 रुपये मिले।"`
   - English: `"Received 100 rupees from Ramesh."`
   - Hinglish + regional number: `"Ramesh ne do sau rupaye diye"` (₹200)
4. **Trust Engine, Safety & Undo**:
   - Unclear utterance (`"hmm"`) → `clarify` (no DB write).
   - Missing quantity (`"Ramesh ku arisi kudu"`) → `clarify` asking quantity for Rice.
   - Unknown customer (`"Arjun ku 2 kg arisi 100 rupees paid"`) → flags `new_customer_required`, rejects silent execution (`400`), succeeds only when `createCustomer: true`, then `"Delete last entry"` atomically reverses inventory (`40 -> 42`) and Arjun's balance (`₹20 -> ₹0`).
   - High-amount threshold (`"Electricity expense 6500 rupees"`) → raises `high_amount` warning.
5. **Custom Aliases, Tamil/Hindi Product Sales, Short Stock & Reports**:
   - Custom alias teaching (`"samba"` → Rice) followed by `"Ramesh ku 2 kg samba"` (₹120).
   - Tamil script sale (`"ரமேஷ் 2 கிலோ அரிசி, 1 எண்ணெய்"`) and Hindi script sale (`"रमेश को 2 किलो चावल, 1 तेल"`).
   - Insufficient stock (`"Ramesh ku 25 oil packet"`) flags `insufficient_stock` and rejects execution (`400`) without explicit override.
   - Weekly report and movement-based smart reorder estimates (`isEstimate: true`).

---

## 2. Frontend Build & Live Browser Verification

Commands run:
```bash
npm --prefix frontend run build
```
- Verified `tsc -b` TypeScript compilation and `vite build` production bundling.
- Started live `backend/src/server.js` serving `frontend/dist/` over HTTP and verified `/api/health`, `/api/voice/interpret`, and headless Chromium rendering across mobile (`520x880`, `520x900`) and desktop (`1280x860`) viewports, saving verified captures in `docs/screenshots/`.

---

## 3. Manual / Hardware-Dependent Checks

- **Physical Microphone Audio Capture (`SpeechRecognition`)**: The browser Web Speech API integration (`WebSpeechProvider` in `frontend/src/services/speech/SpeechProvider.ts`) and TTS (`WebSpeechTtsProvider`) are implemented and compile cleanly, while physical acoustic microphone capture under shop background noise requires interactive human testing in Chrome/Edge with microphone permission granted.

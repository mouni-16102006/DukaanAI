# Environment Setup Guide (`ENV_SETUP.md`)

## Prerequisites
- **Node.js**: v22.5+ or v24+ (uses built-in `node:sqlite` `DatabaseSync` — no C++ build tools required)
- **npm**: v10+
- **Browser**: Google Chrome or Microsoft Edge recommended for live Web Speech API microphone capture (`SpeechRecognition`) and Text-to-Speech (`speechSynthesis`)

---

## 1. Install Dependencies
```bash
npm run install:all
```
Or individually:
```bash
npm --prefix backend install
npm --prefix frontend install
```

---

## 2. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root:
```bash
cp .env.example .env
```

Variables in `.env`:
- `PORT=4000` — Backend Express API port
- `HOST=127.0.0.1` — Bind host
- `DATABASE_PATH=./database/dukaanai.sqlite` — SQLite file path
- `GEMINI_API_KEY=` — *(Optional)* When supplied, enables `@google/genai` (`gemini-3.8-flash`) structured intent extraction. When blank, DukaanAI automatically uses the deterministic multilingual NLU fallback without failing.
- `SARVAM_API_KEY=`, `BHASHINI_API_KEY=`, `BHASHINI_USER_ID=`, `OPENAI_API_KEY=`, `GOOGLE_STT_API_KEY=` — *(Optional)* Credentials for future external speech-provider adapters.

**Security note**: Never commit `.env` or hardcode API keys in frontend source files.

---

## 3. Initialize & Seed Database
```bash
npm run db:seed
```
To reset to the original demonstration dataset at any time:
```bash
node database/seed.js --reset
```

---

## 4. Run the Application
### Development Mode (Backend + Vite Frontend with HMR)
```bash
npm run dev
```
- Frontend UI: `http://127.0.0.1:5173`
- Backend API: `http://127.0.0.1:4000`

### Production Single-Port Mode
```bash
npm run build
npm start
```
Then open `http://127.0.0.1:4000`.

# DukaanAI — Speak. Manage. Grow.

**Team:** Operation Mole  
**Event:** Scaler × Wispr — Build for Bharat 2026 (Round 2)  
**Live Demo:** [https://dukaanai-production.up.railway.app](https://dukaanai-production.up.railway.app)

> 🚀 **Try the Live Application:** [dukaanai-production.up.railway.app](https://dukaanai-production.up.railway.app)

A reliable, multilingual, voice-first business management platform designed for India's kirana shop owners, street vendors, and small retailers who prefer speaking naturally in **Tamil, Tanglish, Hindi, Hinglish, or English** over navigating English-heavy forms.

---

## Core Highlights

- **Voice-First Design**: Central green microphone stage with live transcription (`Web Speech API`), text fallback, spoken Text-to-Speech responses in the command language, and spoken Yes/No confirmation support.
- **8-Step Modular Voice Pipeline**: Speak → Transcribe → Detect Language → Extract Intent → Validate (Trust Engine) → Confirm → Execute Atomically → Respond Aloud.
- **Multilingual Intelligence**: Handles Tamil (`தமிழ்`), Tanglish, Hindi (`हिन्दी`), Hinglish, English, code-mixed utterances, regional number phrases (`irunooru`, `rendu nooru`, `do sau`, `two hundred`), built-in product aliases (`arisi`/`chawal`/`biyyam` → Rice), and shopkeeper-taught custom aliases.
- **Trust Engine & Financial Accuracy**: All monetary arithmetic runs in deterministic application logic using integer paise (`1 INR = 100 paise`) inside SQLite ACID transactions. Blocks silent customer creation (*"New customer, Arjun. Add?"*), flags price mismatches and unusually large amounts, blocks duplicates, and supports full auditable **Undo** reversal.
- **Conversational Shop Intelligence**: Multi-turn shop Q&A grounded strictly in live SQLite records (*"Innikki sales evlo?"* → *"Yesterday vida adhigama?"* → *"Highest selling item enna?"*).
- **Complete Shop Modules**: Home Dashboard, Sales, Inventory + Custom Aliases, Customers, Udhar / Credit, Expenses, Suppliers & Purchases, Reports & Movement-Based Smart Reordering Estimates, and Settings.

---

## Screenshots

| Onboarding (Mobile) | Voice-First Home (Mobile) | Desktop Workspace |
|---|---|---|
| ![Onboarding Mobile](docs/screenshots/01-onboarding-mobile.png) | ![Dashboard Mobile](docs/screenshots/02-dashboard-mobile.png) | ![Dashboard Desktop](docs/screenshots/03-dashboard-desktop.png) |

---

## Project Structure

```
dukaanai/ (workspace root)
├── backend/                # Express API, Language Detector, Hybrid NLU, Trust Engine, Business Logic
├── frontend/               # React + TypeScript + Vite Warm Ivory light-theme app
├── database/               # SQLite schema, PostgreSQL migration DDL, and demonstration seeder
├── tests/                  # Automated unit, multilingual NLU, Trust Engine & workflow E2E tests
├── docs/                   # Checklist, Pitch Deck HTML/PDF, Demo Script, Pilot Plan, Jury Audit, Screenshots
├── scripts/                # Concurrent dev launcher
├── ARCHITECTURE.md
├── API.md
├── ENV_SETUP.md
├── TESTING.md
├── LIMITATIONS.md
└── .env.example
```

---

## Quick Start

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment (Optional)
```bash
cp .env.example .env
```
DukaanAI runs out of the box with zero external API keys using SQLite (`node:sqlite`) and the deterministic multilingual NLU fallback. Optionally add `GEMINI_API_KEY` in `.env` to enable `@google/genai` (`gemini-3.8-flash`) structured extraction.

### 3. Seed Demonstration Database
Preloads 5 customers, 10 products (with Tamil/Hindi/Tanglish/Hinglish/English aliases), 3 suppliers, and historical sales/expenses:
```bash
npm run db:seed
```

### 4. Start Development or Production Build
```bash
# Development (Backend port 4000 + Vite HMR port 5173)
npm run dev

# Or single-port production mode (serves built React app from Express)
npm run build
npm start
```

### 5. Run Automated Tests
```bash
npm test
```

---

## Mandatory Demonstration Workflows (Verified End-to-End)

1. **Credit Sale**: `"Ramesh ku 2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar."`
   → Confirms Rice (2 kg) + Oil (1 packet) = ₹300, Paid ₹100, Pending ₹200 → Updates inventory & Ramesh's credit to ₹200.
2. **Payment Received**: `"Ramesh innaiku 100 rupees kuduthaar."`
   → Reads existing balance, confirms ₹100 receipt, updates pending credit accurately.
3. **Business Question**: `"Yaaru innum kadan kudukkala?"`
   → Queries live SQLite customer balances, sorts highest first, displays list and reads top three aloud.

---

## Documentation & Deliverables

- [Architecture & Data Models](ARCHITECTURE.md)
- [REST API Reference](API.md)
- [Environment Setup](ENV_SETUP.md)
- [Testing Report](TESTING.md)
- [Known Limitations](LIMITATIONS.md)
- [3-Minute Demo Script](docs/DEMO_SCRIPT.md)
- [Pitch Deck (PDF)](docs/DukaanAI_Pitch_Deck.pdf) & [Source HTML](docs/PITCH_DECK.html)
- [Impact & 100-Shop Pilot Plan](docs/IMPACT_AND_PILOT.md)
- [Critical Jury Self-Audit](docs/JURY_EVALUATION.md)

import { createApp } from './app.js';
import { env } from './config/env.js';
import { applySchema, openDatabase, runInTransaction } from './db/connection.js';
import { DEFAULT_SHOP_ID, seedDatabase, syncBuiltInAliases } from './db/seedData.js';
import { getWhisperPipeline } from './services/stt/localWhisperService.js';

const db = openDatabase(env.databasePath);
applySchema(db);
runInTransaction(db, () => {
  seedDatabase(db);
  syncBuiltInAliases(db, DEFAULT_SHOP_ID);
});

const app = createApp({ db });
const server = app.listen(env.port, env.host, () => {
  console.log(`DukaanAI Backend listening on http://${env.host}:${env.port}`);
  console.log(`Database: ${env.databasePath}`);
  console.log(`AI Mode: ${env.geminiApiKey ? `Gemini (${env.geminiModel})` : 'Deterministic Multilingual NLU Fallback'}`);
  if (process.env.PREWARM_WHISPER === 'true') {
    getWhisperPipeline()
      .then(() => console.log('Local Whisper STT ready (Xenova/whisper-base)'))
      .catch((err) => console.warn('Local Whisper warmup skipped:', err?.message || err));
  }
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

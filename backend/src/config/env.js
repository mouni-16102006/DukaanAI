import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(ROOT_DIR, '.env'));

export const env = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '127.0.0.1',
  databasePath: path.resolve(ROOT_DIR, process.env.DATABASE_PATH || './database/dukaanai.sqlite'),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
  speechProvider: process.env.SPEECH_PROVIDER || 'browser_web_speech',
  sarvamConfigured: Boolean(process.env.SARVAM_API_KEY),
  bhashiniConfigured: Boolean(process.env.BHASHINI_API_KEY && process.env.BHASHINI_USER_ID),
  whisperConfigured: Boolean(process.env.OPENAI_API_KEY),
  googleSttConfigured: Boolean(process.env.GOOGLE_STT_API_KEY),
};

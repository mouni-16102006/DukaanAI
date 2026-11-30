import crypto from 'node:crypto';

export function newId(prefix = '') {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}-${id}` : id;
}

export function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildIdempotencySignature(payload) {
  const raw = JSON.stringify(payload);
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
}

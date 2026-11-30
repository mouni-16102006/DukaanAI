import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env.js';

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    intent: {
      type: 'string',
      enum: [
        'sale',
        'purchase',
        'expense',
        'payment_received',
        'stock_query',
        'credit_query',
        'report_query',
        'undo',
        'confirm_yes',
        'confirm_no',
        'unclear',
      ],
    },
    confidence: { type: 'number' },
    customerName: { type: ['string', 'null'] },
    supplierName: { type: ['string', 'null'] },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          productName: { type: 'string' },
          quantity: { type: 'number' },
          unit: { type: ['string', 'null'] },
        },
        required: ['productName', 'quantity'],
      },
    },
    spokenTotal: { type: ['number', 'null'] },
    paidAmount: { type: ['number', 'null'] },
    amount: { type: ['number', 'null'] },
    category: { type: ['string', 'null'] },
    metric: { type: ['string', 'null'] },
    period: { type: ['string', 'null'] },
    productName: { type: ['string', 'null'] },
  },
  required: ['intent', 'confidence'],
};

let cachedClient = null;
function getClient() {
  if (!env.geminiApiKey) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return cachedClient;
}

export async function extractGeminiIntent({ transcript, language, customers, products, aliases }) {
  const client = getClient();
  if (!client) return null;

  const productList = products.map((p) => `${p.name} (${p.unit})`).join(', ');
  const aliasHint = aliases
    .slice(0, 40)
    .map((a) => `${a.alias}=${products.find((p) => p.id === a.product_id)?.name || ''}`)
    .join(', ');
  const customerList = customers.map((c) => c.name).join(', ');

  const prompt = [
    'You are DukaanAI NLU for an Indian kirana shopkeeper speaking Tamil, Tanglish, Hindi, Hinglish, or English.',
    'Extract structured intent JSON from the transcript. Never invent financial totals or products not mentioned.',
    `Language hint: ${language}`,
    `Known customers: ${customerList}`,
    `Known products: ${productList}`,
    `Known aliases: ${aliasHint}`,
    `Transcript: "${transcript}"`,
  ].join('\n');

  const response = await client.interactions.create({
    model: env.geminiModel,
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: EXTRACTION_SCHEMA,
    },
  });

  if (!response?.output_text) return null;
  return JSON.parse(response.output_text);
}

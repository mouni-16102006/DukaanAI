import express from 'express';
import { env } from '../config/env.js';
import { runInTransaction } from '../db/connection.js';
import { DEFAULT_SHOP_ID, seedDatabase } from '../db/seedData.js';
import {
  addProductAlias,
  applyBusinessPresetCatalog,
  bulkUpsertProducts,
  createCustomer,
  createProduct,
  executeExpense,
  executePaymentReceived,
  executePurchase,
  executeSale,
  executeSupplierPayment,
  executeUndoTransaction,
  getCustomerLedger,
  getDashboardData,
  getReports,
  getShop,
  listCustomers,
  listExpenses,
  listProducts,
  listSales,
  listSuppliers,
  resolveVoiceQuery,
  updateProductStockOrPrices,
  updateShop,
} from '../services/businessService.js';
import { interpretUtterance } from '../services/nlu/intentService.js';
import {
  buildClarificationMessage,
  buildConfirmationPrompt,
  buildExecutionReply,
  buildQueryReply,
} from '../services/responseService.js';
import { getLocalWhisperStatus, transcribeWithLocalWhisper } from '../services/stt/localWhisperService.js';
import { validateExtractedIntent } from '../services/validationService.js';
import { paiseToRupees } from '../utils/money.js';

export function createApiRouter(db, shopId = DEFAULT_SHOP_ID) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    const shop = getShop(db, shopId);
    res.json({
      status: 'ok',
      service: 'DukaanAI API',
      timestamp: new Date().toISOString(),
      capabilities: {
        database: 'sqlite (node:sqlite)',
        aiExtractor: env.geminiApiKey ? `gemini (${env.geminiModel})` : 'deterministic_multilingual_fallback',
        speechProviders: {
          activeClient: 'browser_web_speech_with_local_whisper_fallback',
          localWhisper: getLocalWhisperStatus(),
          bhashiniConfigured: env.bhashiniConfigured,
          sarvamConfigured: env.sarvamConfigured,
          whisperConfigured: env.whisperConfigured,
          googleSttConfigured: env.googleSttConfigured,
          geminiAudioConfigured: Boolean(env.geminiApiKey),
        },
      },
      shopName: shop.name,
    });
  });

  router.get('/shop', (_req, res, next) => {
    try {
      res.json(getShop(db, shopId));
    } catch (err) {
      next(err);
    }
  });

  router.put('/shop', (req, res, next) => {
    try {
      const updated = updateShop(db, shopId, req.body || {});
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.get('/dashboard', (_req, res, next) => {
    try {
      res.json(getDashboardData(db, shopId));
    } catch (err) {
      next(err);
    }
  });

  router.post('/voice/interpret', async (req, res, next) => {
    try {
      const { transcript, preferredLanguage = 'auto', sessionId = 'default' } = req.body || {};
      const interpretation = await interpretUtterance(db, {
        shopId,
        transcript,
        preferredLanguage,
        sessionId,
      });

      const validation = validateExtractedIntent(db, {
        shop: interpretation.shop,
        extracted: interpretation.extracted,
        customers: interpretation.customers,
        products: interpretation.products,
        suppliers: interpretation.suppliers,
      });

      const lang = validation.language || interpretation.langInfo.language;
      const symbol = interpretation.shop.currency_symbol || '₹';

      if (validation.stage === 'clarify') {
        return res.json({
          stage: 'clarify',
          language: lang,
          languageLabel: interpretation.langInfo.label,
          extractionMode: interpretation.extractionMode,
          extracted: interpretation.extracted,
          validation,
          spokenReply: buildClarificationMessage(validation),
        });
      }

      if (validation.stage === 'confirm_signal') {
        return res.json({
          stage: 'confirm_signal',
          signal: validation.intent,
          language: lang,
          languageLabel: interpretation.langInfo.label,
          extractionMode: interpretation.extractionMode,
          spokenReply: '',
        });
      }

      if (validation.stage === 'query') {
        const queryData = resolveVoiceQuery(db, shopId, {
          sessionId,
          queryParams: validation.queryParams,
          language: lang,
        });
        const spokenReply = buildQueryReply({
          intent: validation.intent,
          lang,
          symbol,
          payload: queryData,
        });
        return res.json({
          stage: 'answered',
          intent: validation.intent,
          language: lang,
          languageLabel: interpretation.langInfo.label,
          extractionMode: interpretation.extractionMode,
          queryData,
          spokenReply,
        });
      }

      const confirmationPrompt = buildConfirmationPrompt(validation.preview, lang, symbol);
      return res.json({
        stage: 'confirm',
        intent: validation.intent,
        language: lang,
        languageLabel: interpretation.langInfo.label,
        extractionMode: interpretation.extractionMode,
        confidence: validation.confidence,
        signature: validation.signature,
        warnings: validation.warnings,
        preview: validation.preview,
        spokenReply: confirmationPrompt,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/voice/execute', (req, res, next) => {
    try {
      const { type, preview, language = 'en', idempotencyKey, signature } = req.body || {};
      const shop = getShop(db, shopId);
      const symbol = shop.currencySymbol || '₹';

      if (!type || !preview) {
        return res.status(400).json({ error: 'Execution payload requires type and preview.' });
      }

      let result;
      if (type === 'sale') {
        if (preview.paymentConfirmed === false) {
          return res.status(400).json({
            error: 'Please select whether this bill was Paid in Full, Partial, or Credit (Udhar) before saving.',
          });
        }
        if (preview.isNewCustomer && !preview.createCustomer && !preview.customerId) {
          return res.status(400).json({
            error: `New customer "${preview.customerName}" must be explicitly approved before saving.`,
          });
        }
        result = executeSale(db, shopId, {
          customerId: preview.customerId || null,
          createCustomerName: preview.isNewCustomer && preview.createCustomer ? preview.customerName : null,
          items: preview.items || [],
          paidRupees: preview.paidRupees,
          overrideTotalRupees: preview.overrideTotalRupees ?? preview.totalRupees,
          source: preview.source || 'voice',
          transcript: preview.transcript || null,
          language,
          notes: preview.notes || '',
          idempotencyKey,
          signature: signature || '',
          forceAllowShortStock: Boolean(preview.forceAllowShortStock),
        });
      } else if (type === 'payment_received') {
        result = executePaymentReceived(db, shopId, {
          customerId: preview.customerId,
          amountRupees: preview.amountRupees,
          method: preview.method || 'cash',
          source: preview.source || 'voice',
          transcript: preview.transcript || null,
          notes: preview.notes || '',
          idempotencyKey,
          signature: signature || '',
        });
      } else if (type === 'expense') {
        result = executeExpense(db, shopId, {
          category: preview.category || 'Other',
          description: preview.description || preview.category,
          amountRupees: preview.amountRupees,
          source: preview.source || 'voice',
          transcript: preview.transcript || null,
          idempotencyKey,
          signature: signature || '',
        });
      } else if (type === 'purchase') {
        result = executePurchase(db, shopId, {
          supplierId: preview.supplierId,
          items: preview.items || [],
          paidRupees: preview.paidRupees,
          source: preview.source || 'voice',
          transcript: preview.transcript || null,
          notes: preview.notes || '',
          idempotencyKey,
          signature: signature || '',
        });
      } else if (type === 'undo') {
        result = executeUndoTransaction(db, shopId, preview.transactionId || null);
      } else {
        return res.status(400).json({ error: `Unsupported execution type: ${type}` });
      }

      const spokenReply = result.duplicateBlocked
        ? 'Duplicate command prevented — this entry was already saved.'
        : buildExecutionReply({ type, lang: language, symbol, data: result });

      res.json({
        executed: !result.duplicateBlocked,
        result,
        spokenReply,
        dashboard: getDashboardData(db, shopId),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/voice/undo', (req, res, next) => {
    try {
      const { transactionId = null, language = 'en' } = req.body || {};
      const shop = getShop(db, shopId);
      const result = executeUndoTransaction(db, shopId, transactionId);
      const spokenReply = buildExecutionReply({
        type: 'undo',
        lang: language,
        symbol: shop.currencySymbol || '₹',
        data: result,
      });
      res.json({ executed: true, result, spokenReply, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  // Replaceable server-side audio transcription fallback (Gemini / OpenAI Whisper / Offline Local Whisper)
  router.post('/voice/transcribe', async (req, res) => {
    const { audioBase64, mimeType = 'audio/wav', language = 'tanglish' } = req.body || {};
    if (!audioBase64) {
      return res.status(400).json({ error: 'Audio payload is required.' });
    }

    if (env.geminiApiKey) {
      try {
        const { GoogleGenAI } = await import('@google/genai');
        const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
        const response = await ai.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'text',
              text: `Transcribe this Indian retail shopkeeper speech accurately (${language}). Output only the plain transcript text.`,
            },
            {
              type: 'audio',
              data: audioBase64,
              mime_type: mimeType,
            },
          ],
        });
        if (response?.output_text) {
          return res.json({
            transcribed: true,
            provider: 'gemini-3.5-transcribe',
            transcript: response.output_text.trim(),
          });
        }
      } catch {
        // fall through
      }
    }

    if (process.env.OPENAI_API_KEY) {
      try {
        const audioBuffer = Buffer.from(audioBase64, 'base64');
        const form = new FormData();
        form.append('file', new Blob([audioBuffer], { type: mimeType }), 'speech.wav');
        form.append('model', 'whisper-1');
        if (language === 'ta') form.append('language', 'ta');
        if (language === 'hi') form.append('language', 'hi');

        const apiRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
          body: form,
        });
        const data = await apiRes.json();
        if (apiRes.ok && data.text) {
          return res.json({ transcribed: true, provider: 'whisper', transcript: data.text });
        }
      } catch {
        // fall through
      }
    }

    try {
      const audioBuffer = Buffer.from(audioBase64, 'base64');
      const localResult = await transcribeWithLocalWhisper(audioBuffer, language);
      if (!localResult.transcript) {
        return res.json({
          transcribed: false,
          reason: 'no_speech_detected',
          message: 'No clear speech heard in the recording. Please hold closer to your mic and try again.',
        });
      }
      return res.json({
        transcribed: true,
        provider: localResult.provider,
        transcript: localResult.transcript,
      });
    } catch (err) {
      return res.status(500).json({
        transcribed: false,
        reason: 'local_whisper_error',
        error: err?.message || 'Failed to transcribe audio locally.',
      });
    }
  });

  router.get('/sales', (req, res, next) => {
    try {
      const limit = Number(req.query.limit || 50);
      res.json({ sales: listSales(db, shopId, limit) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sales', (req, res, next) => {
    try {
      const result = executeSale(db, shopId, { ...req.body, source: req.body?.source || 'manual' });
      res.status(201).json({ result, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/inventory', (_req, res, next) => {
    try {
      res.json({ products: listProducts(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/inventory', (req, res, next) => {
    try {
      const product = createProduct(db, shopId, req.body || {});
      res.status(201).json({ product });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/inventory/:id', (req, res, next) => {
    try {
      const product = updateProductStockOrPrices(db, shopId, req.params.id, req.body || {});
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  router.post('/inventory/aliases', (req, res, next) => {
    try {
      const created = addProductAlias(db, shopId, req.body || {});
      res.status(201).json({ alias: created, products: listProducts(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/inventory/bulk', (req, res, next) => {
    try {
      const products = bulkUpsertProducts(db, shopId, req.body?.items || []);
      res.json({ products, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/inventory/preset', (req, res, next) => {
    try {
      const products = applyBusinessPresetCatalog(db, shopId, req.body?.businessType);
      res.json({ products, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/customers', (_req, res, next) => {
    try {
      res.json({ customers: listCustomers(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/customers', (req, res, next) => {
    try {
      const customer = createCustomer(db, shopId, req.body || {});
      res.status(201).json({ customer });
    } catch (err) {
      next(err);
    }
  });

  router.get('/customers/:id/ledger', (req, res, next) => {
    try {
      res.json(getCustomerLedger(db, shopId, req.params.id));
    } catch (err) {
      next(err);
    }
  });

  router.get('/payments', (_req, res, next) => {
    try {
      const payments = db
        .prepare('SELECT * FROM payments WHERE shop_id = ? ORDER BY created_at DESC LIMIT 60')
        .all(shopId)
        .map((p) => ({
          id: p.id,
          direction: p.direction,
          partyName: p.party_name_snapshot,
          amountRupees: paiseToRupees(p.amount_paise),
          previousBalanceRupees: paiseToRupees(p.previous_balance_paise),
          newBalanceRupees: paiseToRupees(p.new_balance_paise),
          method: p.method,
          source: p.source,
          isVoided: Boolean(p.is_voided),
          createdAt: p.created_at,
        }));
      res.json({ payments });
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments', (req, res, next) => {
    try {
      const result = executePaymentReceived(db, shopId, { ...req.body, source: req.body?.source || 'manual' });
      res.status(201).json({ result, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/expenses', (_req, res, next) => {
    try {
      res.json({ expenses: listExpenses(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/expenses', (req, res, next) => {
    try {
      const result = executeExpense(db, shopId, { ...req.body, source: req.body?.source || 'manual' });
      res.status(201).json({ result, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/suppliers', (_req, res, next) => {
    try {
      res.json({ suppliers: listSuppliers(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/suppliers/purchases', (req, res, next) => {
    try {
      const result = executePurchase(db, shopId, { ...req.body, source: req.body?.source || 'manual' });
      res.status(201).json({ result, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/suppliers/:id/pay', (req, res, next) => {
    try {
      const result = executeSupplierPayment(db, shopId, {
        supplierId: req.params.id,
        amountRupees: req.body?.amountRupees,
        method: req.body?.method || 'cash',
        notes: req.body?.notes || '',
      });
      res.status(201).json({ result, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports', (req, res, next) => {
    try {
      const period = ['daily', 'weekly', 'monthly'].includes(req.query.period) ? req.query.period : 'daily';
      res.json(getReports(db, shopId, period));
    } catch (err) {
      next(err);
    }
  });

  router.post('/demo/reset', (req, res, next) => {
    try {
      const keepOnboarding = req.body?.keepOnboarding !== false;
      const currentShop = getShop(db, shopId);
      runInTransaction(db, () => {
        seedDatabase(db, { forceReset: true });
        if (keepOnboarding) {
          updateShop(db, shopId, {
            name: currentShop.name,
            ownerName: currentShop.ownerName,
            preferredLanguage: currentShop.preferredLanguage,
            onboardingCompleted: true,
          });
        }
      });
      res.json({ reset: true, dashboard: getDashboardData(db, shopId) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Duplex } from 'node:stream';
import test from 'node:test';
import { createApp } from '../backend/src/app.js';
import { applySchema, openDatabase, runInTransaction } from '../backend/src/db/connection.js';
import { DEFAULT_SHOP_ID, seedDatabase } from '../backend/src/db/seedData.js';
import { replaceNumberWords } from '../backend/src/services/nlu/numbers.js';
import { decodeWavTo16kFloat32 } from '../backend/src/services/stt/localWhisperService.js';

function dispatchExpress(app, { route, method = 'GET', body = null }) {
  return new Promise((resolve, reject) => {
    const rawBody = body ? Buffer.from(JSON.stringify(body), 'utf8') : Buffer.alloc(0);
    const socket = new Duplex({
      read() {},
      write(_chunk, _enc, cb) { cb(); },
    });
    socket.remoteAddress = '127.0.0.1';

    const req = new http.IncomingMessage(socket);
    req.url = route;
    req.method = method;
    req.headers = {
      host: '127.0.0.1',
      'content-type': 'application/json',
      'content-length': String(rawBody.length),
    };
    if (rawBody.length > 0) req.push(rawBody);
    req.push(null);

    const res = new http.ServerResponse(req);
    const bodyChunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    let settled = false;

    res.write = (chunk, encoding, cb) => {
      if (chunk) bodyChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      if (chunk && typeof chunk !== 'function') {
        bodyChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      const out = origEnd(chunk, encoding, cb);
      if (!settled) {
        settled = true;
        const rawText = Buffer.concat(bodyChunks).toString('utf8');
        try {
          resolve({ status: res.statusCode, data: rawText ? JSON.parse(rawText) : {} });
        } catch (err) {
          reject(new Error(`Invalid JSON (${res.statusCode}): ${rawText} (${err.message})`));
        }
      }
      return out;
    };
    res.on('error', reject);

    app(req, res);
  });
}

async function createTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dukaanai-test-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  const db = openDatabase(dbPath);
  applySchema(db);
  runInTransaction(db, () => seedDatabase(db));
  const app = createApp({ db, shopId: DEFAULT_SHOP_ID });

  return {
    db,
    async api(route, method = 'GET', body = null) {
      return dispatchExpress(app, { route, method, body });
    },
    async close() {
      db.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore transient Windows file lock
      }
    },
  };
}

test('Regional number parser handles Tamil, Tanglish, Hindi, Hinglish, and English', () => {
  assert.equal(replaceNumberWords('irunooru rupees'), '200 rupees');
  assert.equal(replaceNumberWords('rendu nooru rooba'), '200 rooba');
  assert.equal(replaceNumberWords('do sau rupaye'), '200 rupaye');
  assert.equal(replaceNumberWords('two hundred rupees'), '200 rupees');
  assert.equal(replaceNumberWords('rendu kg arisi'), '2 kg arisi');
  assert.equal(replaceNumberWords('ek packet tel'), '1 packet tel');
});

test('WAV 16-bit PCM decoder produces normalized 16kHz Float32 samples', () => {
  const sampleCount = 160;
  const wav = Buffer.alloc(44 + sampleCount * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + sampleCount * 2, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(sampleCount * 2, 40);
  wav.writeInt16LE(16384, 44);
  const floats = decodeWavTo16kFloat32(wav);
  assert.equal(floats.length, sampleCount);
  assert.ok(Math.abs(floats[0] - 0.5) < 0.001);
});

test('Mandatory Workflow 1, 2, 3 and Conversational Intelligence end-to-end', async () => {
  const ctx = await createTestServer();
  try {
    // Verify seed state: 5 customers, 10 products, 3 suppliers
    const custRes = await ctx.api('/api/customers');
    assert.equal(custRes.data.customers.length, 5);
    const invRes = await ctx.api('/api/inventory');
    assert.equal(invRes.data.products.length, 10);
    const supRes = await ctx.api('/api/suppliers');
    assert.equal(supRes.data.suppliers.length, 3);

    // Check Oil stock before Workflow 1: "Oil packet stock evlo irukku?" -> "Only 3 oil packets are available."
    const stockQuery = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Oil packet stock evlo irukku?',
      preferredLanguage: 'tanglish',
    });
    assert.equal(stockQuery.status, 200);
    assert.equal(stockQuery.data.stage, 'answered');
    assert.match(stockQuery.data.spokenReply, /3/);

    // WORKFLOW 1 — CREDIT SALE:
    // "Ramesh ku 2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar."
    const wf1Interpret = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Ramesh ku 2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar.',
      preferredLanguage: 'tanglish',
    });
    assert.equal(wf1Interpret.data.stage, 'confirm');
    assert.equal(wf1Interpret.data.preview.customerName, 'Ramesh');
    assert.equal(wf1Interpret.data.preview.totalRupees, 300);
    assert.equal(wf1Interpret.data.preview.paidRupees, 100);
    assert.equal(wf1Interpret.data.preview.pendingRupees, 200);
    assert.equal(wf1Interpret.data.preview.items.length, 2);

    const wf1Exec = await ctx.api('/api/voice/execute', 'POST', {
      type: 'sale',
      preview: wf1Interpret.data.preview,
      language: wf1Interpret.data.language,
      idempotencyKey: 'wf1-test-key',
      signature: wf1Interpret.data.signature,
    });
    assert.equal(wf1Exec.status, 200);
    assert.equal(wf1Exec.data.executed, true);
    assert.match(wf1Exec.data.spokenReply, /200/);

    // Verify Rice stock dropped 42 -> 40 and Oil dropped 3 -> 2
    const invAfterWf1 = await ctx.api('/api/inventory');
    const riceAfter = invAfterWf1.data.products.find((p) => p.name === 'Rice');
    const oilAfter = invAfterWf1.data.products.find((p) => p.name === 'Cooking Oil');
    assert.equal(riceAfter.stockQty, 40);
    assert.equal(oilAfter.stockQty, 2);

    // Verify duplicate idempotency key is blocked safely
    const wf1Dup = await ctx.api('/api/voice/execute', 'POST', {
      type: 'sale',
      preview: wf1Interpret.data.preview,
      language: wf1Interpret.data.language,
      idempotencyKey: 'wf1-test-key',
    });
    assert.equal(wf1Dup.data.executed, false);

    // WORKFLOW 2 — PAYMENT RECEIVED:
    // "Ramesh innaiku 100 rupees kuduthaar."
    const wf2Interpret = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Ramesh innaiku 100 rupees kuduthaar.',
      preferredLanguage: 'tanglish',
    });
    assert.equal(wf2Interpret.data.stage, 'confirm');
    assert.equal(wf2Interpret.data.preview.type, 'payment_received');
    assert.equal(wf2Interpret.data.preview.previousBalanceRupees, 200);
    assert.equal(wf2Interpret.data.preview.amountRupees, 100);
    assert.equal(wf2Interpret.data.preview.newBalanceRupees, 100);

    const wf2Exec = await ctx.api('/api/voice/execute', 'POST', {
      type: 'payment_received',
      preview: wf2Interpret.data.preview,
      language: wf2Interpret.data.language,
      idempotencyKey: 'wf2-test-key',
      signature: wf2Interpret.data.signature,
    });
    assert.equal(wf2Exec.data.executed, true);
    assert.match(wf2Exec.data.spokenReply, /100/);

    // WORKFLOW 3 — BUSINESS QUESTION:
    // "Yaaru innum kadan kudukkala?"
    const wf3 = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Yaaru innum kadan kudukkala?',
      preferredLanguage: 'tanglish',
    });
    assert.equal(wf3.data.stage, 'answered');
    const debtors = wf3.data.queryData.debtors;
    assert.ok(debtors.length >= 4);
    assert.equal(debtors[0].name, 'Suresh');
    assert.equal(debtors[0].outstandingBalanceRupees, 850);
    // Verify descending sort order
    for (let i = 1; i < debtors.length; i += 1) {
      assert.ok(debtors[i - 1].outstandingBalanceRupees >= debtors[i].outstandingBalanceRupees);
    }

    // CONVERSATIONAL SHOP INTELLIGENCE (Multi-turn grounded in SQLite)
    const conv1 = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Innikki sales evlo?',
      preferredLanguage: 'tanglish',
      sessionId: 'conv-session-1',
    });
    assert.equal(conv1.data.stage, 'answered');
    assert.ok(conv1.data.queryData.stats.todaySalesPaise > 0);

    const conv2 = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Yesterday vida adhigama?',
      preferredLanguage: 'tanglish',
      sessionId: 'conv-session-1',
    });
    assert.equal(conv2.data.stage, 'answered');
    assert.equal(conv2.data.queryData.metric, 'compare_yesterday');

    const conv3 = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Highest selling item enna?',
      preferredLanguage: 'tanglish',
      sessionId: 'conv-session-1',
    });
    assert.equal(conv3.data.stage, 'answered');
    assert.match(conv3.data.spokenReply, /Rice/i);
  } finally {
    await ctx.close();
  }
});

test('Multilingual payment commands (Tamil, Hindi, Hinglish, English) and regional numbers', async () => {
  const ctx = await createTestServer();
  try {
    // First give Ramesh 300 credit manually so he has pending balance
    await ctx.api('/api/sales', 'POST', {
      customerId: 'cust-ramesh',
      items: [{ productId: 'prod-rice', quantity: 5 }],
      paidRupees: 0,
    });

    const cases = [
      { lang: 'ta', text: 'ரமேஷ் கிட்ட இருந்து 100 ரூபாய் வாங்கினேன்.', expectedAmt: 100 },
      { lang: 'hi', text: 'रमेश से 100 रुपये मिले।', expectedAmt: 100 },
      { lang: 'en', text: 'Received 100 rupees from Ramesh.', expectedAmt: 100 },
      { lang: 'hinglish', text: 'Ramesh ne do sau rupaye diye', expectedAmt: 200 },
    ];

    for (const c of cases) {
      const res = await ctx.api('/api/voice/interpret', 'POST', {
        transcript: c.text,
        preferredLanguage: 'auto',
      });
      assert.equal(res.data.stage, 'confirm', `Failed stage for: ${c.text}`);
      assert.equal(res.data.preview.type, 'payment_received', `Failed type for: ${c.text}`);
      assert.equal(res.data.preview.customerName, 'Ramesh');
      assert.equal(res.data.preview.amountRupees, c.expectedAmt);
    }
  } finally {
    await ctx.close();
  }
});

test('Trust Engine: unclear speech, missing qty, unknown customer guard, high amount alert, and Undo reversal', async () => {
  const ctx = await createTestServer();
  try {
    // 1. Unclear speech
    const unclear = await ctx.api('/api/voice/interpret', 'POST', { transcript: 'hmm' });
    assert.equal(unclear.data.stage, 'clarify');

    // 2. Missing quantity
    const missingQty = await ctx.api('/api/voice/interpret', 'POST', { transcript: 'Ramesh ku arisi kudu' });
    assert.equal(missingQty.data.stage, 'clarify');
    assert.match(missingQty.data.spokenReply, /Rice/i);

    // 3. Unknown customer cannot be silently created
    const unknownCust = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Arjun ku 2 kg arisi 100 rupees paid',
    });
    assert.equal(unknownCust.data.stage, 'confirm');
    assert.equal(unknownCust.data.preview.isNewCustomer, true);
    assert.ok(unknownCust.data.warnings.some((w) => w.code === 'new_customer_required'));

    const rejectedSilentCreate = await ctx.api('/api/voice/execute', 'POST', {
      type: 'sale',
      preview: unknownCust.data.preview, // createCustomer is false
      language: 'en',
      idempotencyKey: 'reject-silent-cust',
    });
    assert.equal(rejectedSilentCreate.status, 400);

    // Approve new customer explicitly and mark payment confirmed
    const approvedCreate = await ctx.api('/api/voice/execute', 'POST', {
      type: 'sale',
      preview: { ...unknownCust.data.preview, createCustomer: true, paymentConfirmed: true },
      language: 'en',
      idempotencyKey: 'approve-new-cust',
    });
    assert.equal(approvedCreate.status, 200);
    assert.equal(approvedCreate.data.executed, true);

    // 4. Undo reverses the sale, restores Rice stock 42->40->42, removes Arjun's pending balance
    const undoInterpret = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Delete last entry',
    });
    assert.equal(undoInterpret.data.stage, 'confirm');
    assert.equal(undoInterpret.data.preview.type, 'undo');

    const undoExec = await ctx.api('/api/voice/execute', 'POST', {
      type: 'undo',
      preview: undoInterpret.data.preview,
      language: 'en',
      idempotencyKey: 'undo-key-1',
    });
    assert.equal(undoExec.status, 200);
    assert.equal(undoExec.data.executed, true);

    const invAfterUndo = await ctx.api('/api/inventory');
    assert.equal(invAfterUndo.data.products.find((p) => p.name === 'Rice').stockQty, 42);
    const arjunAfterUndo = (await ctx.api('/api/customers')).data.customers.find((c) => c.name === 'Arjun');
    assert.equal(arjunAfterUndo.outstandingBalanceRupees, 0);

    // 5. High-amount threshold alert (>= ₹5,000)
    const highAmt = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Electricity expense 6500 rupees',
    });
    assert.equal(highAmt.data.stage, 'confirm');
    assert.ok(highAmt.data.warnings.some((w) => w.code === 'high_amount'));
  } finally {
    await ctx.close();
  }
});

test('Custom product aliases, expenses, supplier purchase, and smart reorder estimates', async () => {
  const ctx = await createTestServer();
  try {
    // Teach custom alias "samba" -> Rice
    const aliasRes = await ctx.api('/api/inventory/aliases', 'POST', {
      productId: 'prod-rice',
      alias: 'samba',
      language: 'tanglish',
    });
    assert.equal(aliasRes.status, 201);

    const voiceAlias = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Ramesh ku 2 kg samba',
      preferredLanguage: 'tanglish',
    });
    assert.equal(voiceAlias.data.stage, 'confirm');
    assert.equal(voiceAlias.data.preview.items[0].productName, 'Rice');
    assert.equal(voiceAlias.data.preview.totalRupees, 120);

    // Expense voice entry
    const expInt = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Transport kharcha 250 rupaye',
      preferredLanguage: 'hinglish',
    });
    assert.equal(expInt.data.stage, 'confirm');
    assert.equal(expInt.data.preview.type, 'expense');
    assert.equal(expInt.data.preview.category, 'Transport');
    assert.equal(expInt.data.preview.amountRupees, 250);

    // Reports & Smart Reorder
    const rep = await ctx.api('/api/reports?period=weekly');
    assert.equal(rep.status, 200);
    assert.ok(rep.data.totals.salesRupees > 0);
    assert.ok(Array.isArray(rep.data.reorderSuggestions));
    assert.ok(rep.data.reorderSuggestions.length > 0);
    assert.equal(rep.data.reorderSuggestions[0].isEstimate, true);

    // Tamil & Hindi product sale extraction (with Unicode combining marks preserved)
    const taSale = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'ரமேஷ் 2 கிலோ அரிசி, 1 எண்ணெய்',
      preferredLanguage: 'ta',
    });
    assert.equal(taSale.data.stage, 'confirm');
    assert.equal(taSale.data.preview.customerName, 'Ramesh');
    assert.equal(taSale.data.preview.items.length, 2);
    assert.equal(taSale.data.preview.totalRupees, 300);

    const hiSale = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'रमेश को 2 किलो चावल, 1 तेल',
      preferredLanguage: 'hi',
    });
    assert.equal(hiSale.data.stage, 'confirm');
    assert.equal(hiSale.data.preview.customerName, 'Ramesh');
    assert.equal(hiSale.data.preview.items.length, 2);
    assert.equal(hiSale.data.preview.totalRupees, 300);

    // Insufficient stock guard
    const shortStock = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Ramesh ku 25 oil packet',
      preferredLanguage: 'tanglish',
    });
    assert.equal(shortStock.data.stage, 'confirm');
    assert.ok(shortStock.data.warnings.some((w) => w.code === 'insufficient_stock'));
    const shortReject = await ctx.api('/api/voice/execute', 'POST', {
      type: 'sale',
      preview: shortStock.data.preview,
      language: 'tanglish',
      idempotencyKey: 'short-stock-test',
    });
    assert.equal(shortReject.status, 400);
  } finally {
    await ctx.close();
  }
});

test('Natural everyday Tamil and Tanglish utterances, pronouns, honorifics, fractions, and account credit', async () => {
  const ctx = await createTestServer();
  try {
    // 1. "enaku 1 thuvaikira soap venum" -> Tanglish walk-in sale, unconfirmed payment until explicitly selected!
    const soapRes = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'enaku 1 thuvaikira soap venum',
      preferredLanguage: 'auto',
    });
    assert.equal(soapRes.data.language, 'tanglish');
    assert.equal(soapRes.data.stage, 'confirm');
    assert.equal(soapRes.data.preview.customerName, 'Walk-in Customer');
    assert.equal(soapRes.data.preview.items[0].productName, 'Detergent Soap');
    assert.equal(soapRes.data.preview.items[0].quantity, 1);
    assert.equal(soapRes.data.preview.totalRupees, 26);
    assert.equal(soapRes.data.preview.paymentConfirmed, false);

    // Executing an unconfirmed payment sale must be blocked by Trust Engine
    const blockedUnpaid = await ctx.api('/api/voice/execute', 'POST', {
      type: 'sale',
      preview: soapRes.data.preview,
      language: 'tanglish',
      idempotencyKey: 'blocked-unconfirmed-pay',
    });
    assert.equal(blockedUnpaid.status, 400);

    // Change / balance to return calculation when customer hands ₹500 for ₹120 rice bill
    const changeRes = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Ramesh ku 2 kg arisi, 500 rupees kuduthaar',
      preferredLanguage: 'tanglish',
    });
    assert.equal(changeRes.data.stage, 'confirm');
    assert.equal(changeRes.data.preview.paymentConfirmed, true);
    assert.equal(changeRes.data.preview.totalRupees, 120);
    assert.equal(changeRes.data.preview.tenderedRupees, 500);
    assert.equal(changeRes.data.preview.paidRupees, 120);
    assert.equal(changeRes.data.preview.pendingRupees, 0);
    assert.equal(changeRes.data.preview.changeToReturnRupees, 380);

    // 2. Honorific + fraction + credit phrase: "Ramesh anna ku arai kg thuvaram paruppu account la ezhuthiko"
    const creditSale = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Ramesh anna ku arai kg thuvaram paruppu account la ezhuthiko',
      preferredLanguage: 'auto',
    });
    assert.equal(creditSale.data.language, 'tanglish');
    assert.equal(creditSale.data.stage, 'confirm');
    assert.equal(creditSale.data.preview.customerName, 'Ramesh');
    assert.equal(creditSale.data.preview.items[0].productName, 'Toor Dal');
    assert.equal(creditSale.data.preview.items[0].quantity, 0.5);
    assert.equal(creditSale.data.preview.totalRupees, 72.5);
    assert.equal(creditSale.data.preview.paidRupees, 0);
    assert.equal(creditSale.data.preview.pendingRupees, 72.5);

    // 3. Honorific payment: "Lakshmi akka 200 rooba kuduthanga"
    const lakshmiPay = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Lakshmi akka 200 rooba kuduthanga',
      preferredLanguage: 'auto',
    });
    assert.equal(lakshmiPay.data.language, 'tanglish');
    assert.equal(lakshmiPay.data.stage, 'confirm');
    assert.equal(lakshmiPay.data.preview.type, 'payment_received');
    assert.equal(lakshmiPay.data.preview.customerName, 'Lakshmi');
    assert.equal(lakshmiPay.data.preview.amountRupees, 200);

    // 4. Natural stock query: "Ennai irukkaa kadai la?"
    const oilQuery = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Ennai irukkaa kadai la?',
      preferredLanguage: 'auto',
    });
    assert.equal(oilQuery.data.language, 'tanglish');
    assert.equal(oilQuery.data.stage, 'answered');
    assert.match(oilQuery.data.spokenReply, /Cooking Oil/i);

    // 5. Natural comparison & Tamil script fractions
    const compareRes = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Netthu vida innaikku viyaabaaram jaasthiyaa?',
      preferredLanguage: 'auto',
    });
    assert.equal(compareRes.data.stage, 'answered');
    assert.equal(compareRes.data.queryData.metric, 'compare_yesterday');

    const taFraction = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'ரமேஷ் அரை கிலோ சர்க்கரை',
      preferredLanguage: 'ta',
    });
    assert.equal(taFraction.data.stage, 'confirm');
    assert.equal(taFraction.data.preview.customerName, 'Ramesh');
    assert.equal(taFraction.data.preview.items[0].productName, 'Sugar');
    assert.equal(taFraction.data.preview.items[0].quantity, 0.5);
    assert.equal(taFraction.data.preview.totalRupees, 23);

    // 6. Natural Tanglish expense & undo
    const expRes = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Current bill 600 rooba kattinen',
      preferredLanguage: 'auto',
    });
    assert.equal(expRes.data.stage, 'confirm');
    assert.equal(expRes.data.preview.type, 'expense');
    assert.equal(expRes.data.preview.category, 'Electricity');
    assert.equal(expRes.data.preview.amountRupees, 600);
  } finally {
    await ctx.close();
  }
});

test('Business-type switching (Vegetables & Fruits), gram-to-kg conversion, and bulk price upload by weight', async () => {
  const ctx = await createTestServer();
  try {
    // Switch shop to Vegetables & Fruits during onboarding completion
    const shopRes = await ctx.api('/api/shop', 'PUT', {
      businessType: 'Vegetables & Fruits',
      onboardingCompleted: true,
      applyPresetCatalog: true,
    });
    assert.equal(shopRes.status, 200);
    assert.equal(shopRes.data.businessType, 'Vegetables & Fruits');

    const inv = await ctx.api('/api/inventory');
    assert.ok(inv.data.products.some((p) => p.name === 'Tomato'));
    assert.ok(inv.data.products.some((p) => p.name === 'Onion'));

    // Gram-to-kg conversion: "Ramesh ku 250 gram thakkali, 500 g vengayam, 100 rupees kuduthaar"
    // Tomato = ₹40/kg -> 0.25 kg = ₹10; Onion = ₹45/kg -> 0.5 kg = ₹22.50 -> Total ₹32.50 -> Change ₹67.50
    const vegSale = await ctx.api('/api/voice/interpret', 'POST', {
      transcript: 'Ramesh ku 250 gram thakkali, 500 g vengayam, 100 rupees kuduthaar',
      preferredLanguage: 'tanglish',
    });
    assert.equal(vegSale.data.stage, 'confirm');
    assert.equal(vegSale.data.preview.totalRupees, 32.5);
    assert.equal(vegSale.data.preview.tenderedRupees, 100);
    assert.equal(vegSale.data.preview.changeToReturnRupees, 67.5);

    // Owner bulk-uploads selling price per 500g
    const bulkRes = await ctx.api('/api/inventory/bulk', 'POST', {
      items: [
        { id: 'prod-tomato', name: 'Tomato', unit: '500g', sellingPriceRupees: 25, purchasePriceRupees: 15, stockQty: 40 },
      ],
    });
    assert.equal(bulkRes.status, 200);
    const updatedTomato = bulkRes.data.products.find((p) => p.id === 'prod-tomato');
    assert.equal(updatedTomato.unit, '500g');
    assert.equal(updatedTomato.sellingPriceRupees, 25);
  } finally {
    await ctx.close();
  }
});

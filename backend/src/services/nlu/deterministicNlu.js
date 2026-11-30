import { normalizeText } from '../../utils/ids.js';
import { extractMoneyMentions, replaceNumberWords } from './numbers.js';

const UNIT_PATTERN = '(?:kg|kilo|kilos|kilogram|kilograms|g|gm|grams|gram|litre|liter|litres|liters|l|ml|packet|packets|pkt|pkts|piece|pieces|pcs|bar|bars|bottle|bottles|box|boxes|tin|tins|dozen|bunch|bunches|cup|cups|glass|meter|meters|roll|rolls|கிலோ|கிராம்|பாக்கெட்|லிட்டர்|பார்|கட்டு|டஜன்|किलो|ग्राम|पैकेट|लीटर|दर्जन)';

const CONFIRM_YES_RE = /^(?:yes|yeah|yep|confirm|save|ok|okay|done|aama|aamam|seri|sari|haan|haan ji|ji|theek hai|kardo|save pannu|ஆமா|ஆமாம்|சரி|சேமி|हाँ|जी|ठीक है)$/i;
const CONFIRM_NO_RE = /^(?:no|nope|cancel|stop|dont|don't|venda|vendam|illa|illai|nahi|nahin|mat|ruko|ரத்து|வேண்டாம்|இல்லை|नहीं|रद्द)$/i;

const UNDO_RE = /(?:^|[\s,.;?!।])(?:undo|delete last|remove last|cancel last|reverse last|last entry delete|last transaction cancel|kadasila potta|last bill cancel|ippo potta entry delete|thappaa pottuten|thappu|galti|pichla delete|கடைசியா.*(?:நீக்கு|ரத்து)|கடைசி.*(?:நீக்கு|ரத்து)|தப்பா போட்டேன்|पिछला.*(?:हटा|रद्द))(?=$|[\s,.;?!।])/i;

const CREDIT_QUERY_RE = /(?:^|[\s,.;?!।])(?:kadan|udhar|udhari|baaki|baki|owe|owes|pending credit|credit list|kudukkala|kodukkala|vechirukkaanga|yaaru.*kadan|yaar yaar.*kadan|kaun.*udhar|who.*owes|who.*credit|கடன்|உதார்|பாக்கி|உதாரி|उधार|बाकी)(?=$|[\s,.;?!।])/i;

const STOCK_QUERY_RE = /(?:^|[\s,.;?!।])(?:stock|inventory|available|evlo irukku|evalo irukku|ethana irukku|ethana packet|irukkaa|irukkudha|kidaikkuma|kitna bacha|kitna hai|low stock|out of stock|shortage|reorder|இருப்பு|ஸ்டாக்|எவ்வளவு இருக்கு|இருக்கா|स्टॉक|कितना बचा)(?=$|[\s,.;?!।])/i;

const REPORT_QUERY_RE = /(?:^|[\s,.;?!।])(?:sales|bikri|revenue|profit|laabam|labam|labh|munafa|income|expense|expenses|kharcha|selavu|yesterday|nethu|netthu|kal|today|innikki|innaiku|innaikku|aaj|week|weekly|month|monthly|highest selling|best selling|top selling|top product|adhigama|adhigama pona|seekiram vikkura|viyaabaaram|vyabaram|vasool|collection|jaasthi|jaasthiya|jaasthiyaa|zyada|kam|kammiya|report|summary|விற்பனை|வியாபாரம்|லாபம்|செலவு|வசூல்|எவ்வளவு|बिक्री|मुनाफा|खर्च|रिपोर्ट)(?=$|[\s,.;?!।])/i;

const EXPENSE_HINT_RE = /(?:^|[\s,.;?!।])(?:expense|expenses|kharcha|selavu|rent|vaadagai|kiraya|electricity|current bill|eb bill|bijli|transport|auto selavu|auto|freight|diesel|petrol|salary|kooli|coolie|maintenance|வாடகை|கரண்ட்|மின்சாரம்|செலவு|கூலி|खर्च|किराया|बिजली)(?=$|[\s,.;?!।])/i;

const PURCHASE_HINT_RE = /(?:^|[\s,.;?!।])(?:purchase|purchased|restock|stock in|maal aaya|bought from|supplier|wholesale|விற்பனையாளர்|கொள்முதல்|खरीद|सप्लायर)(?=$|[\s,.;?!।])/i;

const PAYMENT_VERB_RE = /(?:^|[\s,.;?!।])(?:kuduthaar|kuduthar|kudutha|kuduthen|kuduthanga|koduthaar|thandhaar|thandhaanga|vanginen|vaanginen|vaangunen|mila|mile|mili|received|paid|gave|collected|kattinen|katnen|diya|diye|returned|waapas|வாங்கினேன்|வாங்கினோம்|கொடுத்தார்|கொடுத்தாங்க|தந்தார்|கட்டினேன்|मिले|मिला|दिया|दिए)(?=$|[\s,.;?!।])/i;

const PARTIAL_MARKER_RE = /(?:^|[\s,.;?!।])(?:mattum|only|sirf|bas|paid|gave|diya|diye|kuduthaar|kuduthar|kudutha|kuduthanga|thandhaar|thandhaanga|received|மட்டும்|सिर्फ)(?=$|[\s,.;?!।])/i;
const FULL_CREDIT_MARKER_RE = /(?:^|[\s,.;?!।])(?:credit|udhar|udhari|kadan|on account|account la|kanakku|kanakkula|ezhuthiko|eluthiko|ezhudhu|ezhudhunga|later|aprom tharen|baaki|baki|paid 0|nothing paid|கடன்|கணக்கு|எழுதுங்க|உதார்|उधार)(?=$|[\s,.;?!।])/i;

const SALE_INTENT_VERBS_RE = /(?:^|[\s,.;?!।])(?:sale|sell|sold|venum|vendum|kudu|kudunga|kodunga|thaanga|thanga|thaa|podu|podunga|pottu|eduthuko|vaangiko|de do|give|bill|வேண்டும்|வேணும்|கொடுங்க|தாங்க|போடுங்க)(?=$|[\s,.;?!।])/i;

const FULL_PAID_MARKER_RE = /(?:^|[\s,.;?!।])(?:full paid|paid full|paid in full|by cash|in cash|by upi|upi paid|gpay|phonepe|paytm|cash paid|settled|full cash|முழு பணம்|ரொக்கம்|नकद|पूरा दिया)(?=$|[\s,.;?!।])/i;

const SCRIPT_NAME_ALIASES = {
  'ரமேஷ்': 'ramesh',
  'रमेश': 'ramesh',
  'சுரேஷ்': 'suresh',
  'सुरेश': 'suresh',
  'லக்ஷ்மி': 'lakshmi',
  'லட்சுமி': 'lakshmi',
  'लक्ष्मी': 'lakshmi',
  'முருகன்': 'murugan',
  'मुरुगन': 'murugan',
  'பிரியா': 'priya',
  'प्रिया': 'priya',
};

const CUSTOMER_STOPWORDS = new Set([
  'today', 'yesterday', 'innikki', 'innaiku', 'innaikku', 'aaj', 'kal', 'nethu', 'netthu',
  'received', 'paid', 'sale', 'sell', 'sold', 'add', 'buy', 'bought', 'expense', 'rent',
  'electricity', 'transport', 'stock', 'who', 'yaaru', 'yaru', 'kaun', 'what', 'how',
  'please', 'cash', 'customer', 'walk', 'walkin', 'rice', 'arisi', 'oil', 'ennai',
  'milk', 'paal', 'sugar', 'sarkarai', 'salt', 'uppu', 'dal', 'paruppu', 'tea', 'soap',
  // Tamil & Tanglish pronouns / common shop words (never a customer name!)
  'enaku', 'enakku', 'enakkum', 'naan', 'naa', 'namakku', 'unga', 'ungaluku', 'avaru',
  'avar', 'avaruku', 'ivaru', 'ivar', 'indha', 'andha', 'idhu', 'adhu', 'namma',
  'kadai', 'kada', 'account', 'kanakku', 'venum', 'vendum', 'kudu', 'kudunga',
  'thaanga', 'podu', 'podunga', 'thuvaikira', 'thuvaikkira', 'mujhe', 'bhaiya',
  'எனக்கு', 'நான்', 'நமக்கு', 'கடை', 'உங்களுக்கு', 'मुझे',
]);

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildProductLookup(products, aliases) {
  const entries = [];
  const productById = new Map(products.map((p) => [p.id, p]));

  for (const p of products) {
    entries.push({ term: normalizeText(p.name), product: p });
  }
  for (const a of aliases) {
    const product = productById.get(a.product_id);
    if (product && a.normalized_alias) {
      entries.push({ term: a.normalized_alias, product });
    }
  }

  entries.sort((a, b) => b.term.length - a.term.length);
  return entries;
}

function extractCustomerCandidate(rawText, convertedText, customers) {
  let normText = normalizeText(rawText);
  for (const [scriptName, latinName] of Object.entries(SCRIPT_NAME_ALIASES)) {
    if (normText.includes(scriptName)) {
      normText = `${normText} ${latinName}`;
    }
  }
  // Strip honorifics cleanly for customer matching ("Ramesh anna", "Lakshmi akka")
  const normWithoutHonorifics = normText
    .replace(/\b(?:anna|akka|annachi|sir|madam|ji|bhai|amma|appa|chechi|uncle|aunty)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Exact/known customer match
  const sortedCustomers = [...customers].sort((a, b) => b.name.length - a.name.length);
  for (const c of sortedCustomers) {
    const normName = normalizeText(c.name);
    if (!normName) continue;
    const re = new RegExp(`(?:^|\\s)${escapeRegex(normName)}(?:\\s|$)`, 'i');
    if (re.test(normText) || re.test(normWithoutHonorifics)) {
      return { customer: c, customerName: c.name, isKnown: true };
    }
  }

  // 2. Pattern-based unknown customer extraction
  const patterns = [
    /^([A-Za-z\u0B80-\u0BFF\u0900-\u097F]{2,24})\s+(?:(?:anna|akka|sir|bhai|ji)\s+)?(?:ku|kku|ukku|ko|kitta|se|ne|account|kanakku|innaiku|innikki|innaikku|aaj|கிட்ட|க்கு|से|ने|को)\b/i,
    /\b(?:from|to|for)\s+([A-Z][a-zA-Z]{1,20})\b/,
    /^([A-Za-z\u0B80-\u0BFF\u0900-\u097F]{2,24})\s+(?:(?:anna|akka|sir|bhai|ji)\s+)?(?:gave|paid|kuduthaar|kuduthar|kudutha|kuduthanga|thandhaar|thandhaanga|diya|diye)\b/i,
  ];

  for (const re of patterns) {
    const m = convertedText.match(re) || rawText.match(re);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (!CUSTOMER_STOPWORDS.has(candidate.toLowerCase())) {
        return {
          customer: null,
          customerName: candidate.charAt(0).toUpperCase() + candidate.slice(1),
          isKnown: false,
        };
      }
    }
  }

  return { customer: null, customerName: null, isKnown: false };
}

function extractSupplierCandidate(rawText, suppliers) {
  const normText = normalizeText(rawText);
  for (const s of suppliers) {
    const norm = normalizeText(s.name);
    if (norm && normText.includes(norm)) {
      return { supplier: s, supplierName: s.name, isKnown: true };
    }
    const firstWord = norm.split(' ')[0];
    if (firstWord && firstWord.length >= 4 && new RegExp(`\\b${escapeRegex(firstWord)}\\b`, 'i').test(normText)) {
      return { supplier: s, supplierName: s.name, isKnown: true };
    }
  }
  return { supplier: null, supplierName: null, isKnown: false };
}

function parseUnitToBase(unitStr) {
  const u = String(unitStr || '').trim().toLowerCase();
  if (!u) return null;
  if (/^(?:kg|kilo|kilos|kilogram|kilograms|கிலோ|किलो)$/.test(u)) return { dim: 'weight', gramsOrMl: 1000 };
  if (u === '500g') return { dim: 'weight', gramsOrMl: 500 };
  if (u === '250g') return { dim: 'weight', gramsOrMl: 250 };
  if (u === '100g') return { dim: 'weight', gramsOrMl: 100 };
  if (/^(?:g|gm|gram|grams|கிராம்|ग्राम)$/.test(u)) return { dim: 'weight', gramsOrMl: 1 };
  if (/^(?:litre|liter|litres|liters|l|லிட்டர்|लीटर)$/.test(u)) return { dim: 'volume', gramsOrMl: 1000 };
  if (u === '500ml') return { dim: 'volume', gramsOrMl: 500 };
  if (u === '250ml') return { dim: 'volume', gramsOrMl: 250 };
  if (/^(?:ml)$/.test(u)) return { dim: 'volume', gramsOrMl: 1 };
  return null;
}

function convertSpokenQtyToProductUnit(qty, spokenUnit, productUnit) {
  const from = parseUnitToBase(spokenUnit);
  const to = parseUnitToBase(productUnit);
  if (from && to && from.dim === to.dim) {
    return Number(((qty * from.gramsOrMl) / to.gramsOrMl).toFixed(3));
  }
  return qty;
}

function extractLineItems(convertedText, productEntries) {
  const items = [];
  const usedRanges = [];
  const lower = convertedText.toLowerCase();

  for (const entry of productEntries) {
    const escapedTerm = escapeRegex(entry.term);
    const reBefore = new RegExp(
      `(\\d+(?:\\.\\d+)?)\\s*(?:(${UNIT_PATTERN})\\s+)?${escapedTerm}(?=\\s|,|\\.|।|$)`,
      'gi'
    );
    const reAfter = new RegExp(
      `(?:^|\\s|,)${escapedTerm}\\s+(\\d+(?:\\.\\d+)?)(?:\\s*(${UNIT_PATTERN}))?(?=\\s|,|\\.|।|$)`,
      'gi'
    );

    const tryMatch = (regex) => {
      let m;
      while ((m = regex.exec(lower)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        const overlaps = usedRanges.some(([s, e]) => !(end <= s || start >= e));
        if (overlaps) continue;
        const rawQty = Number(m[1]);
        const spokenUnit = m[2] || '';
        if (!Number.isFinite(rawQty) || rawQty <= 0) continue;
        const finalQty = convertSpokenQtyToProductUnit(rawQty, spokenUnit, entry.product.unit);
        usedRanges.push([start, end]);
        items.push({
          productId: entry.product.id,
          productName: entry.product.name,
          unit: entry.product.unit,
          quantity: finalQty,
          matchedTerm: entry.term,
        });
      }
    };

    tryMatch(reBefore);
    tryMatch(reAfter);
  }

  const mentionedWithoutQty = [];
  for (const entry of productEntries) {
    const escapedTerm = escapeRegex(entry.term);
    const reBare = new RegExp(`(?:^|\\s|,)${escapedTerm}(?=\\s|,|\\.|।|$)`, 'gi');
    let m;
    while ((m = reBare.exec(lower)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const overlaps = usedRanges.some(([s, e]) => !(end <= s || start >= e));
      if (!overlaps && !items.some((i) => i.productId === entry.product.id) && !mentionedWithoutQty.some((p) => p.id === entry.product.id)) {
        mentionedWithoutQty.push(entry.product);
      }
    }
  }

  return { items, mentionedWithoutQty };
}

function classifyExpenseCategory(text) {
  const lower = text.toLowerCase();
  if (/(?:^|[\s,])(?:rent|vaadagai|kiraya|வாடகை|किराया)(?=$|[\s,])/i.test(lower)) return 'Rent';
  if (/(?:^|[\s,])(?:electricity|current|eb|power|bijli|கரண்ட்|மின்சாரம்|बिजली)(?=$|[\s,])/i.test(lower)) return 'Electricity';
  if (/(?:^|[\s,])(?:transport|auto|freight|delivery|petrol|diesel|tempo|van)(?=$|[\s,])/i.test(lower)) return 'Transport';
  if (/(?:^|[\s,])(?:purchase|supplies|packaging|bags)(?=$|[\s,])/i.test(lower)) return 'Purchases';
  return 'Other';
}

function detectReportQueryType(text, context) {
  const lower = text.toLowerCase();

  if (/(?:highest|best|top)\s*(?:selling|sold|item|product)|adhigama\s*(?:vikkudhu|pona)|seekiram\s*vikkura|sabse\s*zyada\s*(?:bika|bikta)|எது அதிகம்/i.test(lower)) {
    return { metric: 'best_selling', period: /\bweek|7 days\b/i.test(lower) ? 'weekly' : 'today' };
  }
  if (/(?:yesterday|nethu|netthu|kal)\b/i.test(lower) && /(?:vida|adhigama|jaasthi|jaasthiya|jaasthiyaa|kammi|kammiya|compare|zyada|se|than|more|less)/i.test(lower)) {
    return { metric: 'compare_yesterday', period: 'today' };
  }
  if (/(?:profit|laabam|labam|labh|munafa|margin|லாபம்|मुनाफा)/i.test(lower)) {
    return {
      metric: 'profit',
      period: /\bmonth|monthly\b/i.test(lower) ? 'monthly' : /\bweek|weekly\b/i.test(lower) ? 'weekly' : 'today',
    };
  }
  if (/(?:expense|expenses|kharcha|selavu|செலவு|खर्च)/i.test(lower)) {
    return {
      metric: 'expenses',
      period: /\bmonth|monthly\b/i.test(lower) ? 'monthly' : /\bweek|weekly\b/i.test(lower) ? 'weekly' : 'today',
    };
  }
  if (/(?:collected|collection|vasool|cash in|வசூல்)/i.test(lower)) {
    return { metric: 'collected', period: 'today' };
  }
  if (/\b(?:month|monthly)\b/i.test(lower)) {
    return { metric: 'summary', period: 'monthly' };
  }
  if (/\b(?:week|weekly)\b/i.test(lower)) {
    return { metric: 'summary', period: 'weekly' };
  }
  if (/\b(?:yesterday|nethu|netthu)\b/i.test(lower)) {
    return { metric: 'sales', period: 'yesterday' };
  }
  if (context?.last_intent === 'report_query' && /(?:what about|and|how about|adhigama|jaasthi|kammi|profit)/i.test(lower)) {
    return { metric: 'compare_yesterday', period: 'today' };
  }
  return { metric: 'sales', period: 'today' };
}

export function extractDeterministicIntent({
  transcript,
  language,
  customers = [],
  products = [],
  aliases = [],
  suppliers = [],
  context = null,
}) {
  const raw = String(transcript || '').trim();
  if (!raw || raw.length < 2) {
    return {
      intent: 'unclear',
      confidence: 0.1,
      language,
      transcript: raw,
      clarificationNeeded: true,
      clarificationReason: 'empty_or_too_short',
    };
  }

  if (CONFIRM_YES_RE.test(raw)) {
    return { intent: 'confirm_yes', confidence: 0.98, language, transcript: raw };
  }
  if (CONFIRM_NO_RE.test(raw)) {
    return { intent: 'confirm_no', confidence: 0.98, language, transcript: raw };
  }

  if (UNDO_RE.test(raw)) {
    return {
      intent: 'undo',
      confidence: 0.94,
      language,
      transcript: raw,
    };
  }

  const converted = replaceNumberWords(raw);
  const productEntries = buildProductLookup(products, aliases);
  const { items, mentionedWithoutQty } = extractLineItems(converted, productEntries);
  const customerMatch = extractCustomerCandidate(raw, converted, customers);
  const supplierMatch = extractSupplierCandidate(raw, suppliers);
  const moneyMentions = extractMoneyMentions(converted);

  const partialAfterNumberMatch = converted.match(
    /(\d+(?:\.\d{1,2})?)\s*(?:rupees?|rs\.?|roobai|rooba|rubaai|ruba|rupaye|ரூபாய்|ரூபா|रुपये)?\s*(?:mattum|only|sirf|bas)\s*(?:kuduthaar|kuduthar|kudutha|kuduthanga|thandhaar|thandhaanga|paid|gave|diya|diye|received)?/i
  );

  // 1. Stock query (handle both "Oil packet stock evlo irukku?" and "Ennai irukkaa kadai la?")
  if (STOCK_QUERY_RE.test(raw) && !PAYMENT_VERB_RE.test(raw) && items.length === 0) {
    return {
      intent: 'stock_query',
      confidence: 0.93,
      language,
      transcript: raw,
      productId: mentionedWithoutQty[0]?.id || null,
      productName: mentionedWithoutQty[0]?.name || null,
      queryAllLowStock: mentionedWithoutQty.length === 0,
    };
  }

  // 2. Credit query
  if (CREDIT_QUERY_RE.test(raw) && items.length === 0 && moneyMentions.length === 0) {
    return {
      intent: 'credit_query',
      confidence: 0.95,
      language,
      transcript: raw,
      customerId: customerMatch.customer?.id || null,
      customerName: customerMatch.customerName,
    };
  }

  // 3. Report / Conversational Shop Intelligence query
  if (REPORT_QUERY_RE.test(raw) && items.length === 0 && !EXPENSE_HINT_RE.test(raw) && !PAYMENT_VERB_RE.test(raw)) {
    const queryInfo = detectReportQueryType(raw, context);
    return {
      intent: 'report_query',
      confidence: 0.92,
      language,
      transcript: raw,
      metric: queryInfo.metric,
      period: queryInfo.period,
    };
  }

  // 4. Purchase / Restock from supplier
  if (PURCHASE_HINT_RE.test(raw) && (items.length > 0 || supplierMatch.supplier)) {
    const amount = moneyMentions[0]?.amount ?? null;
    return {
      intent: 'purchase',
      confidence: items.length > 0 ? 0.9 : 0.72,
      language,
      transcript: raw,
      supplierId: supplierMatch.supplier?.id || null,
      supplierName: supplierMatch.supplierName || 'Wholesale Supplier',
      items,
      paidAmount: amount,
      spokenTotal: null,
    };
  }

  // 5. Expense entry
  if (EXPENSE_HINT_RE.test(raw) && items.length === 0) {
    const amount = moneyMentions[0]?.amount ?? (converted.match(/\b(\d+(?:\.\d{1,2})?)\b/) ? Number(converted.match(/\b(\d+(?:\.\d{1,2})?)\b/)[1]) : null);
    const category = classifyExpenseCategory(raw);
    return {
      intent: 'expense',
      confidence: amount !== null ? 0.91 : 0.6,
      language,
      transcript: raw,
      category,
      description: raw,
      amount,
    };
  }

  // 6. Sale
  if (items.length > 0 || (mentionedWithoutQty.length > 0 && (customerMatch.customerName || moneyMentions.length > 0 || SALE_INTENT_VERBS_RE.test(raw)))) {
    let spokenTotal = null;
    let paidAmount = null;
    const explicitCredit = FULL_CREDIT_MARKER_RE.test(raw);
    const explicitFullPaid = FULL_PAID_MARKER_RE.test(raw);

    if (partialAfterNumberMatch) {
      paidAmount = Number(partialAfterNumberMatch[1]);
    }

    if (moneyMentions.length >= 2) {
      spokenTotal = moneyMentions[0].amount;
      if (paidAmount === null) {
        paidAmount = moneyMentions[1].amount;
      }
    } else if (moneyMentions.length === 1) {
      const m = moneyMentions[0];
      const hasPayVerb = PARTIAL_MARKER_RE.test(m.contextText) || PAYMENT_VERB_RE.test(m.contextText);
      if (paidAmount !== null && m.amount !== paidAmount) {
        spokenTotal = m.amount;
      } else if (paidAmount === null && hasPayVerb) {
        paidAmount = m.amount;
      } else {
        spokenTotal = m.amount;
      }
    }

    if (explicitCredit && paidAmount === null) {
      paidAmount = 0;
    }

    return {
      intent: 'sale',
      confidence: items.length > 0 ? 0.93 : 0.65,
      language,
      transcript: raw,
      customerId: customerMatch.customer?.id || null,
      customerName: customerMatch.customerName,
      customerExists: customerMatch.isKnown,
      items,
      missingQtyProducts: mentionedWithoutQty.map((p) => p.name),
      spokenTotal,
      paidAmount,
      explicitCredit,
      explicitFullPaid,
    };
  }

  // 7. Payment Received
  if (PAYMENT_VERB_RE.test(raw) || (customerMatch.customerName && moneyMentions.length > 0)) {
    let amount = moneyMentions[0]?.amount ?? null;
    if (amount === null) {
      const bareNum = converted.match(/\b(\d+(?:\.\d{1,2})?)\b/);
      if (bareNum) amount = Number(bareNum[1]);
    }

    return {
      intent: 'payment_received',
      confidence: customerMatch.customerName && amount !== null ? 0.94 : 0.62,
      language,
      transcript: raw,
      customerId: customerMatch.customer?.id || null,
      customerName: customerMatch.customerName,
      customerExists: customerMatch.isKnown,
      amount,
    };
  }

  if (customerMatch.customer) {
    return {
      intent: 'credit_query',
      confidence: 0.78,
      language,
      transcript: raw,
      customerId: customerMatch.customer.id,
      customerName: customerMatch.customer.name,
    };
  }

  return {
    intent: 'unclear',
    confidence: 0.25,
    language,
    transcript: raw,
    clarificationNeeded: true,
    clarificationReason: 'unrecognized_intent',
  };
}

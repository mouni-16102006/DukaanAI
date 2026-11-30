import { env } from '../../config/env.js';
import { normalizeText } from '../../utils/ids.js';
import { detectLanguage } from '../languageService.js';
import { extractDeterministicIntent } from './deterministicNlu.js';
import { extractGeminiIntent } from './geminiNlu.js';

function mapGeminiResultToEntities(rawGemini, { transcript, language, customers, products, aliases, suppliers }) {
  const aliasByNorm = new Map(aliases.map((a) => [a.normalized_alias, a.product_id]));
  const productById = new Map(products.map((p) => [p.id, p]));
  const productByNorm = new Map(products.map((p) => [normalizeText(p.name), p]));

  const resolveProduct = (name) => {
    const norm = normalizeText(name);
    if (productByNorm.has(norm)) return productByNorm.get(norm);
    if (aliasByNorm.has(norm)) return productById.get(aliasByNorm.get(norm));
    for (const [aliasKey, prodId] of aliasByNorm.entries()) {
      if (norm.includes(aliasKey) || aliasKey.includes(norm)) {
        return productById.get(prodId);
      }
    }
    return null;
  };

  const customerNorm = normalizeText(rawGemini.customerName || '');
  const matchedCustomer = customerNorm
    ? customers.find((c) => normalizeText(c.name) === customerNorm || normalizeText(c.name).includes(customerNorm))
    : null;

  const supplierNorm = normalizeText(rawGemini.supplierName || '');
  const matchedSupplier = supplierNorm
    ? suppliers.find((s) => normalizeText(s.name).includes(supplierNorm))
    : null;

  const mappedItems = [];
  const missingProducts = [];
  for (const it of rawGemini.items || []) {
    const prod = resolveProduct(it.productName);
    if (prod && Number(it.quantity) > 0) {
      mappedItems.push({
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit,
        quantity: Number(it.quantity),
        matchedTerm: it.productName,
      });
    } else if (it.productName) {
      missingProducts.push(it.productName);
    }
  }

  const singleProd = rawGemini.productName ? resolveProduct(rawGemini.productName) : null;

  return {
    intent: rawGemini.intent || 'unclear',
    confidence: Number(rawGemini.confidence ?? 0.8),
    language,
    transcript,
    customerId: matchedCustomer?.id || null,
    customerName: matchedCustomer?.name || rawGemini.customerName || null,
    customerExists: Boolean(matchedCustomer),
    supplierId: matchedSupplier?.id || null,
    supplierName: matchedSupplier?.name || rawGemini.supplierName || null,
    items: mappedItems,
    missingQtyProducts: missingProducts,
    spokenTotal: rawGemini.spokenTotal ?? null,
    paidAmount: rawGemini.paidAmount ?? null,
    amount: rawGemini.amount ?? null,
    category: rawGemini.category ?? null,
    metric: rawGemini.metric ?? null,
    period: rawGemini.period ?? null,
    productId: singleProd?.id || null,
    productName: singleProd?.name || rawGemini.productName || null,
    queryAllLowStock: !singleProd,
  };
}

export async function interpretUtterance(db, { shopId, transcript, preferredLanguage = 'auto', sessionId = 'default' }) {
  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
  const customers = db.prepare('SELECT * FROM customers WHERE shop_id = ?').all(shopId);
  const products = db.prepare('SELECT * FROM products WHERE shop_id = ?').all(shopId);
  const aliases = db.prepare('SELECT * FROM product_aliases WHERE shop_id = ?').all(shopId);
  const suppliers = db.prepare('SELECT * FROM suppliers WHERE shop_id = ?').all(shopId);
  const context = db.prepare('SELECT * FROM conversation_contexts WHERE session_id = ?').get(sessionId);

  const langInfo = detectLanguage(transcript, preferredLanguage || shop?.preferred_language || 'auto');

  let extractionMode = 'deterministic_fallback';
  let extracted = null;

  if (env.geminiApiKey) {
    try {
      const geminiRaw = await extractGeminiIntent({
        transcript,
        language: langInfo.language,
        customers,
        products,
        aliases,
      });
      if (geminiRaw) {
        extracted = mapGeminiResultToEntities(geminiRaw, {
          transcript,
          language: langInfo.language,
          customers,
          products,
          aliases,
          suppliers,
        });
        extractionMode = 'gemini_ai';
      }
    } catch {
      // Gracefully fall back to deterministic multilingual parser
      extractionMode = 'deterministic_fallback';
    }
  }

  if (!extracted) {
    extracted = extractDeterministicIntent({
      transcript,
      language: langInfo.language,
      customers,
      products,
      aliases,
      suppliers,
      context,
    });
  }

  return {
    langInfo,
    extractionMode,
    extracted,
    shop,
    customers,
    products,
    suppliers,
    context,
  };
}

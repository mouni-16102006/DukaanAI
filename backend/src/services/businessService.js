import { BUSINESS_PRESETS } from '../db/businessPresets.js';
import { runInTransaction } from '../db/connection.js';
import { newId, normalizeText } from '../utils/ids.js';
import {
  assertNonNegativeFinite,
  assertPositiveFinite,
  paiseToRupees,
  roundQty,
  rupeesToPaise,
} from '../utils/money.js';

function startOfDayIso(daysAgo = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

export function getShop(db, shopId) {
  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
  if (!shop) throw new Error('Shop not found.');
  return {
    id: shop.id,
    name: shop.name,
    ownerName: shop.owner_name,
    preferredLanguage: shop.preferred_language,
    currency: shop.currency,
    currencySymbol: shop.currency_symbol,
    businessType: shop.business_type,
    city: shop.city,
    phone: shop.phone,
    onboardingCompleted: Boolean(shop.onboarding_completed),
    highAmountThresholdRupees: paiseToRupees(shop.high_amount_threshold_paise),
  };
}

export function applyBusinessPresetCatalog(db, shopId, businessType) {
  const preset = BUSINESS_PRESETS[businessType];
  if (!preset) {
    throw new Error(`Unknown store preset: ${businessType}`);
  }

  return runInTransaction(db, () => {
    const now = new Date().toISOString();
    // Preserve historical references if sales already exist, or replace cleanly if only seed data exists
    const userSalesCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM sales WHERE shop_id = ? AND source != 'seed'")
      .get(shopId)?.cnt || 0;

    if (userSalesCount === 0) {
      db.prepare('DELETE FROM sale_items WHERE sale_id IN (SELECT id FROM sales WHERE shop_id = ?)').run(shopId);
      db.prepare('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE shop_id = ?)').run(shopId);
      db.prepare('DELETE FROM product_aliases WHERE shop_id = ?').run(shopId);
      db.prepare('DELETE FROM products WHERE shop_id = ?').run(shopId);
    }

    const insertProduct = db.prepare(`
      INSERT OR REPLACE INTO products (
        id, shop_id, name, normalized_name, category, unit,
        purchase_price_paise, selling_price_paise, stock_qty, min_stock_qty, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertAlias = db.prepare(`
      INSERT OR IGNORE INTO product_aliases (
        id, shop_id, product_id, alias, normalized_alias, language, is_custom, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    `);

    for (const p of preset) {
      insertProduct.run(
        p.id,
        shopId,
        p.name,
        normalizeText(p.name),
        p.category,
        p.unit,
        rupeesToPaise(p.purchase),
        rupeesToPaise(p.selling),
        p.stock,
        p.minStock,
        now,
        now
      );
      insertAlias.run(newId('alias'), shopId, p.id, p.name.toLowerCase(), normalizeText(p.name), 'en', now);
      for (const [alias, lang] of p.aliases) {
        insertAlias.run(newId('alias'), shopId, p.id, alias, normalizeText(alias), lang, now);
      }
    }

    db.prepare('UPDATE shops SET business_type = ?, updated_at = ? WHERE id = ?').run(businessType, now, shopId);
    return listProducts(db, shopId);
  });
}

export function updateShop(db, shopId, patch) {
  const now = new Date().toISOString();
  const current = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
  if (!current) throw new Error('Shop not found.');

  const name = patch.name !== undefined ? String(patch.name).trim() || current.name : current.name;
  const ownerName = patch.ownerName !== undefined ? String(patch.ownerName).trim() || current.owner_name : current.owner_name;
  const preferredLanguage = patch.preferredLanguage ?? current.preferred_language;
  const currency = patch.currency ?? current.currency;
  const currencySymbol = patch.currencySymbol ?? current.currency_symbol;
  const businessType = patch.businessType ?? current.business_type;
  const city = patch.city ?? current.city;
  const phone = patch.phone ?? current.phone;
  const onboardingCompleted = patch.onboardingCompleted !== undefined ? (patch.onboardingCompleted ? 1 : 0) : current.onboarding_completed;
  const highThresholdPaise = patch.highAmountThresholdRupees !== undefined
    ? rupeesToPaise(assertPositiveFinite(patch.highAmountThresholdRupees, 'High amount threshold'))
    : current.high_amount_threshold_paise;

  db.prepare(`
    UPDATE shops SET
      name = ?, owner_name = ?, preferred_language = ?, currency = ?,
      currency_symbol = ?, business_type = ?, city = ?, phone = ?,
      onboarding_completed = ?, high_amount_threshold_paise = ?, updated_at = ?
    WHERE id = ?
  `).run(
    name,
    ownerName,
    preferredLanguage,
    currency,
    currencySymbol,
    businessType,
    city,
    phone,
    onboardingCompleted,
    highThresholdPaise,
    now,
    shopId
  );

  // Automatically switch catalog when changing store type during onboarding or when requested
  if (
    (patch.applyPresetCatalog === true || (businessType !== current.business_type && patch.onboardingCompleted === true)) &&
    BUSINESS_PRESETS[businessType]
  ) {
    applyBusinessPresetCatalog(db, shopId, businessType);
  }

  return getShop(db, shopId);
}

export function getDashboardData(db, shopId) {
  const shop = getShop(db, shopId);
  const todayStart = startOfDayIso(0);
  const yesterdayStart = startOfDayIso(1);

  const todaySalesAgg = db
    .prepare(
      `SELECT
        COALESCE(SUM(total_amount_paise), 0) AS totalSales,
        COALESCE(SUM(paid_amount_paise), 0) AS collectedFromSales,
        COUNT(*) AS saleCount
       FROM sales
       WHERE shop_id = ? AND is_voided = 0 AND created_at >= ?`
    )
    .get(shopId, todayStart);

  const todayCustomerPaymentsAgg = db
    .prepare(
      `SELECT COALESCE(SUM(amount_paise), 0) AS collectedPayments
       FROM payments
       WHERE shop_id = ? AND direction = 'IN' AND is_voided = 0 AND created_at >= ?`
    )
    .get(shopId, todayStart);

  const yesterdaySalesAgg = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount_paise), 0) AS totalSales
       FROM sales
       WHERE shop_id = ? AND is_voided = 0 AND created_at >= ? AND created_at < ?`
    )
    .get(shopId, yesterdayStart, todayStart);

  const creditAgg = db
    .prepare(
      `SELECT COALESCE(SUM(outstanding_balance_paise), 0) AS outstandingCredit,
              COUNT(CASE WHEN outstanding_balance_paise > 0 THEN 1 END) AS debtorCount
       FROM customers
       WHERE shop_id = ?`
    )
    .get(shopId);

  const todayExpensesAgg = db
    .prepare(
      `SELECT COALESCE(SUM(amount_paise), 0) AS totalExpenses
       FROM expenses
       WHERE shop_id = ? AND is_voided = 0 AND created_at >= ?`
    )
    .get(shopId, todayStart);

  const todayCogsAgg = db
    .prepare(
      `SELECT COALESCE(SUM(ROUND(si.quantity * si.purchase_price_paise)), 0) AS totalCogs
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.shop_id = ? AND s.is_voided = 0 AND s.created_at >= ?`
    )
    .get(shopId, todayStart);

  const lowStockRows = db
    .prepare(
      `SELECT * FROM products
       WHERE shop_id = ? AND stock_qty <= min_stock_qty
       ORDER BY (stock_qty - min_stock_qty) ASC, name ASC`
    )
    .all(shopId);

  const bestSellingToday = db
    .prepare(
      `SELECT si.product_id AS productId, si.product_name_snapshot AS productName,
              si.unit_snapshot AS unit, SUM(si.quantity) AS totalQty,
              SUM(si.line_total_paise) AS totalRevenuePaise
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.shop_id = ? AND s.is_voided = 0 AND s.created_at >= ?
       GROUP BY si.product_id
       ORDER BY totalRevenuePaise DESC, totalQty DESC
       LIMIT 1`
    )
    .get(shopId, todayStart);

  const recentTransactions = db
    .prepare(
      `SELECT * FROM transaction_history
       WHERE shop_id = ?
       ORDER BY created_at DESC
       LIMIT 15`
    )
    .all(shopId)
    .map((t) => ({
      id: t.id,
      entityType: t.entity_type,
      entityId: t.entity_id,
      action: t.action,
      summary: t.summary,
      amountRupees: paiseToRupees(t.amount_paise),
      isReversible: Boolean(t.is_reversible),
      isReversed: Boolean(t.is_reversed),
      createdAt: t.created_at,
    }));

  const latestReversible = recentTransactions.find((t) => t.action === 'CREATED' && t.isReversible && !t.isReversed) || null;

  const todaySalesPaise = Number(todaySalesAgg.totalSales || 0);
  const moneyCollectedPaise = Number(todaySalesAgg.collectedFromSales || 0) + Number(todayCustomerPaymentsAgg.collectedPayments || 0);
  const outstandingCreditPaise = Number(creditAgg.outstandingCredit || 0);
  const todayExpensesPaise = Number(todayExpensesAgg.totalExpenses || 0);
  const todayCogsPaise = Number(todayCogsAgg.totalCogs || 0);
  const estimatedProfitPaise = todaySalesPaise - todayCogsPaise - todayExpensesPaise;

  return {
    shop,
    metrics: {
      todaySalesRupees: paiseToRupees(todaySalesPaise),
      todaySalesPaise,
      yesterdaySalesRupees: paiseToRupees(yesterdaySalesAgg.totalSales || 0),
      yesterdaySalesPaise: Number(yesterdaySalesAgg.totalSales || 0),
      moneyCollectedRupees: paiseToRupees(moneyCollectedPaise),
      moneyCollectedPaise,
      outstandingCreditRupees: paiseToRupees(outstandingCreditPaise),
      outstandingCreditPaise,
      debtorCount: Number(creditAgg.debtorCount || 0),
      todayExpensesRupees: paiseToRupees(todayExpensesPaise),
      todayExpensesPaise,
      estimatedProfitRupees: paiseToRupees(estimatedProfitPaise),
      estimatedProfitPaise,
      todaySaleCount: Number(todaySalesAgg.saleCount || 0),
      lowStockCount: lowStockRows.length,
    },
    lowStockProducts: lowStockRows.map((p) => mapProductRow(p)),
    bestSellingToday: bestSellingToday
      ? {
          productId: bestSellingToday.productId,
          productName: bestSellingToday.productName,
          unit: bestSellingToday.unit,
          totalQty: roundQty(bestSellingToday.totalQty),
          totalRevenueRupees: paiseToRupees(bestSellingToday.totalRevenuePaise),
          totalRevenuePaise: Number(bestSellingToday.totalRevenuePaise),
        }
      : null,
    recentTransactions,
    latestReversible,
  };
}

export function mapProductRow(p, aliases = []) {
  const safeAliases = Array.isArray(aliases) ? aliases : [];
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    unit: p.unit,
    purchasePriceRupees: paiseToRupees(p.purchase_price_paise),
    sellingPriceRupees: paiseToRupees(p.selling_price_paise),
    stockQty: roundQty(p.stock_qty),
    minStockQty: roundQty(p.min_stock_qty),
    isLowStock: p.stock_qty <= p.min_stock_qty,
    aliases: safeAliases.map((a) => ({ id: a.id, alias: a.alias, language: a.language, isCustom: Boolean(a.is_custom) })),
    updatedAt: p.updated_at,
  };
}

export function listProducts(db, shopId) {
  const products = db.prepare('SELECT * FROM products WHERE shop_id = ? ORDER BY name ASC').all(shopId);
  const aliases = db.prepare('SELECT * FROM product_aliases WHERE shop_id = ? ORDER BY alias ASC').all(shopId);
  const byProd = new Map();
  for (const a of aliases) {
    if (!byProd.has(a.product_id)) byProd.set(a.product_id, []);
    byProd.get(a.product_id).push(a);
  }
  return products.map((p) => mapProductRow(p, byProd.get(p.id) || []));
}

export function createProduct(db, shopId, input) {
  const now = new Date().toISOString();
  const id = newId('prod');
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Product name is required.');
  const purchasePaise = rupeesToPaise(assertNonNegativeFinite(input.purchasePriceRupees ?? 0, 'Purchase price'));
  const sellingPaise = rupeesToPaise(assertPositiveFinite(input.sellingPriceRupees, 'Selling price'));
  const stockQty = assertNonNegativeFinite(input.stockQty ?? 0, 'Stock quantity');
  const minStockQty = assertNonNegativeFinite(input.minStockQty ?? 5, 'Minimum stock level');

  return runInTransaction(db, () => {
    db.prepare(`
      INSERT INTO products (
        id, shop_id, name, normalized_name, category, unit,
        purchase_price_paise, selling_price_paise, stock_qty, min_stock_qty, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      shopId,
      name,
      normalizeText(name),
      input.category || 'General',
      input.unit || 'unit',
      purchasePaise,
      sellingPaise,
      stockQty,
      minStockQty,
      now,
      now
    );

    db.prepare(`
      INSERT OR IGNORE INTO product_aliases (id, shop_id, product_id, alias, normalized_alias, language, is_custom, created_at)
      VALUES (?, ?, ?, ?, ?, 'en', 0, ?)
    `).run(newId('alias'), shopId, id, name.toLowerCase(), normalizeText(name), now);

    return listProducts(db, shopId).find((p) => p.id === id);
  });
}

export function updateProductStockOrPrices(db, shopId, productId, patch) {
  const now = new Date().toISOString();
  const prod = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
  if (!prod) throw new Error('Product not found.');

  const name = patch.name !== undefined ? String(patch.name).trim() || prod.name : prod.name;
  const category = patch.category !== undefined ? String(patch.category).trim() || prod.category : prod.category;
  const unit = patch.unit !== undefined ? String(patch.unit).trim() || prod.unit : prod.unit;
  const stockQty = patch.stockQty !== undefined ? assertNonNegativeFinite(patch.stockQty, 'Stock') : prod.stock_qty;
  const minStockQty = patch.minStockQty !== undefined ? assertNonNegativeFinite(patch.minStockQty, 'Min stock') : prod.min_stock_qty;
  const sellingPaise = patch.sellingPriceRupees !== undefined
    ? rupeesToPaise(assertPositiveFinite(patch.sellingPriceRupees, 'Selling price'))
    : prod.selling_price_paise;
  const purchasePaise = patch.purchasePriceRupees !== undefined
    ? rupeesToPaise(assertNonNegativeFinite(patch.purchasePriceRupees, 'Purchase price'))
    : prod.purchase_price_paise;

  db.prepare(`
    UPDATE products SET name = ?, normalized_name = ?, category = ?, unit = ?, stock_qty = ?, min_stock_qty = ?, selling_price_paise = ?, purchase_price_paise = ?, updated_at = ?
    WHERE id = ? AND shop_id = ?
  `).run(name, normalizeText(name), category, unit, stockQty, minStockQty, sellingPaise, purchasePaise, now, productId, shopId);

  return listProducts(db, shopId).find((p) => p.id === productId);
}

export function bulkUpsertProducts(db, shopId, items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Provide at least one product row to update.');
  }
  return runInTransaction(db, () => {
    const now = new Date().toISOString();
    const existingAll = db.prepare('SELECT * FROM products WHERE shop_id = ?').all(shopId);
    const byId = new Map(existingAll.map((p) => [p.id, p]));
    const byNorm = new Map(existingAll.map((p) => [p.normalized_name, p]));

    for (const row of items) {
      const cleanName = String(row.name || '').trim();
      const target = (row.id && byId.get(row.id)) || (cleanName && byNorm.get(normalizeText(cleanName)));
      if (target) {
        updateProductStockOrPrices(db, shopId, target.id, row);
      } else if (cleanName) {
        const newProdId = newId('prod');
        const purchasePaise = rupeesToPaise(assertNonNegativeFinite(row.purchasePriceRupees ?? 0, 'Purchase price'));
        const sellingPaise = rupeesToPaise(assertPositiveFinite(row.sellingPriceRupees, 'Selling price'));
        const stockQty = assertNonNegativeFinite(row.stockQty ?? 0, 'Stock quantity');
        const minStockQty = assertNonNegativeFinite(row.minStockQty ?? 5, 'Min stock');
        db.prepare(`
          INSERT INTO products (
            id, shop_id, name, normalized_name, category, unit,
            purchase_price_paise, selling_price_paise, stock_qty, min_stock_qty, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          newProdId,
          shopId,
          cleanName,
          normalizeText(cleanName),
          row.category || 'General',
          row.unit || 'kg',
          purchasePaise,
          sellingPaise,
          stockQty,
          minStockQty,
          now,
          now
        );
        db.prepare(`
          INSERT OR IGNORE INTO product_aliases (id, shop_id, product_id, alias, normalized_alias, language, is_custom, created_at)
          VALUES (?, ?, ?, ?, ?, 'en', 0, ?)
        `).run(newId('alias'), shopId, newProdId, cleanName.toLowerCase(), normalizeText(cleanName), now);
      }
    }
    return listProducts(db, shopId);
  });
}

export function addProductAlias(db, shopId, { productId, alias, language = 'custom' }) {
  const trimmed = String(alias || '').trim();
  const norm = normalizeText(trimmed);
  if (!norm) throw new Error('Alias cannot be empty.');
  const prod = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
  if (!prod) throw new Error('Product not found.');

  const existing = db
    .prepare('SELECT * FROM product_aliases WHERE shop_id = ? AND normalized_alias = ?')
    .get(shopId, norm);
  if (existing) {
    if (existing.product_id === productId) return existing;
    throw new Error(`Alias "${trimmed}" is already mapped to another product.`);
  }

  const id = newId('alias');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO product_aliases (id, shop_id, product_id, alias, normalized_alias, language, is_custom, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `).run(id, shopId, productId, trimmed, norm, language, now);

  return { id, productId, alias: trimmed, language, isCustom: true };
}

export function listCustomers(db, shopId) {
  return db
    .prepare(
      `SELECT * FROM customers WHERE shop_id = ?
       ORDER BY outstanding_balance_paise DESC, name ASC`
    )
    .all(shopId)
    .map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      notes: c.notes,
      outstandingBalanceRupees: paiseToRupees(c.outstanding_balance_paise),
      outstandingBalancePaise: c.outstanding_balance_paise,
      totalBilledRupees: paiseToRupees(c.total_billed_paise),
      totalPaidRupees: paiseToRupees(c.total_paid_paise),
      lastTransactionAt: c.last_transaction_at,
    }));
}

export function createCustomer(db, shopId, { name, phone = '', notes = '' }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Customer name is required.');
  const norm = normalizeText(cleanName);
  const existing = db.prepare('SELECT * FROM customers WHERE shop_id = ? AND normalized_name = ?').get(shopId, norm);
  if (existing) throw new Error(`Customer "${cleanName}" already exists.`);

  const id = newId('cust');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO customers (
      id, shop_id, name, normalized_name, phone, notes,
      outstanding_balance_paise, total_billed_paise, total_paid_paise, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
  `).run(id, shopId, cleanName, norm, phone, notes, now, now);

  return listCustomers(db, shopId).find((c) => c.id === id);
}

export function getCustomerLedger(db, shopId, customerId) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?').get(customerId, shopId);
  if (!customer) throw new Error('Customer not found.');

  const sales = db
    .prepare('SELECT * FROM sales WHERE shop_id = ? AND customer_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(shopId, customerId)
    .map((s) => ({
      id: s.id,
      type: 'sale',
      totalRupees: paiseToRupees(s.total_amount_paise),
      paidRupees: paiseToRupees(s.paid_amount_paise),
      pendingRupees: paiseToRupees(s.pending_amount_paise),
      status: s.payment_status,
      isVoided: Boolean(s.is_voided),
      createdAt: s.created_at,
    }));

  const payments = db
    .prepare("SELECT * FROM payments WHERE shop_id = ? AND customer_id = ? AND direction = 'IN' ORDER BY created_at DESC LIMIT 30")
    .all(shopId, customerId)
    .map((p) => ({
      id: p.id,
      type: 'payment',
      amountRupees: paiseToRupees(p.amount_paise),
      previousBalanceRupees: paiseToRupees(p.previous_balance_paise),
      newBalanceRupees: paiseToRupees(p.new_balance_paise),
      method: p.method,
      isVoided: Boolean(p.is_voided),
      createdAt: p.created_at,
    }));

  return {
    customer: listCustomers(db, shopId).find((c) => c.id === customerId),
    entries: [...sales, ...payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export function executeSale(db, shopId, payload) {
  const {
    customerId = null,
    createCustomerName = null,
    items = [],
    paidRupees,
    overrideTotalRupees = null,
    source = 'voice',
    transcript = null,
    language = 'en',
    notes = '',
    idempotencyKey = null,
    signature = '',
    forceAllowShortStock = false,
  } = payload;

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one product item is required for a sale.');
  }

  return runInTransaction(db, () => {
    if (idempotencyKey) {
      const existing = db.prepare('SELECT * FROM sales WHERE idempotency_key = ?').get(idempotencyKey);
      if (existing) {
        return { duplicateBlocked: true, saleId: existing.id, totalAmountPaise: existing.total_amount_paise };
      }
    }

    const now = new Date().toISOString();
    let resolvedCustomerId = customerId;
    let resolvedCustomerName = 'Walk-in Customer';
    let customerRow = null;

    if (resolvedCustomerId) {
      customerRow = db.prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?').get(resolvedCustomerId, shopId);
      if (!customerRow) throw new Error('Customer not found.');
      resolvedCustomerName = customerRow.name;
    } else if (createCustomerName) {
      const cleanName = String(createCustomerName).trim();
      const norm = normalizeText(cleanName);
      customerRow = db.prepare('SELECT * FROM customers WHERE shop_id = ? AND normalized_name = ?').get(shopId, norm);
      if (!customerRow) {
        const newCustId = newId('cust');
        db.prepare(`
          INSERT INTO customers (
            id, shop_id, name, normalized_name, phone, notes,
            outstanding_balance_paise, total_billed_paise, total_paid_paise, created_at, updated_at
          ) VALUES (?, ?, ?, ?, '', 'Added via DukaanAI voice confirmation', 0, 0, 0, ?, ?)
        `).run(newCustId, shopId, cleanName, norm, now, now);
        customerRow = db.prepare('SELECT * FROM customers WHERE id = ?').get(newCustId);
      }
      resolvedCustomerId = customerRow.id;
      resolvedCustomerName = customerRow.name;
    }

    let computedTotalPaise = 0;
    const verifiedItems = [];

    for (const item of items) {
      const qty = assertPositiveFinite(item.quantity, 'Quantity');
      const prod = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(item.productId, shopId);
      if (!prod) throw new Error(`Product ${item.productId} not found.`);

      if (!forceAllowShortStock && prod.stock_qty < qty) {
        throw new Error(`Insufficient stock for ${prod.name}. Available: ${prod.stock_qty} ${prod.unit}, requested: ${qty} ${prod.unit}.`);
      }

      const unitPricePaise = item.unitPriceRupees !== undefined
        ? rupeesToPaise(assertPositiveFinite(item.unitPriceRupees, 'Unit price'))
        : prod.selling_price_paise;
      const lineTotalPaise = Math.round(qty * unitPricePaise);
      computedTotalPaise += lineTotalPaise;

      verifiedItems.push({
        prod,
        qty,
        unitPricePaise,
        lineTotalPaise,
      });
    }

    const totalAmountPaise = overrideTotalRupees !== null && overrideTotalRupees !== undefined
      ? rupeesToPaise(assertPositiveFinite(overrideTotalRupees, 'Total amount'))
      : computedTotalPaise;

    const paidAmountPaise = paidRupees !== undefined && paidRupees !== null
      ? rupeesToPaise(assertNonNegativeFinite(paidRupees, 'Paid amount'))
      : totalAmountPaise;

    if (paidAmountPaise > totalAmountPaise) {
      throw new Error('Paid amount cannot exceed sale total.');
    }

    const pendingAmountPaise = totalAmountPaise - paidAmountPaise;
    if (pendingAmountPaise > 0 && !resolvedCustomerId) {
      throw new Error('Credit or partial sales require selecting or adding a customer.');
    }

    const paymentStatus = pendingAmountPaise === 0 ? 'paid' : paidAmountPaise === 0 ? 'credit' : 'partial';
    const saleId = newId('sale');

    db.prepare(`
      INSERT INTO sales (
        id, shop_id, customer_id, customer_name_snapshot,
        total_amount_paise, paid_amount_paise, pending_amount_paise,
        payment_status, source, transcript, language, notes, idempotency_key, is_voided, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      saleId,
      shopId,
      resolvedCustomerId,
      resolvedCustomerName,
      totalAmountPaise,
      paidAmountPaise,
      pendingAmountPaise,
      paymentStatus,
      source,
      transcript,
      language,
      notes,
      idempotencyKey || newId('idem'),
      now
    );

    const insertItemStmt = db.prepare(`
      INSERT INTO sale_items (
        id, sale_id, product_id, product_name_snapshot, unit_snapshot,
        quantity, unit_price_paise, purchase_price_paise, line_total_paise
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateStockStmt = db.prepare(
      'UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ? AND shop_id = ?'
    );

    for (const vi of verifiedItems) {
      insertItemStmt.run(
        newId('sitem'),
        saleId,
        vi.prod.id,
        vi.prod.name,
        vi.prod.unit,
        vi.qty,
        vi.unitPricePaise,
        vi.prod.purchase_price_paise,
        vi.lineTotalPaise
      );
      const nextStock = Math.max(0, roundQty(vi.prod.stock_qty - vi.qty));
      updateStockStmt.run(nextStock, now, vi.prod.id, shopId);
    }

    let customerNewBalancePaise = null;
    if (resolvedCustomerId && customerRow) {
      customerNewBalancePaise = customerRow.outstanding_balance_paise + pendingAmountPaise;
      db.prepare(`
        UPDATE customers SET
          outstanding_balance_paise = ?,
          total_billed_paise = total_billed_paise + ?,
          total_paid_paise = total_paid_paise + ?,
          last_transaction_at = ?,
          updated_at = ?
        WHERE id = ? AND shop_id = ?
      `).run(customerNewBalancePaise, totalAmountPaise, paidAmountPaise, now, now, resolvedCustomerId, shopId);
    }

    const itemSummary = verifiedItems.map((i) => `${i.qty} ${i.prod.unit} ${i.prod.name}`).join(', ');
    const summary = `Sale to ${resolvedCustomerName}: ${itemSummary}`;
    db.prepare(`
      INSERT INTO transaction_history (
        id, shop_id, entity_type, entity_id, action, summary, amount_paise, metadata_json, is_reversible, is_reversed, created_at
      ) VALUES (?, ?, 'sale', ?, 'CREATED', ?, ?, ?, 1, 0, ?)
    `).run(
      newId('txn'),
      shopId,
      saleId,
      summary,
      totalAmountPaise,
      JSON.stringify({ signature, customerId: resolvedCustomerId, paidAmountPaise, pendingAmountPaise }),
      now
    );

    return {
      saleId,
      customerId: resolvedCustomerId,
      customerName: resolvedCustomerName,
      totalAmountPaise,
      paidAmountPaise,
      pendingAmountPaise,
      customerNewBalancePaise,
      paymentStatus,
      summary,
    };
  });
}

export function executePaymentReceived(db, shopId, payload) {
  const {
    customerId,
    amountRupees,
    method = 'cash',
    source = 'voice',
    transcript = null,
    notes = '',
    idempotencyKey = null,
    signature = '',
  } = payload;

  const amountPaise = rupeesToPaise(assertPositiveFinite(amountRupees, 'Payment amount'));

  return runInTransaction(db, () => {
    if (idempotencyKey) {
      const existing = db.prepare('SELECT * FROM payments WHERE idempotency_key = ?').get(idempotencyKey);
      if (existing) {
        return { duplicateBlocked: true, paymentId: existing.id, amountPaise: existing.amount_paise };
      }
    }

    const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?').get(customerId, shopId);
    if (!customer) throw new Error('Customer not found.');

    const now = new Date().toISOString();
    const prevBal = customer.outstanding_balance_paise;
    const newBal = Math.max(0, prevBal - amountPaise);
    const paymentId = newId('pay');

    db.prepare(`
      INSERT INTO payments (
        id, shop_id, direction, customer_id, supplier_id, party_name_snapshot,
        amount_paise, previous_balance_paise, new_balance_paise,
        method, source, transcript, notes, idempotency_key, is_voided, created_at
      ) VALUES (?, ?, 'IN', ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      paymentId,
      shopId,
      customer.id,
      customer.name,
      amountPaise,
      prevBal,
      newBal,
      method,
      source,
      transcript,
      notes,
      idempotencyKey || newId('idem'),
      now
    );

    db.prepare(`
      UPDATE customers SET
        outstanding_balance_paise = ?,
        total_paid_paise = total_paid_paise + ?,
        last_transaction_at = ?,
        updated_at = ?
      WHERE id = ? AND shop_id = ?
    `).run(newBal, amountPaise, now, now, customer.id, shopId);

    const summary = `Payment from ${customer.name} (${method})`;
    db.prepare(`
      INSERT INTO transaction_history (
        id, shop_id, entity_type, entity_id, action, summary, amount_paise, metadata_json, is_reversible, is_reversed, created_at
      ) VALUES (?, ?, 'payment', ?, 'CREATED', ?, ?, ?, 1, 0, ?)
    `).run(
      newId('txn'),
      shopId,
      paymentId,
      summary,
      amountPaise,
      JSON.stringify({ signature, direction: 'IN', customerId: customer.id }),
      now
    );

    return {
      paymentId,
      partyName: customer.name,
      amountPaise,
      previousBalancePaise: prevBal,
      newBalancePaise: newBal,
      summary,
    };
  });
}

export function executeExpense(db, shopId, payload) {
  const {
    category = 'Other',
    description,
    amountRupees,
    source = 'voice',
    transcript = null,
    idempotencyKey = null,
    signature = '',
  } = payload;

  const amountPaise = rupeesToPaise(assertPositiveFinite(amountRupees, 'Expense amount'));
  const cleanDesc = String(description || category).trim();

  return runInTransaction(db, () => {
    if (idempotencyKey) {
      const existing = db.prepare('SELECT * FROM expenses WHERE idempotency_key = ?').get(idempotencyKey);
      if (existing) return { duplicateBlocked: true, expenseId: existing.id };
    }

    const now = new Date().toISOString();
    const expenseId = newId('exp');

    db.prepare(`
      INSERT INTO expenses (
        id, shop_id, category, description, amount_paise, source, transcript, idempotency_key, is_voided, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(expenseId, shopId, category, cleanDesc, amountPaise, source, transcript, idempotencyKey || newId('idem'), now);

    const summary = `Expense: ${category} — ${cleanDesc}`;
    db.prepare(`
      INSERT INTO transaction_history (
        id, shop_id, entity_type, entity_id, action, summary, amount_paise, metadata_json, is_reversible, is_reversed, created_at
      ) VALUES (?, ?, 'expense', ?, 'CREATED', ?, ?, ?, 1, 0, ?)
    `).run(
      newId('txn'),
      shopId,
      expenseId,
      summary,
      amountPaise,
      JSON.stringify({ signature, category }),
      now
    );

    return { expenseId, category, description: cleanDesc, amountPaise, summary };
  });
}

export function executePurchase(db, shopId, payload) {
  const {
    supplierId,
    items = [],
    paidRupees = null,
    source = 'voice',
    transcript = null,
    notes = '',
    idempotencyKey = null,
    signature = '',
  } = payload;

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one product is required for a purchase.');
  }

  return runInTransaction(db, () => {
    const now = new Date().toISOString();
    const supplier = supplierId
      ? db.prepare('SELECT * FROM suppliers WHERE id = ? AND shop_id = ?').get(supplierId, shopId)
      : db.prepare('SELECT * FROM suppliers WHERE shop_id = ? LIMIT 1').get(shopId);
    if (!supplier) throw new Error('Supplier not found.');

    let totalPaise = 0;
    const verified = [];
    for (const item of items) {
      const qty = assertPositiveFinite(item.quantity, 'Quantity');
      const prod = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(item.productId, shopId);
      if (!prod) throw new Error('Product not found.');
      const unitCostPaise = item.unitCostRupees !== undefined
        ? rupeesToPaise(assertPositiveFinite(item.unitCostRupees, 'Unit cost'))
        : prod.purchase_price_paise;
      const lineTotal = Math.round(qty * unitCostPaise);
      totalPaise += lineTotal;
      verified.push({ prod, qty, unitCostPaise, lineTotal });
    }

    const paidPaise = paidRupees !== null && paidRupees !== undefined
      ? Math.min(rupeesToPaise(assertNonNegativeFinite(paidRupees, 'Paid amount')), totalPaise)
      : totalPaise;
    const pendingPaise = totalPaise - paidPaise;
    const purchaseId = newId('pur');

    db.prepare(`
      INSERT INTO purchases (
        id, shop_id, supplier_id, supplier_name_snapshot,
        total_amount_paise, paid_amount_paise, pending_amount_paise,
        source, transcript, notes, idempotency_key, is_voided, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      purchaseId,
      shopId,
      supplier.id,
      supplier.name,
      totalPaise,
      paidPaise,
      pendingPaise,
      source,
      transcript,
      notes,
      idempotencyKey || newId('idem'),
      now
    );

    const insItem = db.prepare(`
      INSERT INTO purchase_items (id, purchase_id, product_id, product_name_snapshot, quantity, unit_cost_paise, line_total_paise)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const updStock = db.prepare('UPDATE products SET stock_qty = stock_qty + ?, updated_at = ? WHERE id = ? AND shop_id = ?');

    for (const v of verified) {
      insItem.run(newId('pitem'), purchaseId, v.prod.id, v.prod.name, v.qty, v.unitCostPaise, v.lineTotal);
      updStock.run(v.qty, now, v.prod.id, shopId);
    }

    db.prepare(`
      UPDATE suppliers SET
        pending_balance_paise = pending_balance_paise + ?,
        total_purchased_paise = total_purchased_paise + ?,
        total_paid_paise = total_paid_paise + ?,
        updated_at = ?
      WHERE id = ? AND shop_id = ?
    `).run(pendingPaise, totalPaise, paidPaise, now, supplier.id, shopId);

    const summary = `Purchase from ${supplier.name}: ${verified.map((v) => `${v.qty} ${v.prod.unit} ${v.prod.name}`).join(', ')}`;
    db.prepare(`
      INSERT INTO transaction_history (
        id, shop_id, entity_type, entity_id, action, summary, amount_paise, metadata_json, is_reversible, is_reversed, created_at
      ) VALUES (?, ?, 'purchase', ?, 'CREATED', ?, ?, ?, 1, 0, ?)
    `).run(
      newId('txn'),
      shopId,
      purchaseId,
      summary,
      totalPaise,
      JSON.stringify({ signature, supplierId: supplier.id }),
      now
    );

    return { purchaseId, supplierName: supplier.name, totalAmountPaise: totalPaise, paidAmountPaise: paidPaise, pendingAmountPaise: pendingPaise, summary };
  });
}

export function executeSupplierPayment(db, shopId, { supplierId, amountRupees, method = 'cash', notes = '' }) {
  const amountPaise = rupeesToPaise(assertPositiveFinite(amountRupees, 'Payment amount'));
  return runInTransaction(db, () => {
    const sup = db.prepare('SELECT * FROM suppliers WHERE id = ? AND shop_id = ?').get(supplierId, shopId);
    if (!sup) throw new Error('Supplier not found.');
    const now = new Date().toISOString();
    const prevBal = sup.pending_balance_paise;
    const newBal = Math.max(0, prevBal - amountPaise);
    const paymentId = newId('pay');

    db.prepare(`
      INSERT INTO payments (
        id, shop_id, direction, customer_id, supplier_id, party_name_snapshot,
        amount_paise, previous_balance_paise, new_balance_paise,
        method, source, notes, idempotency_key, is_voided, created_at
      ) VALUES (?, ?, 'OUT', NULL, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, 0, ?)
    `).run(paymentId, shopId, sup.id, sup.name, amountPaise, prevBal, newBal, method, notes, newId('idem'), now);

    db.prepare(`
      UPDATE suppliers SET
        pending_balance_paise = ?,
        total_paid_paise = total_paid_paise + ?,
        updated_at = ?
      WHERE id = ? AND shop_id = ?
    `).run(newBal, amountPaise, now, sup.id, shopId);

    const summary = `Paid supplier ${sup.name}`;
    db.prepare(`
      INSERT INTO transaction_history (
        id, shop_id, entity_type, entity_id, action, summary, amount_paise, metadata_json, is_reversible, is_reversed, created_at
      ) VALUES (?, ?, 'payment', ?, 'CREATED', ?, ?, ?, 1, 0, ?)
    `).run(newId('txn'), shopId, paymentId, summary, amountPaise, JSON.stringify({ direction: 'OUT', supplierId: sup.id }), now);

    return { paymentId, partyName: sup.name, amountPaise, newBalancePaise: newBal, summary };
  });
}

export function executeUndoTransaction(db, shopId, transactionHistoryId = null) {
  return runInTransaction(db, () => {
    const txn = transactionHistoryId
      ? db.prepare('SELECT * FROM transaction_history WHERE id = ? AND shop_id = ?').get(transactionHistoryId, shopId)
      : db
          .prepare(
            `SELECT * FROM transaction_history
             WHERE shop_id = ? AND is_reversible = 1 AND is_reversed = 0 AND action = 'CREATED'
             ORDER BY created_at DESC LIMIT 1`
          )
          .get(shopId);

    if (!txn) throw new Error('No reversible transaction found.');
    if (txn.is_reversed) throw new Error('This transaction has already been reversed.');

    const now = new Date().toISOString();

    if (txn.entity_type === 'sale') {
      const sale = db.prepare('SELECT * FROM sales WHERE id = ? AND shop_id = ?').get(txn.entity_id, shopId);
      if (!sale || sale.is_voided) throw new Error('Sale already voided.');
      const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(sale.id);
      for (const item of items) {
        db.prepare('UPDATE products SET stock_qty = stock_qty + ?, updated_at = ? WHERE id = ? AND shop_id = ?')
          .run(item.quantity, now, item.product_id, shopId);
      }
      if (sale.customer_id) {
        db.prepare(`
          UPDATE customers SET
            outstanding_balance_paise = MAX(0, outstanding_balance_paise - ?),
            total_billed_paise = MAX(0, total_billed_paise - ?),
            total_paid_paise = MAX(0, total_paid_paise - ?),
            updated_at = ?
          WHERE id = ? AND shop_id = ?
        `).run(sale.pending_amount_paise, sale.total_amount_paise, sale.paid_amount_paise, now, sale.customer_id, shopId);
      }
      db.prepare('UPDATE sales SET is_voided = 1, voided_at = ? WHERE id = ?').run(now, sale.id);
    } else if (txn.entity_type === 'payment') {
      const pay = db.prepare('SELECT * FROM payments WHERE id = ? AND shop_id = ?').get(txn.entity_id, shopId);
      if (!pay || pay.is_voided) throw new Error('Payment already voided.');
      if (pay.direction === 'IN' && pay.customer_id) {
        db.prepare(`
          UPDATE customers SET
            outstanding_balance_paise = outstanding_balance_paise + ?,
            total_paid_paise = MAX(0, total_paid_paise - ?),
            updated_at = ?
          WHERE id = ? AND shop_id = ?
        `).run(pay.amount_paise, pay.amount_paise, now, pay.customer_id, shopId);
      } else if (pay.direction === 'OUT' && pay.supplier_id) {
        db.prepare(`
          UPDATE suppliers SET
            pending_balance_paise = pending_balance_paise + ?,
            total_paid_paise = MAX(0, total_paid_paise - ?),
            updated_at = ?
          WHERE id = ? AND shop_id = ?
        `).run(pay.amount_paise, pay.amount_paise, now, pay.supplier_id, shopId);
      }
      db.prepare('UPDATE payments SET is_voided = 1, voided_at = ? WHERE id = ?').run(now, pay.id);
    } else if (txn.entity_type === 'expense') {
      const exp = db.prepare('SELECT * FROM expenses WHERE id = ? AND shop_id = ?').get(txn.entity_id, shopId);
      if (!exp || exp.is_voided) throw new Error('Expense already voided.');
      db.prepare('UPDATE expenses SET is_voided = 1, voided_at = ? WHERE id = ?').run(now, exp.id);
    } else if (txn.entity_type === 'purchase') {
      const pur = db.prepare('SELECT * FROM purchases WHERE id = ? AND shop_id = ?').get(txn.entity_id, shopId);
      if (!pur || pur.is_voided) throw new Error('Purchase already voided.');
      const items = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?').all(pur.id);
      for (const item of items) {
        db.prepare('UPDATE products SET stock_qty = MAX(0, stock_qty - ?), updated_at = ? WHERE id = ? AND shop_id = ?')
          .run(item.quantity, now, item.product_id, shopId);
      }
      if (pur.supplier_id) {
        db.prepare(`
          UPDATE suppliers SET
            pending_balance_paise = MAX(0, pending_balance_paise - ?),
            total_purchased_paise = MAX(0, total_purchased_paise - ?),
            total_paid_paise = MAX(0, total_paid_paise - ?),
            updated_at = ?
          WHERE id = ? AND shop_id = ?
        `).run(pur.pending_amount_paise, pur.total_amount_paise, pur.paid_amount_paise, now, pur.supplier_id, shopId);
      }
      db.prepare('UPDATE purchases SET is_voided = 1, voided_at = ? WHERE id = ?').run(now, pur.id);
    } else {
      throw new Error(`Reversal for ${txn.entity_type} is not supported.`);
    }

    db.prepare('UPDATE transaction_history SET is_reversed = 1 WHERE id = ?').run(txn.id);
    db.prepare(`
      INSERT INTO transaction_history (
        id, shop_id, entity_type, entity_id, action, summary, amount_paise, metadata_json, is_reversible, is_reversed, created_at
      ) VALUES (?, ?, 'reversal', ?, 'REVERSED', ?, ?, ?, 0, 1, ?)
    `).run(newId('txn'), shopId, txn.entity_id, `Reversed: ${txn.summary}`, txn.amount_paise, JSON.stringify({ reversedTxnId: txn.id }), now);

    return { reversedTxnId: txn.id, entityType: txn.entity_type, summary: txn.summary, amountPaise: txn.amount_paise };
  });
}

export function resolveVoiceQuery(db, shopId, { sessionId = 'default', queryParams, language }) {
  const now = new Date().toISOString();
  const dash = getDashboardData(db, shopId);

  if (queryParams.intent === 'stock_query') {
    const product = queryParams.productId
      ? listProducts(db, shopId).find((p) => p.id === queryParams.productId)
      : null;

    const resultPayload = {
      product: product
        ? {
            id: product.id,
            name: product.name,
            unit: product.unit,
            stock_qty: product.stockQty,
            min_stock_qty: product.minStockQty,
          }
        : null,
      lowStockProducts: dash.lowStockProducts.map((p) => ({
        id: p.id,
        name: p.name,
        unit: p.unit,
        stock_qty: p.stockQty,
        min_stock_qty: p.minStockQty,
      })),
    };

    upsertContext(db, { sessionId, shopId, intent: 'stock_query', language, productId: product?.id || null });
    return resultPayload;
  }

  if (queryParams.intent === 'credit_query') {
    const customer = queryParams.customerId
      ? db.prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?').get(queryParams.customerId, shopId)
      : null;
    const debtors = db
      .prepare(
        `SELECT * FROM customers
         WHERE shop_id = ? AND outstanding_balance_paise > 0
         ORDER BY outstanding_balance_paise DESC, name ASC`
      )
      .all(shopId);

    upsertContext(db, { sessionId, shopId, intent: 'credit_query', language, customerId: customer?.id || null });
    return {
      customer,
      debtors: debtors.map((d) => ({
        id: d.id,
        name: d.name,
        phone: d.phone,
        outstanding_balance_paise: d.outstanding_balance_paise,
        outstandingBalanceRupees: paiseToRupees(d.outstanding_balance_paise),
      })),
      totalCreditPaise: dash.metrics.outstandingCreditPaise,
    };
  }

  // Report query
  upsertContext(db, {
    sessionId,
    shopId,
    intent: 'report_query',
    language,
    metric: queryParams.metric || 'sales',
    period: queryParams.period || 'today',
  });

  return {
    metric: queryParams.metric || 'sales',
    period: queryParams.period || 'today',
    stats: {
      todaySalesPaise: dash.metrics.todaySalesPaise,
      yesterdaySalesPaise: dash.metrics.yesterdaySalesPaise,
      todayExpensesPaise: dash.metrics.todayExpensesPaise,
      estimatedProfitPaise: dash.metrics.estimatedProfitPaise,
      bestSellingToday: dash.bestSellingToday,
    },
    timestamp: now,
  };
}

function upsertContext(db, { sessionId, shopId, intent, language, metric = null, period = null, customerId = null, productId = null }) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO conversation_contexts (
      session_id, shop_id, last_intent, last_language, last_metric, last_period, last_customer_id, last_product_id, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
      last_intent = excluded.last_intent,
      last_language = excluded.last_language,
      last_metric = COALESCE(excluded.last_metric, last_metric),
      last_period = COALESCE(excluded.last_period, last_period),
      last_customer_id = COALESCE(excluded.last_customer_id, last_customer_id),
      last_product_id = COALESCE(excluded.last_product_id, last_product_id),
      updated_at = excluded.updated_at
  `).run(sessionId, shopId, intent, language, metric, period, customerId, productId, now);
}

export function listSales(db, shopId, limit = 50) {
  const sales = db
    .prepare('SELECT * FROM sales WHERE shop_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(shopId, limit);

  const itemsStmt = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?');
  return sales.map((s) => ({
    id: s.id,
    customerId: s.customer_id,
    customerName: s.customer_name_snapshot || 'Walk-in Customer',
    totalRupees: paiseToRupees(s.total_amount_paise),
    paidRupees: paiseToRupees(s.paid_amount_paise),
    pendingRupees: paiseToRupees(s.pending_amount_paise),
    paymentStatus: s.payment_status,
    source: s.source,
    transcript: s.transcript,
    isVoided: Boolean(s.is_voided),
    createdAt: s.created_at,
    items: itemsStmt.all(s.id).map((i) => ({
      id: i.id,
      productId: i.product_id,
      productName: i.product_name_snapshot,
      unit: i.unit_snapshot,
      quantity: roundQty(i.quantity),
      unitPriceRupees: paiseToRupees(i.unit_price_paise),
      lineTotalRupees: paiseToRupees(i.line_total_paise),
    })),
  }));
}

export function listExpenses(db, shopId) {
  return db
    .prepare('SELECT * FROM expenses WHERE shop_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(shopId)
    .map((e) => ({
      id: e.id,
      category: e.category,
      description: e.description,
      amountRupees: paiseToRupees(e.amount_paise),
      source: e.source,
      isVoided: Boolean(e.is_voided),
      createdAt: e.created_at,
    }));
}

export function listSuppliers(db, shopId) {
  const suppliers = db.prepare('SELECT * FROM suppliers WHERE shop_id = ? ORDER BY name ASC').all(shopId);
  const purchaseStmt = db.prepare('SELECT * FROM purchases WHERE shop_id = ? AND supplier_id = ? ORDER BY created_at DESC LIMIT 10');
  return suppliers.map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone,
    category: s.category,
    pendingBalanceRupees: paiseToRupees(s.pending_balance_paise),
    totalPurchasedRupees: paiseToRupees(s.total_purchased_paise),
    totalPaidRupees: paiseToRupees(s.total_paid_paise),
    recentPurchases: purchaseStmt.all(shopId, s.id).map((p) => ({
      id: p.id,
      totalRupees: paiseToRupees(p.total_amount_paise),
      paidRupees: paiseToRupees(p.paid_amount_paise),
      pendingRupees: paiseToRupees(p.pending_amount_paise),
      isVoided: Boolean(p.is_voided),
      createdAt: p.created_at,
    })),
  }));
}

export function getReports(db, shopId, period = 'daily') {
  const days = period === 'monthly' ? 30 : period === 'weekly' ? 7 : 1;
  const sinceIso = startOfDayIso(days - 1);

  const salesAgg = db
    .prepare(
      `SELECT
        COALESCE(SUM(total_amount_paise), 0) AS totalSales,
        COALESCE(SUM(paid_amount_paise), 0) AS salesCollected,
        COALESCE(SUM(pending_amount_paise), 0) AS creditExtended,
        COUNT(*) AS count
       FROM sales WHERE shop_id = ? AND is_voided = 0 AND created_at >= ?`
    )
    .get(shopId, sinceIso);

  const paymentsIn = db
    .prepare(
      `SELECT COALESCE(SUM(amount_paise), 0) AS total
       FROM payments WHERE shop_id = ? AND direction = 'IN' AND is_voided = 0 AND created_at >= ?`
    )
    .get(shopId, sinceIso);

  const expAgg = db
    .prepare(
      `SELECT COALESCE(SUM(amount_paise), 0) AS total
       FROM expenses WHERE shop_id = ? AND is_voided = 0 AND created_at >= ?`
    )
    .get(shopId, sinceIso);

  const cogsAgg = db
    .prepare(
      `SELECT COALESCE(SUM(ROUND(si.quantity * si.purchase_price_paise)), 0) AS totalCogs
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.shop_id = ? AND s.is_voided = 0 AND s.created_at >= ?`
    )
    .get(shopId, sinceIso);

  const totalOutstanding = db
    .prepare('SELECT COALESCE(SUM(outstanding_balance_paise), 0) AS total FROM customers WHERE shop_id = ?')
    .get(shopId);

  const bestSelling = db
    .prepare(
      `SELECT si.product_id AS productId, si.product_name_snapshot AS productName,
              si.unit_snapshot AS unit, SUM(si.quantity) AS totalQty,
              SUM(si.line_total_paise) AS revenuePaise
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.shop_id = ? AND s.is_voided = 0 AND s.created_at >= ?
       GROUP BY si.product_id
       ORDER BY revenuePaise DESC, totalQty DESC
       LIMIT 10`
    )
    .all(shopId, sinceIso)
    .map((r) => ({
      productId: r.productId,
      productName: r.productName,
      unit: r.unit,
      totalQty: roundQty(r.totalQty),
      revenueRupees: paiseToRupees(r.revenuePaise),
    }));

  // Smart Reordering Analysis (uses 7-day movement + current stock vs min stock)
  const sevenDaysAgo = startOfDayIso(6);
  const velocityRows = db
    .prepare(
      `SELECT si.product_id AS productId, SUM(si.quantity) AS soldLast7Days
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.shop_id = ? AND s.is_voided = 0 AND s.created_at >= ?
       GROUP BY si.product_id`
    )
    .all(shopId, sevenDaysAgo);
  const velocityMap = new Map(velocityRows.map((v) => [v.productId, Number(v.soldLast7Days || 0)]));

  const products = db.prepare('SELECT * FROM products WHERE shop_id = ? ORDER BY name ASC').all(shopId);
  const reorderSuggestions = products
    .map((p) => {
      const sold7 = velocityMap.get(p.id) || 0;
      const avgDaily = Number((sold7 / 7).toFixed(2));
      const target7DayBuffer = Math.max(p.min_stock_qty * 2, Math.ceil(avgDaily * 7));
      const gap = target7DayBuffer - p.stock_qty;
      const isLowOrFast = p.stock_qty <= p.min_stock_qty || gap > 0;
      if (!isLowOrFast) return null;
      const suggestedQty = Math.max(Math.ceil(gap), p.min_stock_qty);
      return {
        productId: p.id,
        productName: p.name,
        unit: p.unit,
        currentStock: roundQty(p.stock_qty),
        minStockLevel: roundQty(p.min_stock_qty),
        soldLast7Days: roundQty(sold7),
        avgDailyMovement: avgDaily,
        suggestedReorderQty: suggestedQty,
        estimatedCostRupees: paiseToRupees(Math.round(suggestedQty * p.purchase_price_paise)),
        isEstimate: true,
        disclaimer: 'Estimated suggestion from current stock and 7-day sales velocity; not a guaranteed demand forecast.',
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.currentStock - a.minStockLevel - (b.currentStock - b.minStockLevel));

  const totalSalesPaise = Number(salesAgg.totalSales || 0);
  const totalCollectedPaise = Number(salesAgg.salesCollected || 0) + Number(paymentsIn.total || 0);
  const totalExpensesPaise = Number(expAgg.total || 0);
  const totalCogsPaise = Number(cogsAgg.totalCogs || 0);
  const estimatedProfitPaise = totalSalesPaise - totalCogsPaise - totalExpensesPaise;

  return {
    period,
    totals: {
      salesRupees: paiseToRupees(totalSalesPaise),
      collectedRupees: paiseToRupees(totalCollectedPaise),
      outstandingCreditRupees: paiseToRupees(totalOutstanding.total || 0),
      creditExtendedPeriodRupees: paiseToRupees(salesAgg.creditExtended || 0),
      expensesRupees: paiseToRupees(totalExpensesPaise),
      estimatedProfitRupees: paiseToRupees(estimatedProfitPaise),
      saleCount: Number(salesAgg.count || 0),
    },
    bestSelling,
    reorderSuggestions,
  };
}

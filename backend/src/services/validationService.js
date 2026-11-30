import { buildIdempotencySignature } from '../utils/ids.js';
import { formatINR, paiseToRupees, rupeesToPaise } from '../utils/money.js';

function checkRecentDuplicate(db, { shopId, entityType, signature }) {
  const cutoff = new Date(Date.now() - 90 * 1000).toISOString();
  const row = db
    .prepare(
      `SELECT id, summary, amount_paise, created_at FROM transaction_history
       WHERE shop_id = ? AND entity_type = ? AND is_reversed = 0 AND created_at >= ?
       AND metadata_json LIKE ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(shopId, entityType, cutoff, `%${signature}%`);
  return row || null;
}

export function validateExtractedIntent(db, { shop, extracted, customers, products, suppliers }) {
  const lang = extracted.language || shop.preferred_language || 'en';
  const symbol = shop.currency_symbol || '₹';
  const highThreshold = shop.high_amount_threshold_paise || 500000;

  // 1. Confidence & unclear speech gate
  if (extracted.intent === 'unclear' || (extracted.confidence ?? 0) < 0.65) {
    return {
      stage: 'clarify',
      valid: false,
      requiresConfirmation: false,
      intent: extracted.intent,
      language: lang,
      confidence: extracted.confidence ?? 0,
      clarificationCode: extracted.clarificationReason || 'unclear_speech',
      warnings: [],
    };
  }

  // Spoken yes/no/undo pass directly through
  if (extracted.intent === 'confirm_yes' || extracted.intent === 'confirm_no') {
    return {
      stage: 'confirm_signal',
      valid: true,
      requiresConfirmation: false,
      intent: extracted.intent,
      language: lang,
      confidence: extracted.confidence,
      warnings: [],
    };
  }

  // Read-only queries require no confirmation
  if (['stock_query', 'credit_query', 'report_query'].includes(extracted.intent)) {
    return {
      stage: 'query',
      valid: true,
      requiresConfirmation: false,
      intent: extracted.intent,
      language: lang,
      confidence: extracted.confidence,
      queryParams: extracted,
      warnings: [],
    };
  }

  // Undo requires explicit confirmation of the last reversible transaction
  if (extracted.intent === 'undo') {
    const lastTxn = db
      .prepare(
        `SELECT * FROM transaction_history
         WHERE shop_id = ? AND is_reversible = 1 AND is_reversed = 0 AND action = 'CREATED'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(shop.id);

    if (!lastTxn) {
      return {
        stage: 'clarify',
        valid: false,
        requiresConfirmation: false,
        intent: 'undo',
        language: lang,
        clarificationCode: 'nothing_to_undo',
        warnings: [],
      };
    }

    return {
      stage: 'confirm',
      valid: true,
      requiresConfirmation: true,
      intent: 'undo',
      language: lang,
      confidence: extracted.confidence,
      preview: {
        type: 'undo',
        transactionId: lastTxn.id,
        entityType: lastTxn.entity_type,
        entityId: lastTxn.entity_id,
        summary: lastTxn.summary,
        amountRupees: paiseToRupees(lastTxn.amount_paise),
        amountFormatted: formatINR(lastTxn.amount_paise, symbol),
        createdAt: lastTxn.created_at,
      },
      warnings: [
        {
          code: 'undo_confirmation',
          severity: 'warning',
          message: `Reversing "${lastTxn.summary}" will restore balances and inventory.`,
        },
      ],
    };
  }

  // 2. SALE validation
  if (extracted.intent === 'sale') {
    const productMap = new Map(products.map((p) => [p.id, p]));

    if (!extracted.items || extracted.items.length === 0) {
      return {
        stage: 'clarify',
        valid: false,
        requiresConfirmation: false,
        intent: 'sale',
        language: lang,
        clarificationCode: extracted.missingQtyProducts?.length ? 'missing_quantity' : 'missing_items',
        missingProducts: extracted.missingQtyProducts || [],
        warnings: [],
      };
    }

    const warnings = [];
    const lineItems = [];
    let catalogTotalPaise = 0;

    for (const item of extracted.items) {
      const prod = productMap.get(item.productId);
      if (!prod) {
        return {
          stage: 'clarify',
          valid: false,
          requiresConfirmation: false,
          intent: 'sale',
          language: lang,
          clarificationCode: 'unknown_product',
          unknownProduct: item.productName,
          warnings: [],
        };
      }
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        return {
          stage: 'clarify',
          valid: false,
          requiresConfirmation: false,
          intent: 'sale',
          language: lang,
          clarificationCode: 'invalid_quantity',
          warnings: [],
        };
      }

      const lineTotalPaise = Math.round(item.quantity * prod.selling_price_paise);
      catalogTotalPaise += lineTotalPaise;

      if (prod.stock_qty < item.quantity) {
        warnings.push({
          code: 'insufficient_stock',
          severity: 'warning',
          message: `Only ${prod.stock_qty} ${prod.unit} of ${prod.name} in stock (requested ${item.quantity}).`,
        });
      }

      lineItems.push({
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit,
        quantity: item.quantity,
        unitPriceRupees: paiseToRupees(prod.selling_price_paise),
        unitPricePaise: prod.selling_price_paise,
        lineTotalRupees: paiseToRupees(lineTotalPaise),
        lineTotalPaise,
        availableStock: prod.stock_qty,
      });
    }

    const spokenTotalPaise = extracted.spokenTotal !== null && extracted.spokenTotal !== undefined
      ? rupeesToPaise(extracted.spokenTotal)
      : null;

    if (spokenTotalPaise !== null && spokenTotalPaise !== catalogTotalPaise) {
      warnings.push({
        code: 'price_mismatch',
        severity: 'warning',
        message: `Catalog total is ${formatINR(catalogTotalPaise, symbol)}, while ${formatINR(spokenTotalPaise, symbol)} was spoken. Verify before saving.`,
      });
    }

    const totalPaise = catalogTotalPaise;
    let tenderedPaise = null;
    let paymentConfirmed = false;

    if (extracted.paidAmount !== null && extracted.paidAmount !== undefined) {
      tenderedPaise = rupeesToPaise(extracted.paidAmount);
      paymentConfirmed = true;
    } else if (extracted.explicitCredit) {
      tenderedPaise = 0;
      paymentConfirmed = true;
    } else if (extracted.explicitFullPaid) {
      tenderedPaise = totalPaise;
      paymentConfirmed = true;
    } else {
      // Never guess whether the amount was actually paid when not stated!
      warnings.push({
        code: 'payment_unconfirmed',
        severity: 'warning',
        message: `Payment not confirmed yet. Did customer pay ${formatINR(totalPaise, symbol)}, pay partially, or put it on credit?`,
      });
    }

    const effectivePaidPaise = tenderedPaise !== null ? Math.min(Math.max(0, tenderedPaise), totalPaise) : 0;
    const pendingPaise = tenderedPaise !== null ? totalPaise - effectivePaidPaise : totalPaise;
    const changeToReturnPaise = tenderedPaise !== null && tenderedPaise > totalPaise ? tenderedPaise - totalPaise : 0;

    if (changeToReturnPaise > 0) {
      warnings.push({
        code: 'change_to_return',
        severity: 'info',
        message: `Customer tendered ${formatINR(tenderedPaise, symbol)} for ${formatINR(totalPaise, symbol)} bill — Return balance change: ${formatINR(changeToReturnPaise, symbol)}.`,
      });
    }

    // Unknown customer guard
    const matchedCustomer = extracted.customerId
      ? customers.find((c) => c.id === extracted.customerId)
      : null;
    const isNewCustomer = Boolean(extracted.customerName && !matchedCustomer);
    if (isNewCustomer) {
      warnings.push({
        code: 'new_customer_required',
        severity: 'warning',
        message: `New customer, ${extracted.customerName}. Add?`,
      });
    }

    if (totalPaise >= highThreshold) {
      warnings.push({
        code: 'high_amount',
        severity: 'warning',
        message: `Unusually large amount (${formatINR(totalPaise, symbol)}). Please double-check before confirming.`,
      });
    }

    const signature = buildIdempotencySignature({
      intent: 'sale',
      customer: matchedCustomer?.id || extracted.customerName || 'walkin',
      items: lineItems.map((i) => [i.productId, i.quantity]),
      totalPaise,
      paidPaise: effectivePaidPaise,
    });
    const duplicate = checkRecentDuplicate(db, { shopId: shop.id, entityType: 'sale', signature });
    if (duplicate) {
      warnings.push({
        code: 'possible_duplicate',
        severity: 'warning',
        message: `Similar sale recorded seconds ago: "${duplicate.summary}". Confirm only if this is a second order.`,
      });
    }

    return {
      stage: 'confirm',
      valid: true,
      requiresConfirmation: true,
      intent: 'sale',
      language: lang,
      confidence: extracted.confidence,
      signature,
      warnings,
      preview: {
        type: 'sale',
        customerId: matchedCustomer?.id || null,
        customerName: matchedCustomer?.name || extracted.customerName || 'Walk-in Customer',
        isNewCustomer,
        createCustomer: false, // Must be explicitly approved when isNewCustomer is true
        paymentConfirmed,
        existingBalanceRupees: matchedCustomer ? paiseToRupees(matchedCustomer.outstanding_balance_paise) : 0,
        items: lineItems,
        totalRupees: paiseToRupees(totalPaise),
        tenderedRupees: tenderedPaise !== null ? paiseToRupees(tenderedPaise) : null,
        paidRupees: paiseToRupees(effectivePaidPaise),
        pendingRupees: paiseToRupees(pendingPaise),
        changeToReturnRupees: paiseToRupees(changeToReturnPaise),
        spokenTotalRupees: spokenTotalPaise !== null ? paiseToRupees(spokenTotalPaise) : null,
        projectedCustomerBalanceRupees: matchedCustomer
          ? paiseToRupees(matchedCustomer.outstanding_balance_paise + pendingPaise)
          : paiseToRupees(pendingPaise),
        transcript: extracted.transcript,
        language: lang,
      },
    };
  }

  // 3. PAYMENT RECEIVED validation
  if (extracted.intent === 'payment_received') {
    if (!extracted.customerName) {
      return {
        stage: 'clarify',
        valid: false,
        requiresConfirmation: false,
        intent: 'payment_received',
        language: lang,
        clarificationCode: 'missing_customer',
        warnings: [],
      };
    }

    if (extracted.amount === null || extracted.amount === undefined || extracted.amount <= 0) {
      return {
        stage: 'clarify',
        valid: false,
        requiresConfirmation: false,
        intent: 'payment_received',
        language: lang,
        clarificationCode: 'missing_amount',
        customerName: extracted.customerName,
        warnings: [],
      };
    }

    const matchedCustomer = extracted.customerId
      ? customers.find((c) => c.id === extracted.customerId)
      : null;

    if (!matchedCustomer) {
      return {
        stage: 'clarify',
        valid: false,
        requiresConfirmation: false,
        intent: 'payment_received',
        language: lang,
        clarificationCode: 'unknown_customer_payment',
        customerName: extracted.customerName,
        warnings: [
          {
            code: 'new_customer_required',
            severity: 'warning',
            message: `New customer, ${extracted.customerName}. Add?`,
          },
        ],
      };
    }

    const amountPaise = rupeesToPaise(extracted.amount);
    const warnings = [];
    if (amountPaise > matchedCustomer.outstanding_balance_paise) {
      warnings.push({
        code: 'exceeds_outstanding',
        severity: 'warning',
        message: `${matchedCustomer.name}'s pending credit is ${formatINR(matchedCustomer.outstanding_balance_paise, symbol)}, which is less than ${formatINR(amountPaise, symbol)}.`,
      });
    }
    if (amountPaise >= highThreshold) {
      warnings.push({
        code: 'high_amount',
        severity: 'warning',
        message: `Large payment (${formatINR(amountPaise, symbol)}). Please confirm carefully.`,
      });
    }

    const signature = buildIdempotencySignature({
      intent: 'payment_received',
      customerId: matchedCustomer.id,
      amountPaise,
    });
    const duplicate = checkRecentDuplicate(db, { shopId: shop.id, entityType: 'payment', signature });
    if (duplicate) {
      warnings.push({
        code: 'possible_duplicate',
        severity: 'warning',
        message: `A payment of ${formatINR(amountPaise, symbol)} for ${matchedCustomer.name} was just saved.`,
      });
    }

    const newBalancePaise = Math.max(0, matchedCustomer.outstanding_balance_paise - amountPaise);
    return {
      stage: 'confirm',
      valid: true,
      requiresConfirmation: true,
      intent: 'payment_received',
      language: lang,
      confidence: extracted.confidence,
      signature,
      warnings,
      preview: {
        type: 'payment_received',
        customerId: matchedCustomer.id,
        customerName: matchedCustomer.name,
        amountRupees: paiseToRupees(amountPaise),
        previousBalanceRupees: paiseToRupees(matchedCustomer.outstanding_balance_paise),
        newBalanceRupees: paiseToRupees(newBalancePaise),
        method: 'cash',
        transcript: extracted.transcript,
        language: lang,
      },
    };
  }

  // 4. EXPENSE validation
  if (extracted.intent === 'expense') {
    if (extracted.amount === null || extracted.amount === undefined || extracted.amount <= 0) {
      return {
        stage: 'clarify',
        valid: false,
        requiresConfirmation: false,
        intent: 'expense',
        language: lang,
        clarificationCode: 'missing_amount',
        warnings: [],
      };
    }

    const amountPaise = rupeesToPaise(extracted.amount);
    const warnings = [];
    if (amountPaise >= highThreshold) {
      warnings.push({
        code: 'high_amount',
        severity: 'warning',
        message: `Large expense (${formatINR(amountPaise, symbol)}). Confirm carefully.`,
      });
    }

    const signature = buildIdempotencySignature({
      intent: 'expense',
      category: extracted.category || 'Other',
      amountPaise,
    });
    const duplicate = checkRecentDuplicate(db, { shopId: shop.id, entityType: 'expense', signature });
    if (duplicate) {
      warnings.push({
        code: 'possible_duplicate',
        severity: 'warning',
        message: `Similar expense saved just now (${duplicate.summary}).`,
      });
    }

    return {
      stage: 'confirm',
      valid: true,
      requiresConfirmation: true,
      intent: 'expense',
      language: lang,
      confidence: extracted.confidence,
      signature,
      warnings,
      preview: {
        type: 'expense',
        category: extracted.category || 'Other',
        description: extracted.description || extracted.transcript,
        amountRupees: paiseToRupees(amountPaise),
        transcript: extracted.transcript,
        language: lang,
      },
    };
  }

  // 5. PURCHASE (Supplier restock) validation
  if (extracted.intent === 'purchase') {
    if (!extracted.items || extracted.items.length === 0) {
      return {
        stage: 'clarify',
        valid: false,
        requiresConfirmation: false,
        intent: 'purchase',
        language: lang,
        clarificationCode: 'missing_items',
        warnings: [],
      };
    }
    const productMap = new Map(products.map((p) => [p.id, p]));
    let totalCostPaise = 0;
    const lineItems = extracted.items.map((item) => {
      const prod = productMap.get(item.productId);
      const lineTotal = Math.round(item.quantity * prod.purchase_price_paise);
      totalCostPaise += lineTotal;
      return {
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit,
        quantity: item.quantity,
        unitCostRupees: paiseToRupees(prod.purchase_price_paise),
        lineTotalRupees: paiseToRupees(lineTotal),
      };
    });

    const matchedSupplier = extracted.supplierId
      ? suppliers.find((s) => s.id === extracted.supplierId)
      : suppliers[0] || null;
    const paidPaise = extracted.paidAmount !== null && extracted.paidAmount !== undefined
      ? Math.min(rupeesToPaise(extracted.paidAmount), totalCostPaise)
      : totalCostPaise;

    return {
      stage: 'confirm',
      valid: true,
      requiresConfirmation: true,
      intent: 'purchase',
      language: lang,
      confidence: extracted.confidence,
      signature: buildIdempotencySignature({ intent: 'purchase', items: lineItems.map((i) => [i.productId, i.quantity]), totalCostPaise }),
      warnings: [],
      preview: {
        type: 'purchase',
        supplierId: matchedSupplier?.id || null,
        supplierName: matchedSupplier?.name || extracted.supplierName || 'Wholesale Supplier',
        items: lineItems,
        totalRupees: paiseToRupees(totalCostPaise),
        paidRupees: paiseToRupees(paidPaise),
        pendingRupees: paiseToRupees(totalCostPaise - paidPaise),
        transcript: extracted.transcript,
        language: lang,
      },
    };
  }

  return {
    stage: 'clarify',
    valid: false,
    requiresConfirmation: false,
    intent: 'unclear',
    language: lang,
    clarificationCode: 'unclear_speech',
    warnings: [],
  };
}

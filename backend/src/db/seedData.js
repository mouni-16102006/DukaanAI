import { newId, normalizeText } from '../utils/ids.js';
import { rupeesToPaise } from '../utils/money.js';

export const DEFAULT_SHOP_ID = 'shop-default-1';

function isoAtOffset({ daysAgo = 0, hour = 10, minute = 0 }) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function seedDatabase(db, { forceReset = false } = {}) {
  if (forceReset) {
    db.exec(`
      DELETE FROM conversation_contexts;
      DELETE FROM transaction_history;
      DELETE FROM expenses;
      DELETE FROM payments;
      DELETE FROM purchase_items;
      DELETE FROM purchases;
      DELETE FROM sale_items;
      DELETE FROM sales;
      DELETE FROM product_aliases;
      DELETE FROM products;
      DELETE FROM suppliers;
      DELETE FROM customers;
      DELETE FROM users;
      DELETE FROM shops;
    `);
  }

  const existingShop = db.prepare('SELECT id FROM shops WHERE id = ?').get(DEFAULT_SHOP_ID);
  if (existingShop) {
    return { seeded: false, shopId: DEFAULT_SHOP_ID };
  }

  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO shops (
      id, name, owner_name, preferred_language, currency, currency_symbol,
      business_type, city, phone, onboarding_completed, high_amount_threshold_paise,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    DEFAULT_SHOP_ID,
    'Sri Murugan Kirana Store',
    'Karthik Sundaram',
    'tanglish',
    'INR',
    '₹',
    'Kirana & General Store',
    'Chennai',
    '98401 23456',
    0,
    rupeesToPaise(5000),
    now,
    now
  );

  db.prepare(`
    INSERT INTO users (id, shop_id, name, role, preferred_language, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('user-owner-1', DEFAULT_SHOP_ID, 'Karthik Sundaram', 'owner', 'tanglish', now);

  // 5 Demonstration Customers (Ramesh starts at ₹0 pending so Workflow 1 makes his balance exact ₹200)
  const customers = [
    {
      id: 'cust-ramesh',
      name: 'Ramesh',
      phone: '98402 11101',
      notes: 'Regular customer, buys rice and cooking oil weekly',
      balance: 0,
      billed: 1200,
      paid: 1200,
      lastAt: isoAtOffset({ daysAgo: 3, hour: 17, minute: 30 }),
    },
    {
      id: 'cust-suresh',
      name: 'Suresh',
      phone: '98402 11102',
      notes: 'Nearby tea stall owner',
      balance: 850,
      billed: 2450,
      paid: 1600,
      lastAt: isoAtOffset({ daysAgo: 1, hour: 11, minute: 15 }),
    },
    {
      id: 'cust-lakshmi',
      name: 'Lakshmi',
      phone: '98402 11103',
      notes: 'Monthly household groceries',
      balance: 620,
      billed: 1820,
      paid: 1200,
      lastAt: isoAtOffset({ daysAgo: 2, hour: 18, minute: 45 }),
    },
    {
      id: 'cust-murugan',
      name: 'Murugan',
      phone: '98402 11104',
      notes: 'Auto stand regular',
      balance: 450,
      billed: 1150,
      paid: 700,
      lastAt: isoAtOffset({ daysAgo: 1, hour: 9, minute: 20 }),
    },
    {
      id: 'cust-priya',
      name: 'Priya',
      phone: '98402 11105',
      notes: 'Apartment block B customer',
      balance: 180,
      billed: 780,
      paid: 600,
      lastAt: isoAtOffset({ daysAgo: 4, hour: 19, minute: 10 }),
    },
  ];

  const insertCustomer = db.prepare(`
    INSERT INTO customers (
      id, shop_id, name, normalized_name, phone, notes,
      outstanding_balance_paise, total_billed_paise, total_paid_paise,
      last_transaction_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const c of customers) {
    insertCustomer.run(
      c.id,
      DEFAULT_SHOP_ID,
      c.name,
      normalizeText(c.name),
      c.phone,
      c.notes,
      rupeesToPaise(c.balance),
      rupeesToPaise(c.billed),
      rupeesToPaise(c.paid),
      c.lastAt,
      now,
      now
    );
  }

  // 10 Demonstration Products (Prices aligned so 2kg Rice + 1 Oil packet = ₹300)
  const products = [
    {
      id: 'prod-rice',
      name: 'Rice',
      category: 'Grains & Staples',
      unit: 'kg',
      purchase: 48,
      selling: 60,
      stock: 42,
      minStock: 15,
      aliases: [
        ['rice', 'en'],
        ['arisi', 'tanglish'],
        ['ponni arisi', 'tanglish'],
        ['ponni rice', 'en'],
        ['saapadu arisi', 'tanglish'],
        ['pachai arisi', 'tanglish'],
        ['pacharisi', 'tanglish'],
        ['puzhungal arisi', 'tanglish'],
        ['samba arisi', 'tanglish'],
        ['idli arisi', 'tanglish'],
        ['chawal', 'hinglish'],
        ['biyyam', 'multi'],
        ['அரிசி', 'ta'],
        ['பொன்னி அரிசி', 'ta'],
        ['பச்சரிசி', 'ta'],
        ['புழுங்கல் அரிசி', 'ta'],
        ['சாப்பாட்டு அரிசி', 'ta'],
        ['चावल', 'hi'],
      ],
    },
    {
      id: 'prod-oil',
      name: 'Cooking Oil',
      category: 'Cooking Essentials',
      unit: 'packet',
      purchase: 155,
      selling: 180,
      stock: 3, // Low stock intentionally for "Oil packet stock evlo irukku?" -> "Only 3 oil packets are available."
      minStock: 6,
      aliases: [
        ['cooking oil', 'en'],
        ['oil', 'en'],
        ['oil packet', 'en'],
        ['oil packets', 'en'],
        ['ennai', 'tanglish'],
        ['samayal ennai', 'tanglish'],
        ['samyal ennai', 'tanglish'],
        ['nalla ennai', 'tanglish'],
        ['nallennai', 'tanglish'],
        ['kadalai ennai', 'tanglish'],
        ['sunflower oil', 'en'],
        ['refined oil', 'en'],
        ['gold winner', 'en'],
        ['tel', 'hinglish'],
        ['எண்ணெய்', 'ta'],
        ['சமையல் எண்ணெய்', 'ta'],
        ['நல்லெண்ணெய்', 'ta'],
        ['கடலை எண்ணெய்', 'ta'],
        ['तेल', 'hi'],
      ],
    },
    {
      id: 'prod-dal',
      name: 'Toor Dal',
      category: 'Pulses',
      unit: 'kg',
      purchase: 118,
      selling: 145,
      stock: 18,
      minStock: 8,
      aliases: [
        ['toor dal', 'en'],
        ['dal', 'hinglish'],
        ['paruppu', 'tanglish'],
        ['thuvaram paruppu', 'tanglish'],
        ['thooram paruppu', 'tanglish'],
        ['sambar paruppu', 'tanglish'],
        ['arhar dal', 'hinglish'],
        ['பருப்பு', 'ta'],
        ['துவரம் பருப்பு', 'ta'],
        ['சாம்பார் பருப்பு', 'ta'],
        ['दाल', 'hi'],
      ],
    },
    {
      id: 'prod-milk',
      name: 'Milk',
      category: 'Dairy',
      unit: 'packet',
      purchase: 23,
      selling: 28,
      stock: 4, // Low stock
      minStock: 10,
      aliases: [
        ['milk', 'en'],
        ['milk packet', 'en'],
        ['paal', 'tanglish'],
        ['paal packet', 'tanglish'],
        ['aavin paal', 'tanglish'],
        ['aavin milk', 'en'],
        ['doodh', 'hinglish'],
        ['பால்', 'ta'],
        ['பால் பாக்கெட்', 'ta'],
        ['ஆவின் பால்', 'ta'],
        ['दूध', 'hi'],
      ],
    },
    {
      id: 'prod-sugar',
      name: 'Sugar',
      category: 'Grains & Staples',
      unit: 'kg',
      purchase: 38,
      selling: 46,
      stock: 25,
      minStock: 10,
      aliases: [
        ['sugar', 'en'],
        ['sarkarai', 'tanglish'],
        ['sakkarai', 'tanglish'],
        ['chakkara', 'tanglish'],
        ['naatu sarkarai', 'tanglish'],
        ['chini', 'hinglish'],
        ['cheeni', 'hinglish'],
        ['சர்க்கரை', 'ta'],
        ['சக்கரை', 'ta'],
        ['நாட்டு சர்க்கரை', 'ta'],
        ['चीनी', 'hi'],
      ],
    },
    {
      id: 'prod-tea',
      name: 'Tea Powder',
      category: 'Beverages',
      unit: 'packet',
      purchase: 88,
      selling: 110,
      stock: 14,
      minStock: 5,
      aliases: [
        ['tea powder', 'en'],
        ['tea', 'en'],
        ['tea thool', 'tanglish'],
        ['tea thul', 'tanglish'],
        ['tea dust', 'en'],
        ['3 roses', 'en'],
        ['chakra gold', 'en'],
        ['chai patti', 'hinglish'],
        ['டீ தூள்', 'ta'],
        ['தேயிலை தூள்', 'ta'],
        ['தேயிலை', 'ta'],
        ['चाय पत्ती', 'hi'],
      ],
    },
    {
      id: 'prod-atta',
      name: 'Wheat Flour',
      category: 'Grains & Staples',
      unit: 'kg',
      purchase: 39,
      selling: 50,
      stock: 22,
      minStock: 8,
      aliases: [
        ['wheat flour', 'en'],
        ['atta', 'hinglish'],
        ['aata', 'hinglish'],
        ['godhumai maavu', 'tanglish'],
        ['kothumai maavu', 'tanglish'],
        ['godhumai', 'tanglish'],
        ['chapathi maavu', 'tanglish'],
        ['maavu', 'tanglish'],
        ['கோதுமை மாவு', 'ta'],
        ['மாவு', 'ta'],
        ['आटा', 'hi'],
      ],
    },
    {
      id: 'prod-salt',
      name: 'Salt',
      category: 'Cooking Essentials',
      unit: 'packet',
      purchase: 16,
      selling: 22,
      stock: 30,
      minStock: 8,
      aliases: [
        ['salt', 'en'],
        ['uppu', 'tanglish'],
        ['kal uppu', 'tanglish'],
        ['kalluppu', 'tanglish'],
        ['podi uppu', 'tanglish'],
        ['tata salt', 'en'],
        ['namak', 'hinglish'],
        ['உப்பு', 'ta'],
        ['கல் உப்பு', 'ta'],
        ['பொடி உப்பு', 'ta'],
        ['नमक', 'hi'],
      ],
    },
    {
      id: 'prod-biscuit',
      name: 'Biscuits',
      category: 'Snacks',
      unit: 'packet',
      purchase: 15,
      selling: 20,
      stock: 36,
      minStock: 12,
      aliases: [
        ['biscuits', 'en'],
        ['biscuit', 'en'],
        ['biscuit packet', 'en'],
        ['bisket', 'tanglish'],
        ['milk bikis', 'en'],
        ['marie gold', 'en'],
        ['parle g', 'en'],
        ['good day', 'en'],
        ['பிஸ்கட்', 'ta'],
        ['பிஸ்கெட்', 'ta'],
        ['बिस्कुट', 'hi'],
      ],
    },
    {
      id: 'prod-soap',
      name: 'Detergent Soap',
      category: 'Home Care',
      unit: 'bar',
      purchase: 20,
      selling: 26,
      stock: 4, // Low stock
      minStock: 8,
      aliases: [
        ['detergent soap', 'en'],
        ['detergent', 'en'],
        ['soap', 'en'],
        ['soapu', 'tanglish'],
        ['thuvaikira soap', 'tanglish'],
        ['thuvaikira soapu', 'tanglish'],
        ['thuvaikkira soap', 'tanglish'],
        ['thuni soap', 'tanglish'],
        ['washing soap', 'en'],
        ['bar soap', 'en'],
        ['rin soap', 'en'],
        ['vim soap', 'en'],
        ['sabun', 'hinglish'],
        ['துவைக்கிற சோப்பு', 'ta'],
        ['துணி சோப்பு', 'ta'],
        ['சோப்பு', 'ta'],
        ['साबुन', 'hi'],
      ],
    },
  ];

  const insertProduct = db.prepare(`
    INSERT INTO products (
      id, shop_id, name, normalized_name, category, unit,
      purchase_price_paise, selling_price_paise, stock_qty, min_stock_qty,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAlias = db.prepare(`
    INSERT INTO product_aliases (
      id, shop_id, product_id, alias, normalized_alias, language, is_custom, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `);

  const productById = new Map();
  for (const p of products) {
    insertProduct.run(
      p.id,
      DEFAULT_SHOP_ID,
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
    productById.set(p.id, p);
    for (const [alias, lang] of p.aliases) {
      insertAlias.run(newId('alias'), DEFAULT_SHOP_ID, p.id, alias, normalizeText(alias), lang, now);
    }
  }

  // 3 Demonstration Suppliers
  const suppliers = [
    {
      id: 'sup-kaveri',
      name: 'Kaveri Agro Wholesale',
      phone: '98409 30001',
      category: 'Grains & Pulses',
      pending: 2400,
      purchased: 14400,
      paid: 12000,
    },
    {
      id: 'sup-annamalai',
      name: 'Sri Annamalai Oil Mills',
      phone: '98409 30002',
      category: 'Cooking Oils',
      pending: 1850,
      purchased: 8850,
      paid: 7000,
    },
    {
      id: 'sup-bharat',
      name: 'Bharat FMCG Distributors',
      phone: '98409 30003',
      category: 'Dairy, Snacks & Home Care',
      pending: 0,
      purchased: 6400,
      paid: 6400,
    },
  ];

  const insertSupplier = db.prepare(`
    INSERT INTO suppliers (
      id, shop_id, name, normalized_name, phone, category,
      pending_balance_paise, total_purchased_paise, total_paid_paise,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of suppliers) {
    insertSupplier.run(
      s.id,
      DEFAULT_SHOP_ID,
      s.name,
      normalizeText(s.name),
      s.phone,
      s.category,
      rupeesToPaise(s.pending),
      rupeesToPaise(s.purchased),
      rupeesToPaise(s.paid),
      now,
      now
    );
  }

  // Historical Sales (yesterday + earlier this week + earlier today)
  // Designed so Today's Sales > Yesterday's Sales and Rice is highest selling today!
  const seedSales = [
    // Today earlier (total = 1120 + 622 + 370 = ₹2,112)
    {
      id: 'seed-sale-t1',
      customerId: null,
      customerName: 'Walk-in Customer',
      paidRupees: 780,
      createdAt: isoAtOffset({ daysAgo: 0, hour: 8, minute: 30 }),
      items: [
        { productId: 'prod-rice', qty: 10 }, // ₹600
        { productId: 'prod-oil', qty: 1 },  // ₹180
      ],
    },
    {
      id: 'seed-sale-t2',
      customerId: 'cust-suresh',
      customerName: 'Suresh',
      paidRupees: 400,
      createdAt: isoAtOffset({ daysAgo: 0, hour: 9, minute: 45 }),
      items: [
        { productId: 'prod-milk', qty: 8 },  // ₹224
        { productId: 'prod-sugar', qty: 4 }, // ₹184
        { productId: 'prod-tea', qty: 2 },   // ₹220 -> total 628
      ],
    },
    {
      id: 'seed-sale-t3',
      customerId: null,
      customerName: 'Walk-in Customer',
      paidRupees: 520,
      createdAt: isoAtOffset({ daysAgo: 0, hour: 11, minute: 10 }),
      items: [
        { productId: 'prod-rice', qty: 5 },  // ₹300
        { productId: 'prod-tea', qty: 2 },   // ₹220 -> total 520
      ],
    },
    // Yesterday (total = 1045 + 610 = ₹1,655)
    {
      id: 'seed-sale-y1',
      customerId: 'cust-murugan',
      customerName: 'Murugan',
      paidRupees: 600,
      createdAt: isoAtOffset({ daysAgo: 1, hour: 9, minute: 20 }),
      items: [
        { productId: 'prod-rice', qty: 8 }, // ₹480
        { productId: 'prod-dal', qty: 3 },  // ₹435
        { productId: 'prod-biscuit', qty: 5 }, // ₹100 -> 1015
      ],
    },
    {
      id: 'seed-sale-y2',
      customerId: null,
      customerName: 'Walk-in Customer',
      paidRupees: 640,
      createdAt: isoAtOffset({ daysAgo: 1, hour: 18, minute: 15 }),
      items: [
        { productId: 'prod-oil', qty: 2 },  // ₹360
        { productId: 'prod-atta', qty: 4 }, // ₹200
        { productId: 'prod-biscuit', qty: 4 }, // ₹80 -> 640
      ],
    },
    // 2-5 days ago for weekly velocity and smart reorder calculations
    {
      id: 'seed-sale-w1',
      customerId: 'cust-lakshmi',
      customerName: 'Lakshmi',
      paidRupees: 900,
      createdAt: isoAtOffset({ daysAgo: 2, hour: 18, minute: 45 }),
      items: [
        { productId: 'prod-rice', qty: 10 }, // 600
        { productId: 'prod-dal', qty: 2 },   // 290
        { productId: 'prod-oil', qty: 2 },   // 360 -> 1250
      ],
    },
    {
      id: 'seed-sale-w2',
      customerId: 'cust-ramesh',
      customerName: 'Ramesh',
      paidRupees: 600,
      createdAt: isoAtOffset({ daysAgo: 3, hour: 17, minute: 30 }),
      items: [
        { productId: 'prod-rice', qty: 6 },  // 360
        { productId: 'prod-oil', qty: 1 },   // 180
        { productId: 'prod-soap', qty: 2 },  // 52
        { productId: 'prod-salt', qty: 1 },  // 22 -> 614 (settled)
      ],
    },
    {
      id: 'seed-sale-w3',
      customerId: null,
      customerName: 'Walk-in Customer',
      paidRupees: 720,
      createdAt: isoAtOffset({ daysAgo: 4, hour: 16, minute: 0 }),
      items: [
        { productId: 'prod-milk', qty: 12 }, // 336
        { productId: 'prod-soap', qty: 6 },  // 156
        { productId: 'prod-sugar', qty: 5 }, // 230 -> 722
      ],
    },
  ];

  const insertSale = db.prepare(`
    INSERT INTO sales (
      id, shop_id, customer_id, customer_name_snapshot,
      total_amount_paise, paid_amount_paise, pending_amount_paise,
      payment_status, source, transcript, language, notes, idempotency_key, is_voided, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'seed', NULL, 'tanglish', ?, ?, 0, ?)
  `);
  const insertSaleItem = db.prepare(`
    INSERT INTO sale_items (
      id, sale_id, product_id, product_name_snapshot, unit_snapshot,
      quantity, unit_price_paise, purchase_price_paise, line_total_paise
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertTxn = db.prepare(`
    INSERT INTO transaction_history (
      id, shop_id, entity_type, entity_id, action, summary, amount_paise,
      metadata_json, is_reversible, is_reversed, created_at
    ) VALUES (?, ?, ?, ?, 'CREATED', ?, ?, ?, ?, 0, ?)
  `);

  for (const s of seedSales) {
    let totalPaise = 0;
    const computedItems = s.items.map((item) => {
      const prod = productById.get(item.productId);
      const unitSellPaise = rupeesToPaise(prod.selling);
      const unitCostPaise = rupeesToPaise(prod.purchase);
      const lineTotalPaise = Math.round(item.qty * unitSellPaise);
      totalPaise += lineTotalPaise;
      return {
        prod,
        qty: item.qty,
        unitSellPaise,
        unitCostPaise,
        lineTotalPaise,
      };
    });

    const paidPaise = Math.min(rupeesToPaise(s.paidRupees), totalPaise);
    const pendingPaise = totalPaise - paidPaise;
    const status = pendingPaise === 0 ? 'paid' : paidPaise === 0 ? 'credit' : 'partial';

    insertSale.run(
      s.id,
      DEFAULT_SHOP_ID,
      s.customerId,
      s.customerName,
      totalPaise,
      paidPaise,
      pendingPaise,
      status,
      'Sample store history',
      `seed-${s.id}`,
      s.createdAt
    );

    for (const ci of computedItems) {
      insertSaleItem.run(
        newId('sitem'),
        s.id,
        ci.prod.id,
        ci.prod.name,
        ci.prod.unit,
        ci.qty,
        ci.unitSellPaise,
        ci.unitCostPaise,
        ci.lineTotalPaise
      );
    }

    insertTxn.run(
      newId('txn'),
      DEFAULT_SHOP_ID,
      'sale',
      s.id,
      `Sale to ${s.customerName} (${computedItems.map((i) => `${i.qty} ${i.prod.unit} ${i.prod.name}`).join(', ')})`,
      totalPaise,
      JSON.stringify({ seed: true, customerId: s.customerId }),
      0, // seed items non-reversible by default or mark reversible=0 so undo targets user's new actions cleanly
      s.createdAt
    );
  }

  // Historical supplier purchase
  const purchaseId = 'seed-pur-1';
  const purchaseTime = isoAtOffset({ daysAgo: 2, hour: 14, minute: 0 });
  db.prepare(`
    INSERT INTO purchases (
      id, shop_id, supplier_id, supplier_name_snapshot,
      total_amount_paise, paid_amount_paise, pending_amount_paise,
      source, notes, idempotency_key, is_voided, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'seed', ?, ?, 0, ?)
  `).run(
    purchaseId,
    DEFAULT_SHOP_ID,
    'sup-kaveri',
    'Kaveri Agro Wholesale',
    rupeesToPaise(4800),
    rupeesToPaise(2400),
    rupeesToPaise(2400),
    'Rice & Dal restock',
    'seed-pur-1',
    purchaseTime
  );
  db.prepare(`
    INSERT INTO purchase_items (
      id, purchase_id, product_id, product_name_snapshot, quantity, unit_cost_paise, line_total_paise
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(newId('pitem'), purchaseId, 'prod-rice', 'Rice', 50, rupeesToPaise(48), rupeesToPaise(2400));
  db.prepare(`
    INSERT INTO purchase_items (
      id, purchase_id, product_id, product_name_snapshot, quantity, unit_cost_paise, line_total_paise
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(newId('pitem'), purchaseId, 'prod-dal', 'Toor Dal', 20, rupeesToPaise(118), rupeesToPaise(2360));

  // Historical Expenses
  const expenses = [
    {
      id: 'seed-exp-1',
      category: 'Transport',
      description: 'Auto delivery freight from Koyambedu market',
      amount: 180,
      createdAt: isoAtOffset({ daysAgo: 0, hour: 7, minute: 30 }),
    },
    {
      id: 'seed-exp-2',
      category: 'Electricity',
      description: 'Shop EB meter recharge',
      amount: 450,
      createdAt: isoAtOffset({ daysAgo: 1, hour: 15, minute: 10 }),
    },
  ];
  const insertExp = db.prepare(`
    INSERT INTO expenses (
      id, shop_id, category, description, amount_paise, source, idempotency_key, is_voided, created_at
    ) VALUES (?, ?, ?, ?, ?, 'seed', ?, 0, ?)
  `);
  for (const e of expenses) {
    insertExp.run(e.id, DEFAULT_SHOP_ID, e.category, e.description, rupeesToPaise(e.amount), e.id, e.createdAt);
    insertTxn.run(
      newId('txn'),
      DEFAULT_SHOP_ID,
      'expense',
      e.id,
      `Expense: ${e.category} — ${e.description}`,
      rupeesToPaise(e.amount),
      JSON.stringify({ seed: true }),
      0,
      e.createdAt
    );
  }

  return { seeded: true, shopId: DEFAULT_SHOP_ID };
}

const BUILTIN_ALIAS_EXPANSIONS = {
  'prod-rice': [
    ['saapadu arisi', 'tanglish'], ['pachai arisi', 'tanglish'], ['pacharisi', 'tanglish'],
    ['puzhungal arisi', 'tanglish'], ['samba arisi', 'tanglish'], ['idli arisi', 'tanglish'],
    ['பொன்னி அரிசி', 'ta'], ['பச்சரிசி', 'ta'], ['புழுங்கல் அரிசி', 'ta'], ['சாப்பாட்டு அரிசி', 'ta'],
  ],
  'prod-oil': [
    ['samayal ennai', 'tanglish'], ['samyal ennai', 'tanglish'], ['nalla ennai', 'tanglish'],
    ['nallennai', 'tanglish'], ['kadalai ennai', 'tanglish'], ['refined oil', 'en'], ['gold winner', 'en'],
    ['சமையல் எண்ணெய்', 'ta'], ['நல்லெண்ணெய்', 'ta'], ['கடலை எண்ணெய்', 'ta'],
  ],
  'prod-dal': [
    ['thooram paruppu', 'tanglish'], ['sambar paruppu', 'tanglish'],
    ['துவரம் பருப்பு', 'ta'], ['சாம்பார் பருப்பு', 'ta'],
  ],
  'prod-milk': [
    ['paal packet', 'tanglish'], ['aavin paal', 'tanglish'],
    ['பால் பாக்கெட்', 'ta'], ['ஆவின் பால்', 'ta'],
  ],
  'prod-sugar': [
    ['chakkara', 'tanglish'], ['naatu sarkarai', 'tanglish'],
    ['சக்கரை', 'ta'], ['நாட்டு சர்க்கரை', 'ta'],
  ],
  'prod-tea': [
    ['tea thul', 'tanglish'], ['tea dust', 'en'], ['3 roses', 'en'], ['chakra gold', 'en'],
    ['தேயிலை தூள்', 'ta'], ['தேயிலை', 'ta'],
  ],
  'prod-atta': [
    ['kothumai maavu', 'tanglish'], ['godhumai', 'tanglish'], ['chapathi maavu', 'tanglish'], ['maavu', 'tanglish'],
    ['மாவு', 'ta'],
  ],
  'prod-salt': [
    ['kal uppu', 'tanglish'], ['kalluppu', 'tanglish'], ['podi uppu', 'tanglish'], ['tata salt', 'en'],
    ['கல் உப்பு', 'ta'], ['பொடி உப்பு', 'ta'],
  ],
  'prod-biscuit': [
    ['bisket', 'tanglish'], ['milk bikis', 'en'], ['marie gold', 'en'], ['parle g', 'en'], ['good day', 'en'],
    ['பிஸ்கெட்', 'ta'],
  ],
  'prod-soap': [
    ['thuvaikira soap', 'tanglish'], ['thuvaikira soapu', 'tanglish'], ['thuvaikkira soap', 'tanglish'],
    ['thuni soap', 'tanglish'], ['washing soap', 'en'], ['bar soap', 'en'], ['rin soap', 'en'], ['vim soap', 'en'],
    ['துவைக்கிற சோப்பு', 'ta'], ['துணி சோப்பு', 'ta'],
  ],
};

/**
 * Safely merges newly added built-in Tamil/Tanglish aliases into an existing database
 * without resetting user data or custom aliases.
 */
export function syncBuiltInAliases(db, shopId = DEFAULT_SHOP_ID) {
  const now = new Date().toISOString();
  const checkProd = db.prepare('SELECT id FROM products WHERE id = ? AND shop_id = ?');
  const insertIgnore = db.prepare(`
    INSERT OR IGNORE INTO product_aliases (
      id, shop_id, product_id, alias, normalized_alias, language, is_custom, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `);

  for (const [productId, list] of Object.entries(BUILTIN_ALIAS_EXPANSIONS)) {
    if (!checkProd.get(productId, shopId)) continue;
    for (const [alias, lang] of list) {
      insertIgnore.run(newId('alias'), shopId, productId, alias, normalizeText(alias), lang, now);
    }
  }
}

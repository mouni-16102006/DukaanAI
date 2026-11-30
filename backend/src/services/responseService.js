import { formatINR, rupeesToPaise } from '../utils/money.js';

function pick(lang, map) {
  return map[lang] || map.en;
}

export function buildClarificationMessage(validation) {
  const lang = validation.language || 'en';
  switch (validation.clarificationCode) {
    case 'missing_quantity': {
      const itemNames = (validation.missingProducts || []).join(', ') || 'item';
      return pick(lang, {
        ta: `${itemNames} எத்தனை கிலோ அல்லது பாக்கெட் வேண்டும்?`,
        tanglish: `${itemNames} ethana kg illa packet venum?`,
        hi: `${itemNames} कितना चाहिए (किलो या पैकेट)?`,
        hinglish: `${itemNames} kitna chahiye (kg ya packet)?`,
        en: `How much ${itemNames} did you sell? Please specify quantity.`,
      });
    }
    case 'missing_items':
      return pick(lang, {
        ta: 'எந்தப் பொருள் மற்றும் அளவு என்று தெளிவாகச் சொல்லவும்.',
        tanglish: 'Enna item matrum ethana quantity nu sollunga.',
        hi: 'कृपया सामान और मात्रा बताएं।',
        hinglish: 'Kaun sa item aur kitni quantity hai, please batayein.',
        en: 'Which items and quantities should I record?',
      });
    case 'missing_customer':
      return pick(lang, {
        ta: 'எந்த வாடிக்கையாளரிடம் இருந்து பணம் வந்தது?',
        tanglish: 'Yaaru kitta irundhu paisa vandhuchu?',
        hi: 'किस ग्राहक से पैसे मिले?',
        hinglish: 'Kis customer se paise mile?',
        en: 'Which customer made this payment?',
      });
    case 'unknown_customer_payment':
      return pick(lang, {
        ta: `புதிய வாடிக்கையாளர் ${validation.customerName}. சேர்க்கவா அல்லது சரியான பெயரைச் சொல்லவும்.`,
        tanglish: `New customer, ${validation.customerName}. Add pannava illa existing customer peyar sollunga.`,
        hi: `नया ग्राहक ${validation.customerName}। जोड़ें या सही नाम बताएं।`,
        hinglish: `New customer, ${validation.customerName}. Add karein ya existing customer ka naam batayein.`,
        en: `New customer, ${validation.customerName}. Add them first or pick an existing customer.`,
      });
    case 'missing_amount':
      return pick(lang, {
        ta: 'தொகை எவ்வளவு ரூபாய் என்று சொல்லவும்.',
        tanglish: 'Evlo rooba nu sollunga.',
        hi: 'कितने रुपये हैं, कृपया बताएं।',
        hinglish: 'Kitne rupaye hain, please batayein.',
        en: 'What was the rupee amount?',
      });
    case 'nothing_to_undo':
      return pick(lang, {
        ta: 'ரத்து செய்யக்கூடிய சமீபத்திய பதிவு எதுவும் இல்லை.',
        tanglish: 'Cancel panna recent entry edhuvum illa.',
        hi: 'रद्द करने के लिए कोई हालिया प्रविष्टि नहीं है।',
        hinglish: 'Cancel karne ke liye koi recent entry nahi hai.',
        en: 'There is no recent transaction to undo.',
      });
    case 'empty_or_too_short':
    case 'unclear_speech':
    default:
      return pick(lang, {
        ta: 'சரியாகப் புரியவில்லை. தயவுசெய்து மீண்டும் தெளிவாகச் சொல்லவும்.',
        tanglish: 'Puriyala. Konjam theliva marubadi sollunga.',
        hi: 'साफ समझ नहीं आया। कृपया फिर से बोलें।',
        hinglish: 'Samajh nahi aaya. Please ek baar phir saaf boliye.',
        en: "I didn't catch that clearly. Please repeat your command.",
      });
  }
}

export function buildConfirmationPrompt(preview, lang = 'en', symbol = '₹') {
  if (preview.type === 'sale') {
    const itemText = preview.items.map((i) => `${i.quantity} ${i.unit} ${i.productName}`).join(', ');
    const total = formatINR(rupeesToPaise(preview.totalRupees), symbol);
    if (preview.paymentConfirmed === false) {
      return pick(lang, {
        ta: `${preview.customerName}: ${itemText}. மொத்தம் ${total}. முழு பணம் செலுத்தப்பட்டதா அல்லது கடனா?`,
        tanglish: `${preview.customerName}: ${itemText}. Total ${total}. Panam kuduthaangala illa kadanaa?`,
        hi: `${preview.customerName}: ${itemText}. कुल ${total}. पैसे मिल गए या उधार?`,
        hinglish: `${preview.customerName}: ${itemText}. Total ${total}. Paise mil gaye ya udhar hai?`,
        en: `${preview.customerName}: ${itemText}. Total ${total}. Was this paid in full, partial, or credit?`,
      });
    }
    const paid = formatINR(rupeesToPaise(preview.paidRupees), symbol);
    const pending = formatINR(rupeesToPaise(preview.pendingRupees), symbol);
    if ((preview.changeToReturnRupees || 0) > 0) {
      const tendered = formatINR(rupeesToPaise(preview.tenderedRupees), symbol);
      const change = formatINR(rupeesToPaise(preview.changeToReturnRupees), symbol);
      return pick(lang, {
        ta: `${preview.customerName}: ${itemText}. மொத்தம் ${total}, வாங்கியது ${tendered}, மீதி சில்லறை ${change}. சேமிக்கவா?`,
        tanglish: `${preview.customerName}: ${itemText}. Total ${total}, Received ${tendered}, Balance change ${change}. Save pannava?`,
        hi: `${preview.customerName}: ${itemText}. कुल ${total}, प्राप्त ${tendered}, वापस देना ${change}. सेव करें?`,
        hinglish: `${preview.customerName}: ${itemText}. Total ${total}, Received ${tendered}, Wapas balance ${change}. Save karein?`,
        en: `${preview.customerName}: ${itemText}. Total ${total}, Received ${tendered}, Change to return ${change}. Save this?`,
      });
    }
    return pick(lang, {
      ta: `${preview.customerName}: ${itemText}. மொத்தம் ${total}, பெற்றது ${paid}, பாக்கி ${pending}. சேமிக்கவா?`,
      tanglish: `${preview.customerName}: ${itemText}. Total ${total}, Paid ${paid}, Pending ${pending}. Save pannava?`,
      hi: `${preview.customerName}: ${itemText}. कुल ${total}, मिला ${paid}, बाकी ${pending}. सेव करें?`,
      hinglish: `${preview.customerName}: ${itemText}. Total ${total}, Paid ${paid}, Pending ${pending}. Save karein?`,
      en: `${preview.customerName}: ${itemText}. Total ${total}, Paid ${paid}, Pending ${pending}. Save this?`,
    });
  }

  if (preview.type === 'payment_received') {
    const amt = formatINR(rupeesToPaise(preview.amountRupees), symbol);
    const nextBal = formatINR(rupeesToPaise(preview.newBalanceRupees), symbol);
    return pick(lang, {
      ta: `${preview.customerName} கிட்ட இருந்து ${amt} பெறப்பட்டது. புதிய பாக்கி ${nextBal}. சேமிக்கவா?`,
      tanglish: `${preview.customerName} kitta irundhu ${amt} received. Pudhu credit ${nextBal}. Save pannava?`,
      hi: `${preview.customerName} से ${amt} मिले। नया बाकी ${nextBal}। सेव करें?`,
      hinglish: `${preview.customerName} se ${amt} mile. Naya udhar ${nextBal}. Save karein?`,
      en: `Record ${amt} received from ${preview.customerName}? Remaining balance will be ${nextBal}. Save this?`,
    });
  }

  if (preview.type === 'expense') {
    const amt = formatINR(rupeesToPaise(preview.amountRupees), symbol);
    return pick(lang, {
      ta: `${preview.category} செலவு ${amt} சேமிக்கவா?`,
      tanglish: `${preview.category} expense ${amt}. Save pannava?`,
      hi: `${preview.category} खर्च ${amt} सेव करें?`,
      hinglish: `${preview.category} kharcha ${amt}. Save karein?`,
      en: `Save ${preview.category} expense of ${amt}?`,
    });
  }

  if (preview.type === 'purchase') {
    const amt = formatINR(rupeesToPaise(preview.totalRupees), symbol);
    return pick(lang, {
      ta: `${preview.supplierName} கொள்முதல் ${amt}. சேமிக்கவா?`,
      tanglish: `${preview.supplierName} kitta restock ${amt}. Save pannava?`,
      hi: `${preview.supplierName} से खरीद ${amt}. सेव करें?`,
      hinglish: `${preview.supplierName} se purchase ${amt}. Save karein?`,
      en: `Save supplier restock from ${preview.supplierName} for ${amt}?`,
    });
  }

  if (preview.type === 'undo') {
    return pick(lang, {
      ta: `கடைசி பதிவு (${preview.summary}) ரத்து செய்யவா?`,
      tanglish: `Last entry (${preview.summary}) delete pannava?`,
      hi: `पिछली प्रविष्टि (${preview.summary}) रद्द करें?`,
      hinglish: `Last entry (${preview.summary}) cancel karein?`,
      en: `Reverse last transaction: ${preview.summary}?`,
    });
  }

  return 'Save this?';
}

export function buildExecutionReply({ type, lang = 'en', symbol = '₹', data }) {
  if (type === 'sale') {
    const pending = formatINR(data.customerNewBalancePaise ?? data.pendingAmountPaise, symbol);
    const total = formatINR(data.totalAmountPaise, symbol);
    if (data.pendingAmountPaise > 0 && data.customerName && data.customerName !== 'Walk-in Customer') {
      return pick(lang, {
        ta: `முடிந்தது! ${data.customerName} கடன் பாக்கி இப்போது ${pending}.`,
        tanglish: `Done! ${data.customerName}'s pending credit is now ${pending}.`,
        hi: `हो गया! ${data.customerName} का बाकी उधार अब ${pending} है।`,
        hinglish: `Done! ${data.customerName} ka pending udhar ab ${pending} hai.`,
        en: `Done! ${data.customerName}'s pending credit is now ${pending}.`,
      });
    }
    return pick(lang, {
      ta: `முடிந்தது! ${total} விற்பனை சேமிக்கப்பட்டது.`,
      tanglish: `Done! ${total} sale save aayiduchu.`,
      hi: `हो गया! ${total} की बिक्री दर्ज हो गई।`,
      hinglish: `Done! ${total} ki sale save ho gayi.`,
      en: `Done! Sale of ${total} has been saved.`,
    });
  }

  if (type === 'payment_received') {
    const amt = formatINR(data.amountPaise, symbol);
    const nextBal = formatINR(data.newBalancePaise, symbol);
    return pick(lang, {
      ta: `முடிந்தது! ${data.partyName} கிட்ட இருந்து ${amt} வரவு. மீதி கடன் ${nextBal}.`,
      tanglish: `Done! ${data.partyName} kitta irundhu ${amt} received. Pending credit is now ${nextBal}.`,
      hi: `हो गया! ${data.partyName} से ${amt} प्राप्त हुए। बाकी उधार ${nextBal} है।`,
      hinglish: `Done! ${data.partyName} se ${amt} mil gaye. Pending udhar ab ${nextBal} hai.`,
      en: `Done! Received ${amt} from ${data.partyName}. Pending credit is now ${nextBal}.`,
    });
  }

  if (type === 'expense') {
    const amt = formatINR(data.amountPaise, symbol);
    return pick(lang, {
      ta: `முடிந்தது! ${data.category} செலவு ${amt} சேமிக்கப்பட்டது.`,
      tanglish: `Done! ${data.category} expense ${amt} save aayiduchu.`,
      hi: `हो गया! ${data.category} खर्च ${amt} दर्ज हो गया।`,
      hinglish: `Done! ${data.category} kharcha ${amt} save ho gaya.`,
      en: `Done! Saved ${data.category} expense of ${amt}.`,
    });
  }

  if (type === 'purchase') {
    const amt = formatINR(data.totalAmountPaise, symbol);
    return pick(lang, {
      ta: `முடிந்தது! ${amt} சரக்கு இருப்பு சேர்க்கப்பட்டது.`,
      tanglish: `Done! Stock updated for ${amt} purchase.`,
      hi: `हो गया! ${amt} का स्टॉक जोड़ दिया गया।`,
      hinglish: `Done! ${amt} ka stock add ho gaya.`,
      en: `Done! Purchase of ${amt} recorded and inventory restocked.`,
    });
  }

  if (type === 'undo') {
    return pick(lang, {
      ta: `முடிந்தது! "${data.summary}" ரத்து செய்யப்பட்டு கணக்கு மீட்டமைக்கப்பட்டது.`,
      tanglish: `Done! Reversed "${data.summary}" and restored balances & stock.`,
      hi: `हो गया! "${data.summary}" रद्द कर दिया गया और हिसाब वापस सही हो गया।`,
      hinglish: `Done! "${data.summary}" cancel ho gaya aur balance/stock wapas update ho gaya.`,
      en: `Done! Reversed "${data.summary}" and restored inventory & balances.`,
    });
  }

  return 'Done!';
}

export function buildQueryReply({ intent, lang = 'en', symbol = '₹', payload }) {
  if (intent === 'stock_query') {
    if (payload.product) {
      const p = payload.product;
      const qtyLabel = `${p.stock_qty} ${p.unit}${p.stock_qty === 1 ? '' : 's'}`;
      if (p.stock_qty <= p.min_stock_qty) {
        return pick(lang, {
          ta: `${p.name} இப்போது ${qtyLabel} மட்டுமே உள்ளது (குறைந்த இருப்பு).`,
          tanglish: `Only ${qtyLabel} of ${p.name} available — low stock!`,
          hi: `${p.name} केवल ${qtyLabel} बचा है (कम स्टॉक)।`,
          hinglish: `Sirf ${qtyLabel} ${p.name} bacha hai — low stock!`,
          en: `Only ${qtyLabel} of ${p.name} are available.`,
        });
      }
      return pick(lang, {
        ta: `${p.name} தற்போது ${qtyLabel} இருப்பில் உள்ளது.`,
        tanglish: `${p.name} stock ${qtyLabel} irukku.`,
        hi: `${p.name} अभी ${qtyLabel} उपलब्ध है।`,
        hinglish: `${p.name} ka stock ${qtyLabel} hai.`,
        en: `${qtyLabel} of ${p.name} are currently in stock.`,
      });
    }
    const lowCount = payload.lowStockProducts.length;
    if (lowCount === 0) {
      return pick(lang, {
        ta: 'எல்லா பொருட்களும் போதுமான அளவில் உள்ளன.',
        tanglish: 'Ella products um nalla stock la irukku.',
        hi: 'सभी वस्तुओं का स्टॉक पर्याप्त है।',
        hinglish: 'Sabhi products ka stock theek hai.',
        en: 'All products are well stocked.',
      });
    }
    const topNames = payload.lowStockProducts
      .slice(0, 3)
      .map((p) => `${p.name} (${p.stock_qty} ${p.unit})`)
      .join(', ');
    return pick(lang, {
      ta: `${lowCount} பொருட்கள் குறைந்த இருப்பில் உள்ளன: ${topNames}.`,
      tanglish: `${lowCount} items low stock la irukku: ${topNames}.`,
      hi: `${lowCount} सामान कम स्टॉक में हैं: ${topNames}।`,
      hinglish: `${lowCount} items low stock mein hain: ${topNames}.`,
      en: `${lowCount} items are running low: ${topNames}.`,
    });
  }

  if (intent === 'credit_query') {
    if (payload.customer) {
      const amt = formatINR(payload.customer.outstanding_balance_paise, symbol);
      return pick(lang, {
        ta: `${payload.customer.name} கொடுக்க வேண்டிய கடன் ${amt}.`,
        tanglish: `${payload.customer.name} pending credit ${amt}.`,
        hi: `${payload.customer.name} का बाकी उधार ${amt} है।`,
        hinglish: `${payload.customer.name} ka pending udhar ${amt} hai.`,
        en: `${payload.customer.name} has ${amt} in pending credit.`,
      });
    }
    const debtors = payload.debtors;
    if (debtors.length === 0) {
      return pick(lang, {
        ta: 'யாரிடமும் நிலுவைக் கடன் இல்லை.',
        tanglish: 'Yaar kittayum pending kadan illa!',
        hi: 'किसी का कोई उधार बाकी नहीं है।',
        hinglish: 'Kisi ka bhi udhar baaki nahi hai!',
        en: 'No customers have pending credit right now.',
      });
    }
    const top3 = debtors
      .slice(0, 3)
      .map((d) => `${d.name} (${formatINR(d.outstanding_balance_paise, symbol)})`)
      .join(', ');
    const totalCredit = formatINR(payload.totalCreditPaise, symbol);
    return pick(lang, {
      ta: `மொத்த கடன் ${totalCredit}. முதல் 3 பேர்: ${top3}.`,
      tanglish: `${debtors.length} customers kitta total ${totalCredit} kadan irukku. Top 3: ${top3}.`,
      hi: `कुल उधार ${totalCredit}। शीर्ष 3: ${top3}।`,
      hinglish: `${debtors.length} customers par total ${totalCredit} udhar hai. Top 3: ${top3}.`,
      en: `${debtors.length} customers owe ${totalCredit} total. Top three: ${top3}.`,
    });
  }

  if (intent === 'report_query') {
    const { metric, stats } = payload;
    if (metric === 'compare_yesterday') {
      const diff = stats.todaySalesPaise - stats.yesterdaySalesPaise;
      const diffFmt = formatINR(Math.abs(diff), symbol);
      const todayFmt = formatINR(stats.todaySalesPaise, symbol);
      const yestFmt = formatINR(stats.yesterdaySalesPaise, symbol);
      if (diff >= 0) {
        return pick(lang, {
          ta: `ஆம். இன்றைய விற்பனை (${todayFmt}) நேற்றை (${yestFmt}) விட ${diffFmt} அதிகம்.`,
          tanglish: `Yes! Innikki sales (${todayFmt}) yesterday (${yestFmt}) vida ${diffFmt} adhigam.`,
          hi: `हाँ। आज की बिक्री (${todayFmt}) कल (${yestFmt}) से ${diffFmt} ज़्यादा है।`,
          hinglish: `Haan! Aaj ki bikri (${todayFmt}) kal (${yestFmt}) se ${diffFmt} zyada hai.`,
          en: `Yes. Today's sales (${todayFmt}) are ${diffFmt} higher than yesterday (${yestFmt}).`,
        });
      }
      return pick(lang, {
        ta: `இல்லை. இன்றைய விற்பனை (${todayFmt}) நேற்றை (${yestFmt}) விட ${diffFmt} குறைவு.`,
        tanglish: `Illa. Innikki sales (${todayFmt}) yesterday (${yestFmt}) vida ${diffFmt} kammi.`,
        hi: `नहीं। आज की बिक्री (${todayFmt}) कल (${yestFmt}) से ${diffFmt} कम है।`,
        hinglish: `Nahi. Aaj ki bikri (${todayFmt}) kal (${yestFmt}) se ${diffFmt} kam hai.`,
        en: `No. Today's sales (${todayFmt}) are ${diffFmt} lower than yesterday (${yestFmt}).`,
      });
    }

    if (metric === 'best_selling') {
      if (!stats.bestSellingToday) {
        return pick(lang, {
          ta: 'இன்று இன்னும் விற்பனை பதிவுகள் இல்லை.',
          tanglish: 'Innikki innum sales entry illa.',
          hi: 'आज अभी तक कोई बिक्री दर्ज नहीं हुई है।',
          hinglish: 'Aaj abhi tak koi sale nahi hui hai.',
          en: 'There are no sales recorded for today yet.',
        });
      }
      const b = stats.bestSellingToday;
      return pick(lang, {
        ta: `இன்று அதிகம் விற்பனையானது ${b.productName} (${b.totalQty} ${b.unit}, ${formatINR(b.totalRevenuePaise, symbol)}).`,
        tanglish: `${b.productName} is your highest-selling product today (${b.totalQty} ${b.unit}, ${formatINR(b.totalRevenuePaise, symbol)}).`,
        hi: `आज सबसे ज़्यादा ${b.productName} बिका (${b.totalQty} ${b.unit}, ${formatINR(b.totalRevenuePaise, symbol)})।`,
        hinglish: `Aaj sabse zyada ${b.productName} bika (${b.totalQty} ${b.unit}, ${formatINR(b.totalRevenuePaise, symbol)}).`,
        en: `${b.productName} is your highest-selling product today (${b.totalQty} ${b.unit}, ${formatINR(b.totalRevenuePaise, symbol)}).`,
      });
    }

    if (metric === 'profit') {
      const profitFmt = formatINR(stats.estimatedProfitPaise, symbol);
      return pick(lang, {
        ta: `இன்றைய மதிப்பிடப்பட்ட லாபம் ${profitFmt}.`,
        tanglish: `Today's estimated profit is ${profitFmt}.`,
        hi: `आज का अनुमानित मुनाफा ${profitFmt} है।`,
        hinglish: `Aaj ka estimated profit ${profitFmt} hai.`,
        en: `Today's estimated profit is ${profitFmt}.`,
      });
    }

    if (metric === 'expenses') {
      const expFmt = formatINR(stats.todayExpensesPaise, symbol);
      return pick(lang, {
        ta: `இன்றைய செலவு ${expFmt}.`,
        tanglish: `Innikki total expense ${expFmt}.`,
        hi: `आज का कुल खर्च ${expFmt} है।`,
        hinglish: `Aaj ka total kharcha ${expFmt} hai.`,
        en: `Today's expenses total ${expFmt}.`,
      });
    }

    if (metric === 'sales' && payload.period === 'yesterday') {
      const yFmt = formatINR(stats.yesterdaySalesPaise, symbol);
      return pick(lang, {
        ta: `நேற்றைய விற்பனை ${yFmt}.`,
        tanglish: `Yesterday's sales were ${yFmt}.`,
        hi: `कल की बिक्री ${yFmt} थी।`,
        hinglish: `Kal ki bikri ${yFmt} thi.`,
        en: `Yesterday's sales were ${yFmt}.`,
      });
    }

    const salesFmt = formatINR(stats.todaySalesPaise, symbol);
    return pick(lang, {
      ta: `இன்றைய விற்பனை ${salesFmt}.`,
      tanglish: `Today's sales are ${salesFmt}.`,
      hi: `आज की बिक्री ${salesFmt} है।`,
      hinglish: `Aaj ki bikri ${salesFmt} hai.`,
      en: `Today's sales are ${salesFmt}.`,
    });
  }

  return '';
}
